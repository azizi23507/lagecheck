"""Does the building (size, floors, kind) help say which type opens in a shop? Munich.

Cases: every business that opened since 2020 (22 types, at its own location).
Rankings compared with spatial cross-validation (1 km blocks, 5 folds):
  guess              most common types first
  location           all free location factors (as in landlord_test.py)
  location+building  plus the building the shop is in
  building only      only the building
Needs munich_biz_*.json, munich_context_2020.json, munich_places_2020.json,
munich_buildings.json and population_0.parquet.
"""
import json

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.linear_model import LogisticRegression

import landlord_test as L
import location_test as lt
import model_analysis as ma

KIND = {"residential": {"apartments", "residential", "house", "detached", "terrace", "semidetached_house", "dormitory"},
        "commercial": {"commercial", "retail", "office", "supermarket", "kiosk", "hotel"},
        "industrial": {"industrial", "warehouse", "garage", "garages", "service", "carport", "shed", "hangar"},
        "public": {"school", "university", "public", "civic", "train_station", "transportation", "church", "hospital"}}


def load_buildings(path):
    els = json.load(open(path))["elements"]
    b = pd.DataFrame([{**e["bounds"], **e.get("tags", {})} for e in els])
    p0 = lt.xy(b.minlon.values, b.minlat.values)
    p1 = lt.xy(b.maxlon.values, b.maxlat.values)
    x0, y0, x1, y1 = p0[:, 0], p0[:, 1], p1[:, 0], p1[:, 1]
    b["x0"], b["y0"], b["x1"], b["y1"] = x0, y0, x1, y1
    b["area"] = np.maximum((x1 - x0) * (y1 - y0), 1.0)
    b["levels"] = pd.to_numeric(b.get("building:levels"), errors="coerce")
    kind = b["building"].fillna("yes")
    b["kind"] = "other"
    for k, vals in KIND.items():
        b.loc[kind.isin(vals), "kind"] = k
    return b.reset_index(drop=True)


def building_of(pts, b):
    """Smallest building whose box contains the point; else the nearest within 30 m; else none."""
    cx, cy = (b.x0 + b.x1).values / 2, (b.y0 + b.y1).values / 2
    tree = cKDTree(np.column_stack([cx, cy]))
    out = np.full(len(pts), -1)
    for i, (x, y) in enumerate(pts):
        idx = np.array(tree.query_ball_point((x, y), 300), int)
        if len(idx):
            inside = idx[(b.x0.values[idx] <= x) & (b.x1.values[idx] >= x) & (b.y0.values[idx] <= y) & (b.y1.values[idx] >= y)]
            if len(inside):
                out[i] = inside[np.argmin(b.area.values[inside])]
                continue
        dist, j = tree.query((x, y))
        if dist <= 30:
            out[i] = j
    return out


