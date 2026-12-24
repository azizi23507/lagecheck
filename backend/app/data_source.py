"""Where the data around a point comes from.

Now: tables in app/data/, built by scripts/build_munich_data.py from a current
OpenStreetMap extract (Geofabrik) and the Zensus 2022 grid (see README.md).
app/data/osm_2020/ holds the same tables from the map of 1 Jan 2020, the data of our
tests: the service 2 model is trained on it and test_against_scripts.py checks it.
Next: PostGIS, keeping the same return formats.

All distances are in meters in EPSG:3035, as in the test scripts.
"""
from __future__ import annotations

import csv
import gzip
import json
import logging
from dataclasses import dataclass
from functools import lru_cache, wraps
from pathlib import Path
from threading import Lock

import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree

from . import scoring
from .scoring import (BUS_RADIUS_M, COMPETITION_RADIUS_M, MAGNET_RADIUS_M, RESIDENT_RADIUS_M, SHOP_RADIUS_M,
                      STATION_RADIUS_M)
from .weights import BUSINESS_TYPES

APP_DATA_DIR = Path(__file__).parent / "data"                               # current map (the app)
DATA_2020_DIR = APP_DATA_DIR / "osm_2020"                                   # map of 1 Jan 2020 (tests, training)
MODEL_FILE = Path(__file__).parent / "models" / "landlord.joblib"           # scripts/train_landlord.py
MAX_SQUARE_M = 150         # an address must be this close to a reference square

log = logging.getLogger(__name__)


def use_data_dir(path: Path) -> None:
    """Load the tables from this folder from now on (app/data or app/data/osm_2020)."""
    global DATA_DIR, POINTS_FILE, POPULATION_FILE, GRID_FILE, BUILDINGS_FILE
    DATA_DIR = Path(path)
    POINTS_FILE = DATA_DIR / "munich_points.csv.gz"
    POPULATION_FILE = DATA_DIR / "munich_population.csv.gz"
    GRID_FILE = DATA_DIR / "munich_grid.json.gz"
    BUILDINGS_FILE = DATA_DIR / "munich_buildings.csv.gz"                   # the 2020 one is not in git, see README.md
    for cached in (layers, population, grid, reference, square_scores, sorted_square_scores, shown_square_scores,
                   buildings):
        cached.cache_clear()


def map_date() -> str:
    """Date of the OpenStreetMap data of the loaded tables, e.g. '17 Dec 2026'."""
    return grid()["map_date"]

_to_xy = Transformer.from_crs("EPSG:4326", "EPSG:3035", always_xy=True)


def to_xy(lat: float, lon: float) -> tuple[float, float]:
    x, y = _to_xy.transform(lon, lat)
    return float(x), float(y)


# ---------- point layers ----------

@dataclass
class Layer:
    """Points of one kind (shops, magnets, stations, bus stops or one business type)."""
    xy: np.ndarray
    names: list
    lat: np.ndarray
    lon: np.ndarray
    types: list | None = None     # place type per point (map icon), see scoring.place_type

    def __post_init__(self):
        self.tree = cKDTree(self.xy) if len(self.xy) else None

    def count(self, pts: np.ndarray, r: float) -> np.ndarray:
        if self.tree is None:
            return np.zeros(len(pts), int)
        return self.tree.query_ball_point(pts, r, return_length=True)

    def nearest(self, pts: np.ndarray, cap: float) -> np.ndarray:
        """Distance to the nearest point, or cap if there is none closer."""
        if self.tree is None:
            return np.full(len(pts), cap)
        d, _ = self.tree.query(pts, distance_upper_bound=cap)
        return np.where(np.isfinite(d), d, cap)

    def within(self, x: float, y: float, r: float) -> list[dict]:
        if self.tree is None:
            return []
        out = []
        for i in self.tree.query_ball_point((x, y), r):
            d = float(np.hypot(*(self.xy[i] - (x, y))))
            out.append({"name": self.names[i], "type": self.types[i] if self.types else "",
                        "lat": float(self.lat[i]), "lon": float(self.lon[i]), "distance_m": d})
        return sorted(out, key=lambda p: p["distance_m"])


