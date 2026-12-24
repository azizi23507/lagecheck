"""Build the data tables of one city the API loads, from the files in Lagecheck_data.

Two maps (the Zensus 2022 grid population_0.parquet is the same for both):
    current  the app: files of scripts/extract_osm_current.py in Lagecheck_data/osm_current/
             (<city>_biz_current.json, <city>_context_current.json, <city>_places_current.json,
             <city>_buildings_current.json, <city>_map_date.txt); output in backend/app/data/
    2020     our tests: the OpenStreetMap snapshot of 1 Jan 2020 (download_more.py) and the
             building outlines of download_buildings.py (<city>_biz_2020.json,
             <city>_context_2020.json, <city>_places_2020.json, <city>_buildings.json);
             output in backend/app/data/osm_2020/ (the service 2 model is trained on it)

The reference squares (6,108 in Munich, 9,701 in Berlin) always come from the 2020 map, so they
stay the same squares the weights were checked on; with the current map only their values are new.

Output (in the folder of the map):
    <city>_points.csv.gz       shops, magnets, stations, bus stops, the 22 business types
    <city>_population.csv.gz   residents per 100 m cell in and around the city
    <city>_grid.json.gz        the reference squares (200 m): raw values per factor
                               and type (service 1), the 39 location factors (service 2)
    <city>_buildings.csv.gz    building boxes, floors and kind (service 2)
In git: the current tables of both cities and the small 2020 tables of Munich (for the tests).

Reference squares and service 2 factors as in landlord_test.load_city; building
table as in building_test.load_buildings.

Run from backend/ (needs pandas and pyarrow, see scripts/requirements.txt):
    python scripts/build_city_data.py C:/Users/.../Documents/Lagecheck_data munich current
    python scripts/build_city_data.py C:/Users/.../Documents/Lagecheck_data munich 2020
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
from app.cities import CITIES  # noqa: E402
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
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon, "cat": cat, "name": tags.get("name", "").removesuffix(" [site]"),
                     "type": scoring.place_type(tags, cat)})
    d = pd.DataFrame(rows, columns=["key", "lat", "lon", "cat", "name", "type"]).drop_duplicates(["key", "cat"])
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


def map_files(src: Path, city: str, osm: str) -> dict:
    """Input files and output folder of one map ("current" or "2020")."""
    if osm == "2020":
        return {"biz": src / f"{city}_biz_2020.json", "context": src / f"{city}_context_2020.json",
                "places": src / f"{city}_places_2020.json", "buildings": src / f"{city}_buildings.json",
                "date": "1 Jan 2020", "out": ds.DATA_2020_DIR}
    cur = src / "osm_current"
    return {"biz": cur / f"{city}_biz_current.json", "context": cur / f"{city}_context_current.json",
            "places": cur / f"{city}_places_current.json", "buildings": cur / f"{city}_buildings_current.json",
            "date": (cur / f"{city}_map_date.txt").read_text(encoding="utf-8").strip(), "out": ds.APP_DATA_DIR}


def main(src: Path, city: str, osm: str) -> None:
    files = map_files(src, city, osm)
    files["out"].mkdir(parents=True, exist_ok=True)
    ds.use_data_dir(files["out"])                  # the output files below

    biz = load_points(files["biz"], scoring.business_type)
    ctx = load_points(files["context"], scoring.context_category)
    places = load_points(files["places"], scoring.place_category)
    groups = load_points(files["places"], group_of)
    parts = load_points(files["context"], part_of)
    points = pd.concat([places[places.cat == "shop"].assign(layer="shop"),
                        ctx.assign(layer=ctx.cat),
                        biz.assign(layer=biz.cat)], ignore_index=True)

    # reference squares and the population window always from the 2020 map (the same squares as our tests)
    biz_2020 = load_points(src / f"{city}_biz_2020.json", scoring.business_type)
    places_2020 = load_points(src / f"{city}_places_2020.json", scoring.place_category)
    shops_2020 = places_2020[places_2020.cat == "shop"]
    pop_all = pd.read_parquet(src / "population_0.parquet")
    x0, y0 = biz_2020.x.min() - POP_MARGIN_M, biz_2020.y.min() - POP_MARGIN_M
    x1, y1 = biz_2020.x.max() + POP_MARGIN_M, biz_2020.y.max() + POP_MARGIN_M
    pop_df = pop_all[(pop_all.x > x0) & (pop_all.x < x1) & (pop_all.y > y0) & (pop_all.y < y1)]
    pop = ds.Population(pop_df[["x", "y"]].values, pop_df["value"].values.astype(float))
    shop_layer_2020 = ds.Layer(shops_2020[["x", "y"]].values, list(shops_2020.name), shops_2020.lat.values,
                               shops_2020.lon.values)
    grid = reference_squares(biz_2020, {"shop": shop_layer_2020}, pop)

    layers = make_layers(points)
    lon, lat = to_lonlat.transform(grid[:, 0], grid[:, 1])
    g = {"map_date": files["date"], "xy": grid.tolist(),
         "lat": np.round(lat, 7).tolist(), "lon": np.round(lon, 7).tolist(), "R": {}, "D": {}}
    for i, t in enumerate(BUSINESS_TYPES):
        raw = ds.raw_values(grid, layers, pop, t)
        if i == 0:
            g["P"], g["M"], g["T"] = raw["residents"].tolist(), raw["magnets"].tolist(), raw["transit"].tolist()
        g["R"][t] = raw["shops"].tolist()
        g["D"][t] = raw["competition"].tolist()
    names, values = landlord_factors(grid, layers, pop, groups, parts)
    g["landlord_factors"] = {"names": names, "values": values.tolist()}

    write_csv(ds.table(city, "points"), ["layer", "name", "type", "lat", "lon", "x", "y"],
              ([r.layer, r.name, r.type, r.lat, r.lon, r.x, r.y] for r in points.itertuples()))
    write_csv(ds.table(city, "population"), ["x", "y", "value"], zip(pop_df.x, pop_df.y, pop_df["value"]))
    with gzip_text(ds.table(city, "grid")) as f:
        json.dump(g, f)
    b = load_buildings(files["buildings"])
    write_csv(ds.table(city, "buildings"), list(b.columns), b.itertuples(index=False))

    print(f"{city}, map {osm} ({files['date']}): points {len(points)}, population cells {len(pop_df)}, reference squares {len(grid)}, "
          f"service 2 factors {len(names)}, buildings {len(b)}")
    for p in (ds.table(city, t) for t in ds.TABLES):
        print(f"  {p.name}: {p.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 4 or sys.argv[2] not in CITIES or sys.argv[3] not in ("current", "2020"):
        sys.exit(f"usage: python scripts/build_city_data.py <path to Lagecheck_data> {'|'.join(CITIES)} current|2020")
    main(Path(sys.argv[1]), sys.argv[2], sys.argv[3])