def main():
    pop = pd.read_parquet(lt.POP)
    d = L.load_city("munich", pop)
    grid, F = d["grid"], d["F"]
    gtree = cKDTree(grid)
    biz20 = lt.load_points("munich_biz_2020.json", L.biz_type)
    biznow = lt.load_points("munich_biz_today.json", L.biz_type)
    rows = []
    for t in L.TYPES:
        old = biz20[biz20.cat == t].reset_index(drop=True)
        new = biznow[biznow.cat == t].reset_index(drop=True)
        o = lt.new_openings(old, new) if len(old) else new
        rows.append(o.assign(type=t))
    op = pd.concat(rows, ignore_index=True)
    dist, sq = gtree.query(op[["x", "y"]].values)
    op = op[dist <= 150].reset_index(drop=True)
    op["sq"] = sq[dist <= 150]
    counts = op.type.value_counts()
    types = [t for t in L.TYPES if counts.get(t, 0) >= L.MIN_CASES]
    op = op[op.type.isin(types)].reset_index(drop=True)

    b = load_buildings("munich_buildings.json")
    bi = building_of(op[["x", "y"]].values, b)
    found = bi >= 0
    print(f"buildings: {len(b)}; openings used: {len(op)} ({len(types)} types); inside or near a building: {found.mean():.0%}")
    area = np.where(found, b.area.values[np.maximum(bi, 0)], np.nan)
    levels = np.where(found, b.levels.values[np.maximum(bi, 0)], np.nan)
    kind = np.where(found, b.kind.values[np.maximum(bi, 0)], "none")
    B = pd.DataFrame({"log_area": np.log(np.nan_to_num(area, nan=np.nanmedian(area))),
                      "levels": np.nan_to_num(levels, nan=np.nanmedian(levels)),
                      "levels_known": ~np.isnan(levels)})
    for k in list(KIND) + ["other", "none"]:
        B[f"kind_{k}"] = (kind == k).astype(float)
    print("\nmedian building box (m2) and share in residential buildings, per type:")
    for t in types:
        m = (op.type == t).values
        print(f"  {t:<13} {np.nanmedian(area[m]):>8.0f} m2   residential {np.mean(kind[m] == 'residential'):.0%}   "
              f"commercial {np.mean(kind[m] == 'commercial'):.0%}   industrial {np.mean(kind[m] == 'industrial'):.0%}")

    blocks = ma.blocks_of(grid)[op.sq.values]
    folds = ma.folds_of(ma.blocks_of(grid))[op.sq.values]
    y = op.type.values
    Xloc = F.values[op.sq.values]
    sets = {"location": Xloc, "location+building": np.column_stack([Xloc, B.values.astype(float)]),
            "building only": B.values.astype(float)}
    S = {k: np.zeros((len(op), len(types))) for k in ["guess"] + list(sets)}
    for k in range(5):
        tr, te = folds != k, folds == k
        S["guess"][te] = pd.Series(y[tr]).value_counts(normalize=True).reindex(types).fillna(0).values
        for name, X in sets.items():
            mu, sd = X[tr].mean(0), X[tr].std(0) + 1e-9
            m = LogisticRegression(C=0.3, max_iter=3000).fit((X[tr] - mu) / sd, y[tr])
            P = m.predict_proba((X[te] - mu) / sd)
            cl = list(m.classes_)
            S[name][te] = np.column_stack([P[:, cl.index(t)] if t in cl else np.zeros(len(P)) for t in types])
    boot = ma.boot_weights(np.unique(blocks, return_inverse=True)[1], 200)
    r_guess = L.evaluate(y, S["guess"], types)
    print(f"\nRANKING {len(types)} TYPES AT THE SHOP ITSELF (random top 3 = {3 / len(types):.0%})")
    res = {}
    for name in S:
        r = L.evaluate(y, S[name], types)
        dd = ma.summary([np.average(r <= 3, weights=w) - np.average(r_guess <= 3, weights=w) for w in boot if w.sum() > 0])
        print(f"  {name:<18} top 1 {(r <= 1).mean():6.1%}   top 3 {(r <= 3).mean():6.1%}   vs guess {dd['mid']:+.1%} [{dd['lo']:+.1%},{dd['hi']:+.1%}]")
        res[name] = {"top1": float((r <= 1).mean()), "top3": float((r <= 3).mean()), "gain_lo": dd["lo"], "gain_hi": dd["hi"]}
    print("\nPER TYPE (AUC, 0.5 = guessing): location -> location+building")
    for j, t in enumerate(types):
        yy = (y == t).astype(float)
        a1 = ma.auc_fast(ma.auc_prep(S["location"][:, j]), yy)
        a2 = ma.auc_fast(ma.auc_prep(S["location+building"][:, j]), yy)
        print(f"  {t:<13} cases {int(yy.sum()):>4}   {a1:.3f} -> {a2:.3f}")
    json.dump(res, open("building_results.json", "w"), indent=1)


if __name__ == "__main__":
    main()
