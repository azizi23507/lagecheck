"""Build the Munich data tables the API loads, from the files in Lagecheck_data.

Input (the OpenStreetMap snapshot of 1 Jan 2020, downloaded by download_more.py,
building outlines from download_buildings.py, and the Zensus 2022 grid):
    munich_biz_2020.json, munich_context_2020.json, munich_places_2020.json,
    munich_buildings.json, population_0.parquet

Output in backend/app/data/:
    munich_points.csv.gz       shops, magnets, stations, bus stops, the 22 business types  (in git)
    munich_population.csv.gz   residents per 100 m cell around Munich                     (in git)
    munich_grid.json.gz        the 6,108 reference squares (200 m): raw values per factor
                               and type (service 1), the 39 location factors (service 2) (in git)
    munich_buildings.csv.gz    building boxes, floors and kind (service 2)               (NOT in git, about 10 MB)

Reference squares and service 2 factors as in landlord_test.load_city; building
table as in building_test.load_buildings.

Run from backend/ (needs pandas and pyarrow, see scripts/requirements.txt):
    python scripts/build_munich_data.py C:/Users/.../Documents/Lagecheck_data
"""
from __future__ import annotations

import csv
import gzip
import io
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from pyproj import Transformer
from scipy.stats import rankdata

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import data_source as ds  # noqa: E402
from app import scoring  # noqa: E402
from app.weights import BUSINESS_TYPES  # noqa: E402

GRID_STEP_M = 200
CORE_MARGIN_M = 1500        # squares are this far inside the area of the businesses
POP_MARGIN_M = 2000         # residents are loaded this far around it

# shop mix groups and magnet parts for service 2 (landlord_test.GROUPS and part_of)
GROUPS = {
    "fashion": {"shop": ["clothes", "shoes", "jewelry", "optician", "sports", "bag", "boutique", "fashion_accessories", "watches"]},
    "daily food": {"shop": ["supermarket", "butcher", "greengrocer", "deli", "beverages", "convenience", "kiosk", "organic", "bakery"]},
    "beauty": {"shop": ["beauty", "cosmetics", "chemist", "perfumery", "tattoo", "massage", "hairdresser"]},
    "nightlife": {"amenity": ["bar", "pub", "nightclub", "biergarten"]},
    "gastro": {"amenity": ["restaurant", "cafe", "fast_food", "ice_cream"]},
    "services": {"shop": ["dry_cleaning", "laundry", "tailor", "travel_agency", "mobile_phone", "copyshop", "florist"]},
    "culture": {"shop": ["books", "art", "stationery", "music", "antiques"]},
    "cars": {"shop": ["car_repair", "car", "tyres", "car_parts", "motorcycle"]},
    "vacant": {"shop": ["vacant"]},
}
PARTS = ["uni", "school", "office", "station"]

# building kinds (building_test.KIND); anything else is "other"
KIND = {"residential": {"apartments", "residential", "house", "detached", "terrace", "semidetached_house", "dormitory"},
        "commercial": {"commercial", "retail", "office", "supermarket", "kiosk", "hotel"},
        "industrial": {"industrial", "warehouse", "garage", "garages", "service", "carport", "shed", "hangar"},
        "public": {"school", "university", "public", "civic", "train_station", "transportation", "church", "hospital"}}

to_lonlat = Transformer.from_crs("EPSG:3035", "EPSG:4326", always_xy=True)


def group_of(tags: dict) -> str | None:
    for g, rule in GROUPS.items():
        for k, vals in rule.items():
            if tags.get(k) in vals:
                return g
    return None


def part_of(tags: dict) -> str | None:
    if tags.get("amenity") == "university":
        return "uni"
    if tags.get("amenity") == "school":
        return "school"
    if "office" in tags:
        return "office"
    if tags.get("railway") == "station":
        return "station"
    return None


def pct(v) -> np.ndarray:
    """Percentile rank within the squares, 0 to 1 (as model_analysis.pct)."""
    return rankdata(np.asarray(v, float), method="average") / len(v)


def load_points(path: Path, classify) -> pd.DataFrame:
    """As location_test.load_points: one row per OSM element and category, with x, y in EPSG:3035."""
    rows = []
    for e in json.loads(path.read_text(encoding="utf-8"))["elements"]:
        lat = e.get("lat", e.get("center", {}).get("lat"))
        lon = e.get("lon", e.get("center", {}).get("lon"))
        tags = e.get("tags", {})
        cat = classify(tags)
        if lat is None or cat is None:
            continue
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon, "cat": cat, "name": tags.get("name", "")})
    d = pd.DataFrame(rows, columns=["key", "lat", "lon", "cat", "name"]).drop_duplicates(["key", "cat"])
    x, y = ds._to_xy.transform(d.lon.values, d.lat.values)
    return d.assign(x=x, y=y).reset_index(drop=True)


def make_layers(points: pd.DataFrame) -> dict:
    return {name: ds.Layer(g[["x", "y"]].values, list(g.name), g.lat.values, g.lon.values)
            for name, g in points.groupby("layer")}


def reference_squares(biz: pd.DataFrame, layers: dict, pop: ds.Population) -> np.ndarray:
    cx0, cy0 = biz.x.min() + CORE_MARGIN_M, biz.y.min() + CORE_MARGIN_M
    cx1, cy1 = biz.x.max() - CORE_MARGIN_M, biz.y.max() - CORE_MARGIN_M
    grid = np.array([(a, b) for a in np.arange(cx0, cx1, GRID_STEP_M) + GRID_STEP_M / 2
                     for b in np.arange(cy0, cy1, GRID_STEP_M) + GRID_STEP_M / 2])
    has_pop = np.array([len(v) > 0 for v in pop.tree.query_ball_point(grid, 100)])
    has_shop = layers["shop"].count(grid, 100) > 0
    return grid[has_pop | has_shop]