@dataclass
class Population:
    xy: np.ndarray
    value: np.ndarray

    def __post_init__(self):
        self.tree = cKDTree(self.xy)

    def residents(self, pts: np.ndarray, r: float = RESIDENT_RADIUS_M) -> np.ndarray:
        return np.array([self.value[i].sum() for i in self.tree.query_ball_point(pts, r)], float)


def raw_values(pts: np.ndarray, layers: dict, pop: Population, business: str) -> dict:
    """Raw factor values at many points (arrays). Used for the reference squares and for single addresses."""
    pts = np.atleast_2d(np.asarray(pts, float))
    same = layers.get(business)
    n_same_200 = same.count(pts, SHOP_RADIUS_M) if same else np.zeros(len(pts), int)
    station_m = layers["station"].nearest(pts, STATION_RADIUS_M)
    n_bus = layers["bus_stop"].count(pts, BUS_RADIUS_M)
    return {
        "shops": np.array([scoring.shops_value(int(s), int(o), business)
                           for s, o in zip(layers["shop"].count(pts, SHOP_RADIUS_M), n_same_200)]),
        "residents": pop.residents(pts),
        "magnets": layers["magnet"].count(pts, MAGNET_RADIUS_M),
        "transit": np.array([scoring.transit_value(s if s < STATION_RADIUS_M else None, int(b))
                             for s, b in zip(station_m, n_bus)]),
        "competition": same.count(pts, COMPETITION_RADIUS_M) if same else np.zeros(len(pts), int),
    }


@lru_cache
def layers() -> dict:
    rows: dict[str, list] = {}
    with gzip.open(POINTS_FILE, "rt", encoding="utf-8", newline="") as f:
        for r in csv.DictReader(f):
            rows.setdefault(r["layer"], []).append(r)
    out = {}
    for name, rs in rows.items():
        out[name] = Layer(np.array([[float(r["x"]), float(r["y"])] for r in rs]), [r["name"] for r in rs],
                          np.array([float(r["lat"]) for r in rs]), np.array([float(r["lon"]) for r in rs]),
                          [r.get("type") or name for r in rs])
    return out


@lru_cache
def population() -> Population:
    with gzip.open(POPULATION_FILE, "rt", encoding="utf-8", newline="") as f:
        rs = list(csv.DictReader(f))
    return Population(np.array([[float(r["x"]), float(r["y"])] for r in rs]), np.array([float(r["value"]) for r in rs]))


# ---------- reference squares ----------

@lru_cache
def grid() -> dict:
    """The 6,108 reference squares (200 m) with their raw values per factor and type."""
    with gzip.open(GRID_FILE, "rt", encoding="utf-8") as f:
        g = json.load(f)
    g["xy"] = np.array(g["xy"])
    g["tree"] = cKDTree(g["xy"])
    return g


@lru_cache
def reference(business: str) -> dict:
    """Sorted raw values at all reference squares, per factor, for one business type."""
    g = grid()
    return {"shops": sorted(g["R"][business]), "residents": sorted(g["P"]), "magnets": sorted(g["M"]),
            "transit": sorted(g["T"]), "competition": sorted(g["D"][business])}


def nearest_square(lat: float, lon: float) -> tuple[int, float]:
    d, i = grid()["tree"].query(to_xy(lat, lon))
    return int(i), float(d)


def in_area(lat: float, lon: float) -> bool:
    return nearest_square(lat, lon)[1] <= MAX_SQUARE_M


@lru_cache
def square_scores(business: str) -> np.ndarray:
    """Area score of every reference square (for the heatmap)."""
    g, ref = grid(), reference(business)
    raw = {"shops": g["R"][business], "residents": g["P"], "magnets": g["M"], "transit": g["T"],
           "competition": g["D"][business]}
    return np.array([scoring.score(scoring.factor_values({k: v[i] for k, v in raw.items()}, ref), business)
                     for i in range(len(g["xy"]))])


