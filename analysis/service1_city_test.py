"""Service 1 in another city: does the area score with the Munich weights find where businesses open?

The score is built exactly as in the app: percentiles against the squares of the city itself, shops
without the same type, and the weights of backend/app/weights.py, which were learned in Munich.
Outcome: squares (200 m) that got a new business of the type between 1 Jan 2020 and Dec 2026.
AUC 0.5 = no better than chance, 1 = perfect.

Rules, set on 24 Dec 2026 before any Berlin result was seen:
  1. The city can go into the app if the median AUC of the 22 types is at least 0.75 and at most 0.05
     below the median in Munich.
  2. A type with an AUC below 0.70 gets the reliability "low" in that city (in Munich: car repair with
     0.60, all others have 0.73 or more).
  3. The weights are not changed, whatever comes out. "own weights" (learned in the city itself, spatial
     cross-validation) only shows how much would be possible.

Run in the folder of the data files (Lagecheck_data):
    python <repo>/analysis/service1_city_test.py munich berlin
"""
import sys
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "backend")]
import landlord_test as L  # noqa: E402
import location_test as lt  # noqa: E402
import model_analysis as ma  # noqa: E402
from app.weights import BUSINESS_TYPES  # noqa: E402

MIN_OPENINGS = 20


def city_scores(city, pop_all):
    """Per type: openings per square, the score of the app, and the five factors."""
    d = L.load_city(city, pop_all)
    grid = d["grid"]
    ctx = lt.load_points(f"{city}_context_2020.json", lt.context_cat)
    places = lt.load_points(f"{city}_places_2020.json", lt.place_cat)
    biz = lt.load_points(f"{city}_biz_2020.json", L.biz_type)
    C = lt.Context(pop_all.iloc[:1], ctx, places, np.zeros((0, 2)), np.zeros((0, 2)))
    shops = C.count(C.shop, grid, 200)
    near_shop = C.count(C.shop, grid, 100) > 0
    out = {}
    for t in L.TYPES:
        own = C.count(L.tree(biz, t), grid, 200)
        # as scoring.shops_value: a type that is not in the shop count (pharmacy) is not subtracted
        other = shops if t == "pharmacy" else np.maximum(shops - own, 0)
        f = {"shops": ma.pct(other), "residents": d["F"]["P"].values, "magnets": d["F"]["M"].values,
             "transit": d["F"]["T"].values, "competition": np.asarray(d["own_d"][t])}
        w = BUSINESS_TYPES[t]["weights"]
        score = sum(w[k] * (1 - v if k == "competition" else v) for k, v in f.items())
        out[t] = (d["hits"][t].astype(float), score, np.column_stack(list(f.values())))
    return grid, near_shop, out


def main(cities):
    pop = pd.read_parquet(lt.POP)
    medians = {}
    for city in cities:
        grid, near_shop, types = city_scores(city, pop)
        blocks = ma.blocks_of(grid)
        folds = ma.folds_of(blocks)
        boot = ma.boot_weights(blocks, 200)
        print(f"\n==================== {city.upper()}: {len(grid)} squares, {near_shop.sum()} of them with a shop within 100 m ====================")
        print(f"{'type':<13}{'openings':>9}{'Munich weights':>16}   {'95% range':<14}{'shop squares only':>18}{'own weights (CV)':>18}")
        rows = []
        for t, (y, score, X) in types.items():
            if y.sum() < MIN_OPENINGS:
                print(f"{t:<13}{int(y.sum()):>9}   too few openings")
                continue
            i = ma.auc_prep(score)
            s = ma.summary([ma.auc_fast(i, y, w) for w in boot])
            oof = np.zeros(len(y))
            for k in range(5):
                m = LogisticRegression(C=1, max_iter=1000).fit(X[folds != k], y[folds != k])
                oof[folds == k] = m.decision_function(X[folds == k])
            r = (ma.auc_fast(i, y), ma.auc_fast(ma.auc_prep(score[near_shop]), y[near_shop]), ma.auc_fast(ma.auc_prep(oof), y))
            rows.append(r)
            print(f"{t:<13}{int(y.sum()):>9}{r[0]:>16.3f}   [{s['lo']:.2f}, {s['hi']:.2f}]  {r[1]:>18.3f}{r[2]:>18.3f}{'   LOW' if r[0] < 0.70 else ''}")
        medians[city] = np.median(np.array(rows), axis=0)
        print(f"{'median':<13}{'':>9}{medians[city][0]:>16.3f}{'':>17}{medians[city][1]:>18.3f}{medians[city][2]:>18.3f}")
    if "munich" in medians:
        for city in cities:
            if city != "munich":
                a, b = medians[city][0], medians["munich"][0]
                print(f"\nrule 1 for {city}: median {a:.3f} (at least 0.750), {b - a:+.3f} below Munich (at most 0.050): "
                      f"{'PASSED' if a >= 0.75 and b - a <= 0.05 else 'NOT PASSED'}")


if __name__ == "__main__":
    main(sys.argv[1:] or ["munich", "berlin"])
