"""Build the Munich data tables the API loads, from the files in Lagecheck_data.

Input (the OpenStreetMap snapshot of 1 Jan 2020, downloaded by download_more.py,
and the Zensus 2022 grid):
    munich_biz_2020.json, munich_context_2020.json, munich_places_2020.json,
    population_0.parquet

Output in backend/app/data/ (small enough for git):
    munich_points.csv.gz       shops, magnets, stations, bus stops, the 22 business types
    munich_population.csv.gz   residents per 100 m cell around Munich
    munich_grid.json.gz        the 6,108 reference squares (200 m) with raw values per factor and type

Reference squares as in landlord_test.load_city: a 200 m grid 1.5 km inside the
area of the 22 business types, keeping squares with residents or a shop within
100 m.

Run from backend/ (needs pandas and pyarrow, see scripts/requirements.txt):
    python scripts/build_munich_data.py C:/Users/.../Documents/Lagecheck_data
"""
from __future__ import annotations

import csv
import gzip
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import data_source as ds  # noqa: E402
from app import scoring  # noqa: E402
from app.weights import BUSINESS_TYPES  # noqa: E402

GRID_STEP_M = 200
CORE_MARGIN_M = 1500        # squares are this far inside the area of the businesses
POP_MARGIN_M = 2000         # residents are loaded this far around it

to_lonlat = Transformer.from_crs("EPSG:3035", "EPSG:4326", always_xy=True)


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


def main(src: Path) -> None:
    out = Path(__file__).resolve().parents[1] / "app" / "data"
    out.mkdir(exist_ok=True)

    biz = load_points(src / "munich_biz_2020.json", scoring.business_type)
    ctx = load_points(src / "munich_context_2020.json", scoring.context_category)
    places = load_points(src / "munich_places_2020.json", scoring.place_category)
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

    with gzip.open(ds.POINTS_FILE, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["layer", "name", "lat", "lon", "x", "y"])
        for r in points.itertuples():
            w.writerow([r.layer, r.name, r.lat, r.lon, r.x, r.y])
    with gzip.open(ds.POPULATION_FILE, "wt", encoding="utf-8", newline="") as f:
        w = csv.writer(f)
        w.writerow(["x", "y", "value"])
        for x, y, v in zip(pop_df.x, pop_df.y, pop_df["value"]):
            w.writerow([x, y, v])
    with gzip.open(ds.GRID_FILE, "wt", encoding="utf-8") as f:
        json.dump(g, f)

    print(f"points {len(points)}, population cells {len(pop_df)}, reference squares {len(grid)}")
    for p in (ds.POINTS_FILE, ds.POPULATION_FILE, ds.GRID_FILE):
        print(f"  {p.name}: {p.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/build_munich_data.py <path to Lagecheck_data>")
    main(Path(sys.argv[1]))