@lru_cache
def sorted_square_scores(business: str) -> list[float]:
    """Exact scores of all reference squares, sorted (for the percentile)."""
    return sorted(float(s) for s in square_scores(business))


@lru_cache
def shown_square_scores(business: str) -> list[int]:
    """Scores of all reference squares as the API shows them (for the heatmap)."""
    g, ref = grid(), reference(business)
    raw = {"shops": g["R"][business], "residents": g["P"], "magnets": g["M"], "transit": g["T"],
           "competition": g["D"][business]}
    return [scoring.shown_score(scoring.factor_values({k: v[i] for k, v in raw.items()}, ref), business)
            for i in range(len(g["xy"]))]


def squares_near(lat: float, lon: float, radius_m: float) -> list[dict]:
    x, y = to_xy(lat, lon)
    g = grid()
    out = []
    for i in g["tree"].query_ball_point((x, y), radius_m):
        dx, dy = g["xy"][i] - (x, y)
        out.append({"index": int(i), "lat": g["lat"][i], "lon": g["lon"][i], "dx": round(float(dx)), "dy": round(float(dy))})
    return sorted(out, key=lambda c: (c["dy"], c["dx"]))


# ---------- one address ----------

def area_places(lat: float, lon: float, skip: list[dict] = ()) -> list[dict]:
    """Places for the map, for every business type: shops and gastronomy within 200 m, magnets within 500 m,
    rail stations within 600 m, bus stops within 300 m. Shops at the same spot as a place in skip are left out."""
    x, y = to_xy(lat, lon)
    L = layers()
    same_spot = {(round(p["lat"], 6), round(p["lon"], 6)) for p in skip}
    shops = [p for p in L["shop"].within(x, y, SHOP_RADIUS_M) if (round(p["lat"], 6), round(p["lon"], 6)) not in same_spot]
    places = ([{**p, "kind": "shop", "category": "shop"} for p in shops]
              + [{**p, "kind": "magnet", "category": "magnet"} for p in L["magnet"].within(x, y, MAGNET_RADIUS_M)]
              + [{**p, "kind": "transit", "category": "station"} for p in L["station"].within(x, y, STATION_RADIUS_M)]
              + [{**p, "kind": "transit", "category": "bus_stop"} for p in L["bus_stop"].within(x, y, BUS_RADIUS_M)])
    return sorted(places, key=lambda p: p["distance_m"])


def evaluate(lat: float, lon: float, business: str) -> dict:
    """Everything the API needs for one point and one business type."""
    x, y = to_xy(lat, lon)
    L = layers()
    raw = {k: v[0].item() for k, v in raw_values(np.array([[x, y]]), L, population(), business).items()}
    stations = L["station"].within(x, y, STATION_RADIUS_M)
    competitors = L[business].within(x, y, COMPETITION_RADIUS_M) if business in L else []
    raw["bus_stops"] = int(L["bus_stop"].count(np.array([[x, y]]), BUS_RADIUS_M)[0])
    raw["nearest_station"] = stations[0] if stations else None
    raw["competitors_within_100m"] = sum(1 for p in competitors if p["distance_m"] < 100)
    values = scoring.factor_values(raw, reference(business))
    # a shop that is also a competitor is shown once, as a competitor
    places = [{**p, "kind": "competitor", "category": business} for p in competitors] + area_places(lat, lon, competitors)
    places.sort(key=lambda p: p["distance_m"])
    exact = scoring.score(values, business)
    return {"raw": raw, "values": values, "points": scoring.points(values, business),
            "score": exact, "shown_score": scoring.shown_score(values, business),
            # share of the Munich reference squares with a lower score for this type (ties count half)
            "percentile": scoring.percentile(sorted_square_scores(business), exact),
            "places": places}


# ---------- service 2: empty-store ranking ----------

class NotBuilt(Exception):
    """The model or the building table is missing: run scripts/build_munich_data.py and scripts/train_landlord.py."""


