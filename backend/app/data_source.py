"""Where the data around a point comes from.

Now: tables in app/data/, built from the Munich OpenStreetMap snapshot of
1 Jan 2020 and the Zensus 2022 grid by scripts/build_munich_data.py
(see data/README.md). Next: PostGIS, keeping the same return formats.

All distances are in metres in EPSG:3035, as in the test scripts.
"""
from __future__ import annotations

import csv
import gzip
import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
from pyproj import Transformer
from scipy.spatial import cKDTree

from . import scoring
from .scoring import (BUS_RADIUS_M, COMPETITION_RADIUS_M, MAGNET_RADIUS_M, RESIDENT_RADIUS_M, SHOP_RADIUS_M,
                      STATION_RADIUS_M)
from .weights import BUSINESS_TYPES

DATA_DIR = Path(__file__).parent / "data"
POINTS_FILE = DATA_DIR / "munich_points.csv.gz"
POPULATION_FILE = DATA_DIR / "munich_population.csv.gz"
GRID_FILE = DATA_DIR / "munich_grid.json.gz"
MAX_SQUARE_M = 150         # an address must be this close to a reference square
MAP_DATE = "1 Jan 2020"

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
            out.append({"name": self.names[i], "lat": float(self.lat[i]), "lon": float(self.lon[i]), "distance_m": d})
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
                          np.array([float(r["lat"]) for r in rs]), np.array([float(r["lon"]) for r in rs]))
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


def squares_near(lat: float, lon: float, radius_m: float) -> list[dict]:
    x, y = to_xy(lat, lon)
    g = grid()
    out = []
    for i in g["tree"].query_ball_point((x, y), radius_m):
        dx, dy = g["xy"][i] - (x, y)
        out.append({"index": int(i), "lat": g["lat"][i], "lon": g["lon"][i], "dx": round(float(dx)), "dy": round(float(dy))})
    return sorted(out, key=lambda c: (c["dy"], c["dx"]))


# ---------- one address ----------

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
    # places for the map; a shop that is also a competitor is shown once, as a competitor
    same_spot = {(round(p["lat"], 6), round(p["lon"], 6)) for p in competitors}
    shops = [p for p in L["shop"].within(x, y, SHOP_RADIUS_M) if (round(p["lat"], 6), round(p["lon"], 6)) not in same_spot]
    places = ([{**p, "kind": "competitor", "category": business} for p in competitors]
              + [{**p, "kind": "shop", "category": "shop"} for p in shops]
              + [{**p, "kind": "magnet", "category": "magnet"} for p in L["magnet"].within(x, y, MAGNET_RADIUS_M)]
              + [{**p, "kind": "transit", "category": "station"} for p in stations]
              + [{**p, "kind": "transit", "category": "bus_stop"} for p in L["bus_stop"].within(x, y, BUS_RADIUS_M)])
    places.sort(key=lambda p: p["distance_m"])
    return {"raw": raw, "values": values, "points": scoring.points(values, business),
            "score": scoring.score(values, business), "places": places}


def warm_up() -> None:
    layers(), population(), grid()
    for t in BUSINESS_TYPES:
        reference(t)
