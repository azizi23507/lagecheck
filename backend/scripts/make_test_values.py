"""Write the expected values for tests/test_against_scripts.py with the ORIGINAL test scripts.

The values come from the test scripts in Lagecheck_data/tests (location_test.py,
landlord_test.py, model_analysis.py), not from the backend code, so the tests
check that the backend port gives the same numbers.

Service 1, for a few Munich points: raw factors with the same radii and tags,
percentiles against the 6,108 reference squares of landlord_test.load_city
(ties count half, model_analysis.ref_pct), and the score with the weights in
app/weights.py. R follows the agreed rule: shops and gastronomy within 200 m,
minus the same type only if that type is in the shop count.

Service 2, for a few Munich shops that opened since 2020: the top 3 of the final
model (logistic regression C=0.003 + random forest, average), trained on all
Munich cases including same-type takeovers (case set b, as train_landlord.py)
with the functions of final_landlord_test_v2.py.

Run from backend/:
    python scripts/make_test_values.py C:/Users/.../Documents/Lagecheck_data
Writes tests/fixtures/script_values.json.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))
from app.weights import BUSINESS_TYPES  # noqa: E402

# Munich points: the 3 demo addresses and 7 others across the city
POINTS = [
    ("Leopoldstraße 50", 48.1578048, 11.5853266),
    ("Siegfriedstraße 11", 48.1631897, 11.5840622),
    ("Herzogstraße 61", 48.162454, 11.5759519),
    ("Marienplatz", 48.13743, 11.57549),
    ("Hauptbahnhof", 48.14036, 11.55875),
    ("Sendling", 48.1182, 11.5403),
    ("Pasing", 48.1499, 11.4618),
    ("Giesing", 48.1103, 11.5880),
    ("Neuperlach", 48.1010, 11.6460),
    ("Moosach", 48.1795, 11.5100),
]


def service1(L, lt, ma):
    pop = pd.read_parquet(lt.POP)
    d = L.load_city("munich", pop)
    grid = d["grid"]
    biz20 = lt.load_points("munich_biz_2020.json", L.biz_type)
    ctx = lt.load_points("munich_context_2020.json", lt.context_cat)
    places = lt.load_points("munich_places_2020.json", lt.place_cat)
    x0, y0, x1, y1 = biz20.x.min() - 2000, biz20.y.min() - 2000, biz20.x.max() + 2000, biz20.y.max() + 2000
    C = lt.Context(pop[(pop.x > x0) & (pop.x < x1) & (pop.y > y0) & (pop.y < y1)], ctx, places,
                   np.zeros((0, 2)), np.zeros((0, 2)))

    def raw(pts, t):
        old = biz20[biz20.cat == t]
        same = cKDTree(old[["x", "y"]].values) if len(old) else None
        f = C.factors(pts, same, False)
        k, v = L.TYPES[t]
        counted = lt.place_cat({k: v}) == "shop"
        R = C.count(C.shop, pts, 200) - (C.count(same, pts, 200) if counted else 0)
        return {"shops": np.maximum(R, 0), "residents": f["P"].values, "magnets": f["M"].values,
                "transit": f["T"].values, "competition": f["D"].values}

    pts = lt.xy([p[2] for p in POINTS], [p[1] for p in POINTS])
    out = {"grid_squares": int(len(grid)), "points": []}
    grid_raw = {t: raw(grid, t) for t in BUSINESS_TYPES}
    out["grid_sums"] = {t: {k: float(np.sum(v)) for k, v in grid_raw[t].items()} for t in BUSINESS_TYPES}
    for (name, lat, lon), p in zip(POINTS, pts):
        dist = float(cKDTree(grid).query(p)[0])
        entry = {"name": name, "lat": lat, "lon": lon, "square_m": dist, "types": {}}
        for t in BUSINESS_TYPES:
            r = {k: float(v[0]) for k, v in raw(p[None, :], t).items()}
            F = {k: float(ma.ref_pct([r[k]], grid_raw[t][k])[0]) for k in r}   # 0 to 1
            w = BUSINESS_TYPES[t]["weights"]
            s = 100 * (w["shops"] * F["shops"] + w["residents"] * F["residents"] + w["magnets"] * F["magnets"]
                       + w["transit"] * F["transit"] + w["competition"] * (1 - F["competition"]))
            entry["types"][t] = {"raw": r, "factors": {k: 100 * v for k, v in F.items()}, "score": s}
        out["points"].append(entry)
    return out


def service2(L, lt, ma, v2, BT, n_shops=8):
    from pyproj import Transformer
    pop = pd.read_parquet(lt.POP)
    d = L.load_city("munich", pop)
    b20 = lt.load_points("munich_biz_2020.json", L.biz_type)
    now = lt.load_points("munich_biz_today.json", L.biz_type)
    pl20 = pd.concat([lt.load_points("munich_places_2020.json", v2.prev_cat),
                      lt.load_points("munich_biz_2020.json", v2.prev_cat)]).drop_duplicates("key").reset_index(drop=True)
    cases, _ = v2.find_cases(b20, now, pl20)
    cases, types = v2.on_grid(cases, cKDTree(d["grid"]))      # set (b), as trained for the app
    b = BT.load_buildings("munich_buildings.json")
    loc, prev, building = v2.features(cases, d["F"], b)
    X, y = np.column_stack([loc, prev, building]), cases.cat.to_numpy(object)
    lr = v2.logistic(0.003).fit(X, y)
    rf = v2.forest().fit(X, y)
    chance = (v2.predict(lr, X, y, np.arange(len(y)), np.arange(len(y)), types)
              + v2.predict(rf, X, y, np.arange(len(y)), np.arange(len(y)), types)) / 2
    to_ll = Transformer.from_crs("EPSG:3035", "EPSG:4326", always_xy=True)
    shops = []
    for i in np.linspace(0, len(cases) - 1, n_shops).astype(int):
        lon, lat = to_ll.transform(cases.x[i], cases.y[i])
        order = np.argsort(-chance[i])
        shops.append({"key": cases.key[i], "lat": lat, "lon": lon, "previous_use": cases.prev[i], "opened": y[i],
                      "top3": [types[j] for j in order[:3]], "chance": dict(zip(types, chance[i].round(6).tolist()))})
    return {"n_cases": int(len(cases)), "types": types, "n_factors": int(X.shape[1]),
            "factor_sums": X.sum(0).round(6).tolist(), "location_factor_sums": d["F"].values.sum(0).round(6).tolist(),
            "shops": shops}


def main(src: Path) -> None:
    sys.path.insert(0, str(src / "tests"))
    os.chdir(src)                     # the test scripts read their files from the working directory
    import landlord_test as L
    import location_test as lt
    import model_analysis as ma
    import final_landlord_test_v2 as v2
    import building_test as BT
    values = {"service1": service1(L, lt, ma), "service2": service2(L, lt, ma, v2, BT)}
    target = BACKEND / "tests" / "fixtures" / "script_values.json"
    target.parent.mkdir(exist_ok=True)
    target.write_text(json.dumps(values, indent=1), encoding="utf-8")
    print("saved", target)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("usage: python scripts/make_test_values.py <path to Lagecheck_data>")
    main(Path(sys.argv[1]))