def load_once(load):
    """lru_cache for slow loads: a request that comes while another thread is loading waits for
    the result (lru_cache alone would load it a second time)."""
    cached, lock = lru_cache(load), Lock()

    @wraps(load)
    def get():
        with lock:
            return cached()
    get.cache_clear = cached.cache_clear
    return get


@load_once
def buildings() -> dict:
    if not BUILDINGS_FILE.exists():
        raise NotBuilt(BUILDINGS_FILE.name)
    with gzip.open(BUILDINGS_FILE, "rt", encoding="utf-8", newline="") as f:
        rs = list(csv.DictReader(f))
    box = np.array([[float(r["x0"]), float(r["y0"]), float(r["x1"]), float(r["y1"])] for r in rs])
    center = np.column_stack([(box[:, 0] + box[:, 2]) / 2, (box[:, 1] + box[:, 3]) / 2])
    return {"box": box, "area": np.array([float(r["area"]) for r in rs]),
            "levels": np.array([float(r["levels"]) if r["levels"] else np.nan for r in rs]),
            "kind": [r["kind"] for r in rs], "tree": cKDTree(center)}


def building_at(x: float, y: float) -> dict | None:
    """Smallest building whose box contains the point; else the nearest within 30 m; else None
    (as building_test.building_of)."""
    b = buildings()
    idx = np.array(b["tree"].query_ball_point((x, y), 300), int)
    j = None
    if len(idx):
        box = b["box"][idx]
        inside = idx[(box[:, 0] <= x) & (box[:, 2] >= x) & (box[:, 1] <= y) & (box[:, 3] >= y)]
        if len(inside):
            j = int(inside[np.argmin(b["area"][inside])])
    if j is None:
        dist, k = b["tree"].query((x, y))
        if dist <= 30:
            j = int(k)
    if j is None:
        return None
    return {"area": float(b["area"][j]), "levels": float(b["levels"][j]), "kind": b["kind"][j]}


@load_once
def landlord_model() -> dict:
    """The saved models of scripts/train_landlord.py (logistic regression and random forest)."""
    if not MODEL_FILE.exists():
        raise NotBuilt(MODEL_FILE.name)
    import joblib                     # only needed for service 2
    return joblib.load(MODEL_FILE)


def match(lat: float, lon: float, previous_use: str = "none", lang: str = "en") -> dict:
    """Chance of each learned type at this spot (average of both models), building and reasons."""
    m = landlord_model()
    square, _ = nearest_square(lat, lon)
    x, y = to_xy(lat, lon)
    building = building_at(x, y)
    vec = scoring.landlord_vector(grid()["landlord_factors"]["values"][square], previous_use, m["prev_categories"],
                                  building, m["area_median"], m["levels_median"])
    X = np.array([vec])
    lr, rf, types = m["logistic"], m["forest"], m["types"]
    p_lr = lr.predict_proba(X)[0][[list(lr.classes_).index(t) for t in types]]
    p_rf = rf.predict_proba(X)[0][[list(rf.classes_).index(t) for t in types]]
    chance = (p_lr + p_rf) / 2
    z = lr.named_steps["standardscaler"].transform(X)[0]
    coef = lr.named_steps["logisticregression"].coef_
    classes = list(lr.classes_)
    reasons = {t: scoring.main_reasons(m["feature_names"], coef[classes.index(t)] * z, z, lang=lang) for t in types}
    return {"types": types, "chance": chance.tolist(), "reasons": reasons, "building": building}


use_data_dir(APP_DATA_DIR)


def warm_up() -> None:
    layers(), population(), grid()
    for t in BUSINESS_TYPES:
        reference(t)
        sorted_square_scores(t)


def warm_up_match() -> None:
    """Load the service 2 model and the building table and rank one spot, so the first /match is fast.
    Takes some seconds: main.py runs it in a background thread. Without the files, /match answers 503."""
    try:
        match(48.137, 11.575)          # Marienplatz
    except NotBuilt as e:
        log.warning("Service 2 is off, %s is missing.", e)