def landlord_factors(grid, layers, pop, groups, parts) -> tuple[list[str], np.ndarray]:
    """The 39 location factors of service 2 per square, in the order of landlord_test.load_city."""
    def layer(df, cat):
        sub = df[df.cat == cat]
        return ds.Layer(sub[["x", "y"]].values, list(sub.name), sub.lat.values, sub.lon.values)
    any_type = next(iter(BUSINESS_TYPES))
    base = ds.raw_values(grid, layers, pop, any_type)
    cols = {"P": pct(base["residents"]), "M": pct(base["magnets"]), "T": pct(base["transit"]),
            "R": pct(layers["shop"].count(grid, scoring.SHOP_RADIUS_M))}
    for g in GROUPS:
        cols[f"mix_{g}"] = pct(layer(groups, g).count(grid, 200))
    for p in PARTS:
        cols[f"near_{p}"] = pct(layer(parts, p).count(grid, 500))
    for t in BUSINESS_TYPES:
        same = layers.get(t)
        cols[f"n_{t}"] = pct(same.count(grid, 300) if same else np.zeros(len(grid)))
    return list(cols), np.column_stack(list(cols.values()))


def load_buildings(path: Path) -> pd.DataFrame:
    """As building_test.load_buildings: bounding box in EPSG:3035, area, floors and kind."""
    els = json.loads(path.read_text(encoding="utf-8"))["elements"]
    b = pd.DataFrame([{**e["bounds"], **e.get("tags", {})} for e in els])
    x0, y0 = ds._to_xy.transform(b.minlon.values, b.minlat.values)
    x1, y1 = ds._to_xy.transform(b.maxlon.values, b.maxlat.values)
    out = pd.DataFrame({"x0": x0, "y0": y0, "x1": x1, "y1": y1})
    out["area"] = np.maximum((x1 - x0) * (y1 - y0), 1.0)
    out["levels"] = pd.to_numeric(b.get("building:levels"), errors="coerce")
    kind = b["building"].fillna("yes")
    out["kind"] = "other"
    for k, vals in KIND.items():
        out.loc[kind.isin(vals).values, "kind"] = k
    return out


def gzip_text(path: Path):
    """Write gzip without a time stamp, so the same data gives the same file (no needless git changes)."""
    return io.TextIOWrapper(gzip.GzipFile(path, "wb", mtime=0), encoding="utf-8", newline="")


def write_csv(path: Path, header: list[str], rows) -> None:
    with gzip_text(path) as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(rows)


def main(src: Path) -> None:
    ds.DATA_DIR.mkdir(exist_ok=True)

    biz = load_points(src / "munich_biz_2020.json", scoring.business_type)
    ctx = load_points(src / "munich_context_2020.json", scoring.context_category)
    places = load_points(src / "munich_places_2020.json", scoring.place_category)
    groups = load_points(src / "munich_places_2020.json", group_of)
    parts = load_points(src / "munich_context_2020.json", part_of)
    points = pd.concat([places[places.cat == "shop"].assign(layer="shop"),
                        ctx.assign(layer=ctx.cat),
                        biz.assign(layer=biz.cat)], ignore_index=True)

    pop_all = pd.read_parquet(src / "population_0.parquet")
    x0, y0 = biz.x.min() - POP_MARGIN_M, biz.y.min() - POP_MARGIN_M
    x1, y1 = biz.x.max() + POP_MARGIN_M, biz.y.max() + POP_MARGIN_M
    pop_df = pop_all[(pop_all.x > x0) & (pop_all.x < x1) & (pop_all.y > y0) & (pop_all.y < y1)]
    pop = ds.Population(pop_df[["x", "y"]].values, pop_df["value"].values.astype(float))

    layers = make_layers(points)
    grid = reference_squares(biz, layers, pop)
    lon, lat = to_lonlat.transform(grid[:, 0], grid[:, 1])
    g = {"map_date": ds.MAP_DATE, "xy": grid.tolist(),
         "lat": np.round(lat, 7).tolist(), "lon": np.round(lon, 7).tolist(), "R": {}, "D": {}}
    for i, t in enumerate(BUSINESS_TYPES):
        raw = ds.raw_values(grid, layers, pop, t)
        if i == 0:
            g["P"], g["M"], g["T"] = raw["residents"].tolist(), raw["magnets"].tolist(), raw["transit"].tolist()
        g["R"][t] = raw["shops"].tolist()
        g["D"][t] = raw["competition"].tolist()
    names, values = landlord_factors(grid, layers, pop, groups, parts)
    g["landlord_factors"] = {"names": names, "values": values.tolist()}

    write_csv(ds.POINTS_FILE, ["layer", "name", "lat", "lon", "x", "y"],
              ([r.layer, r.name, r.lat, r.lon, r.x, r.y] for r in points.itertuples()))
    write_csv(ds.POPULATION_FILE, ["x", "y", "value"], zip(pop_df.x, pop_df.y, pop_df["value"]))
    with gzip_text(ds.GRID_FILE) as f:
        json.dump(g, f)
    b = load_buildings(src / "munich_buildings.json")
    write_csv(ds.BUILDINGS_FILE, list(b.columns), b.itertuples(index=False))

    print(f"points {len(points)}, population cells {len(pop_df)}, reference squares {len(grid)}, "
          f"service 2 factors {len(names)}, buildings {len(b)}")
    for p in (ds.POINTS_FILE, ds.POPULATION_FILE, ds.GRID_FILE, ds.BUILDINGS_FILE):
        print(f"  {p.name}: {p.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/build_munich_data.py <path to Lagecheck_data>")
    main(Path(sys.argv[1]))
