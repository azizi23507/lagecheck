"""Landlord service test: for a place where a new business opened, would Lagecheck
have put the type that really opened among its top 3?

Data: files from download_more.py ({city}_biz_2020.json, {city}_biz_today.json,
{city}_context_2020.json, {city}_places_2020.json) and population_0.parquet.

For each city: 200 m grid, factors on the 2020 map, openings of each type since 2020.
Every (square, type) with a new opening is one "case". For each case we rank all
types and check where the real one lands.

Rankings compared (spatial cross-validation, 1 km blocks, 5 folds):
  guess      most common types first (no location information)
  our score  one score per type from P, M, T, R and that type's own competition,
             like the product (learned per type)
  all data   every free factor at once (shop mix, all types nearby, magnets split)
             in one model: the best we can do with this data

Results: top 1, top 3, average rank of the real type, and per type how well
"this type opens here vs another type" works (AUC).

Run next to location_test.py, weights_and_extras.py and model_analysis.py:
    python landlord_test.py
Writes landlord_results.json.
"""
import json, os

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.linear_model import LogisticRegression

import location_test as lt
import model_analysis as ma

CITIES = ["munich", "berlin", "hamburg", "cologne", "frankfurt"]
TYPES = {
    "cafe": ("amenity", "cafe"), "bakery": ("shop", "bakery"), "fast_food": ("amenity", "fast_food"),
    "hair_salon": ("shop", "hairdresser"), "restaurant": ("amenity", "restaurant"), "bar": ("amenity", "bar"),
    "pub": ("amenity", "pub"), "ice_cream": ("amenity", "ice_cream"), "pharmacy": ("amenity", "pharmacy"),
    "supermarket": ("shop", "supermarket"), "kiosk": ("shop", "kiosk"), "convenience": ("shop", "convenience"),
    "clothes": ("shop", "clothes"), "beauty": ("shop", "beauty"), "florist": ("shop", "florist"),
    "optician": ("shop", "optician"), "bicycle": ("shop", "bicycle"), "car_repair": ("shop", "car_repair"),
    "butcher": ("shop", "butcher"), "chemist": ("shop", "chemist"), "mobile_phone": ("shop", "mobile_phone"),
    "books": ("shop", "books"),
}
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
MIN_CASES = 40          # types with fewer openings in a city are left out there
rng = np.random.default_rng(1)


def biz_type(tags):
    for t, (k, v) in TYPES.items():
        if tags.get(k) == v:
            return t
    return None


def group_of(tags):
    for g, rule in GROUPS.items():
        for k, vals in rule.items():
            if tags.get(k) in vals:
                return g
    return None


def part_of(tags):
    if tags.get("amenity") == "university":
        return "uni"
    if tags.get("amenity") == "school":
        return "school"
    if "office" in tags:
        return "office"
    if tags.get("railway") == "station":
        return "station"
    return None


def tree(df, cat):
    sub = df[df.cat == cat]
    return cKDTree(sub[["x", "y"]].values) if len(sub) else None


def load_city(city, pop_all):
    biz20 = lt.load_points(f"{city}_biz_2020.json", biz_type)
    biznow = lt.load_points(f"{city}_biz_today.json", biz_type)
    ctx = lt.load_points(f"{city}_context_2020.json", lt.context_cat)
    places = lt.load_points(f"{city}_places_2020.json", lt.place_cat)
    groups = lt.load_points(f"{city}_places_2020.json", group_of)
    parts = lt.load_points(f"{city}_context_2020.json", part_of)
    x0, y0, x1, y1 = biz20.x.min() - 2000, biz20.y.min() - 2000, biz20.x.max() + 2000, biz20.y.max() + 2000
    pop = pop_all[(pop_all.x > x0) & (pop_all.x < x1) & (pop_all.y > y0) & (pop_all.y < y1)]
    C = lt.Context(pop, ctx, places, np.zeros((0, 2)), np.zeros((0, 2)))
    cx0, cy0, cx1, cy1 = biz20.x.min() + 1500, biz20.y.min() + 1500, biz20.x.max() - 1500, biz20.y.max() - 1500
    grid = np.array([(a, b) for a in np.arange(cx0, cx1, 200) + 100 for b in np.arange(cy0, cy1, 200) + 100])
    has_pop = np.array([len(v) > 0 for v in C.pt.query_ball_point(grid, 100)])
    has_shop = C.count(C.shop, grid, 100) > 0
    grid = grid[has_pop | has_shop]
    gtree = cKDTree(grid)

    base = C.factors(grid, None, False)
    feats = {"P": ma.pct(base["P"]), "M": ma.pct(base["M"]), "T": ma.pct(base["T"]),
             "R": ma.pct(C.count(C.shop, grid, 200))}
    for g in GROUPS:
        feats[f"mix_{g}"] = ma.pct(C.count(tree(groups, g), grid, 200))
    for p in ["uni", "school", "office", "station"]:
        feats[f"near_{p}"] = ma.pct(C.count(tree(parts, p), grid, 500))
    own_d, hits, n_open = {}, {}, {}
    for t in TYPES:
        old = biz20[biz20.cat == t].reset_index(drop=True)
        new = biznow[biznow.cat == t].reset_index(drop=True)
        same = cKDTree(old[["x", "y"]].values) if len(old) else None
        own_d[t] = ma.pct(C.count(same, grid, 300))
        feats[f"n_{t}"] = own_d[t]
        opened = lt.new_openings(old, new) if len(old) else new
        hits[t] = ma.to_grid(gtree, opened[["x", "y"]].values, len(grid))
        n_open[t] = int(hits[t].sum())
    return dict(grid=grid, F=pd.DataFrame(feats), own_d=own_d, hits=hits, n_open=n_open,
                n2020={t: int((biz20.cat == t).sum()) for t in TYPES})


def evaluate(cases_type, scores, types):
    """scores: (n_cases, n_types). Rank of the real type, 1 = best."""
    idx = np.array([types.index(t) for t in cases_type])
    real = scores[np.arange(len(idx)), idx]
    rank = 1 + (scores > real[:, None]).sum(1) + 0.5 * ((scores == real[:, None]).sum(1) - 1)
    return rank


def main():
    pop_all = pd.read_parquet(lt.POP)
    cities = [c for c in CITIES if os.path.exists(f"{c}_biz_2020.json")]
    print("cities:", cities)
    data = {c: load_city(c, pop_all) for c in cities}

    # types with enough openings in at least one city
    types = [t for t in TYPES if sum(data[c]["n_open"][t] for c in cities) >= MIN_CASES]
    print(f"\nopenings since 2020 (squares) per type and city; types used: {len(types)}")
    print(f"  {'type':<13}" + "".join(f"{c:>10}" for c in cities))
    for t in TYPES:
        mark = "" if t in types else "   (too few, left out)"
        print(f"  {t:<13}" + "".join(f"{data[c]['n_open'][t]:>10}" for c in cities) + mark)

    # stack all cities: one row per grid square
    rows, cases = [], []
    offset = 0
    for ci, c in enumerate(cities):
        d = data[c]
        n = len(d["grid"])
        blocks = ma.blocks_of(d["grid"]) + offset
        offset = blocks.max() + 1
        rows.append(pd.DataFrame({"city": c, "block": blocks, "sq": np.arange(n)}).join(d["F"]))
        for t in types:
            for s in np.where(d["hits"][t])[0]:
                cases.append((c, s, t))
    G = pd.concat(rows, ignore_index=True)
    key = {(c, s): i for i, (c, s) in enumerate(zip(G.city, G.sq))}
    cases = pd.DataFrame(cases, columns=["city", "sq", "type"])
    cases["row"] = [key[(c, s)] for c, s in zip(cases.city, cases.sq)]
    fold_of_block = np.random.default_rng(1).permutation(G.block.max() + 1) % 5
    G["fold"] = fold_of_block[G.block.values]
    cases["fold"] = G.fold.values[cases.row.values]
    print(f"\ncases (square + type with an opening): {len(cases)}, grid squares: {len(G)}")

    feat_all = [c for c in G.columns if c not in ("city", "block", "sq", "fold")]
    nT = len(types)
    S_guess = np.zeros((len(cases), nT))
    S_ours = np.zeros((len(cases), nT))
    S_all = np.zeros((len(cases), nT))
    for k in range(5):
        tr_c, te_c = cases.fold != k, cases.fold == k
        tr_g = G.fold != k
        # guess: share of each type among training cases
        freq = cases[tr_c].type.value_counts(normalize=True).reindex(types).fillna(0).values
        S_guess[te_c.values] = freq
        # our score: per type, P M T R + own competition, trained on all training squares
        for j, t in enumerate(types):
            own = np.concatenate([data[c]["own_d"][t] for c in cities])
            y = np.concatenate([data[c]["hits"][t] for c in cities]).astype(int)
            X = np.column_stack([G[["P", "M", "T", "R"]].values, own])
            if y[tr_g.values].sum() < 5:
                S_ours[te_c.values, j] = -9
                continue
            m = LogisticRegression(C=1.0, max_iter=1000).fit(X[tr_g.values], y[tr_g.values])
            S_ours[te_c.values, j] = m.decision_function(X[cases.row.values[te_c.values]])
        # all data: one multinomial model on the cases
        Xc = G[feat_all].values[cases.row.values]
        mu, sd = Xc[tr_c.values].mean(0), Xc[tr_c.values].std(0) + 1e-9
        m = LogisticRegression(C=0.3, max_iter=2000).fit((Xc[tr_c.values] - mu) / sd, cases.type[tr_c].values)
        P = m.predict_proba((Xc[te_c.values] - mu) / sd)
        cols = list(m.classes_)
        S_all[te_c.values] = np.column_stack([P[:, cols.index(t)] if t in cols else np.zeros(len(P)) for t in types])

    results = {"cities": cities, "types": types, "n_cases": int(len(cases)), "overall": {}, "per_city": {}, "per_type": {}}
    blocks_c = G.block.values[cases.row.values]
    boot = ma.boot_weights(np.unique(blocks_c, return_inverse=True)[1], 200)
    print(f"\nRANKING {nT} TYPES FOR A PLACE WHERE SOMETHING NEW OPENED (random guess: top 3 = {3 / nT:.0%})")
    print(f"  {'ranking':<10} {'top 1':>8} {'top 3':>8} {'avg rank':>9}   95% range top 3")
    for name, S in (("guess", S_guess), ("our score", S_ours), ("all data", S_all)):
        r = evaluate(cases.type.values, S, types)
        top1, top3 = float((r <= 1).mean()), float((r <= 3).mean())
        b = ma.summary([np.average(r <= 3, weights=bw) for bw in boot if bw.sum() > 0])
        print(f"  {name:<10} {top1:>8.1%} {top3:>8.1%} {r.mean():>9.2f}   [{b['lo']:.1%}, {b['hi']:.1%}]")
        results["overall"][name] = {"top1": top1, "top3": top3, "avg_rank": float(r.mean()), "top3_lo": b["lo"], "top3_hi": b["hi"]}
        for c in cities:
            mc = (cases.city == c).values
            if mc.sum():
                results["per_city"].setdefault(c, {})[name] = {"top3": float((r[mc] <= 3).mean()), "n": int(mc.sum())}
    print("\n  top 3 per city:  " + "  ".join(
        f"{c} " + "/".join(f"{results['per_city'][c][n]['top3']:.0%}" for n in ('guess', 'our score', 'all data'))
        for c in results["per_city"]) + "   (guess / our score / all data)")

    print("\nPER TYPE: 'this type opened here rather than another type' (AUC, 0.5 = guessing)")
    for j, t in enumerate(types):
        y = (cases.type.values == t).astype(float)
        a_ours = ma.auc_fast(ma.auc_prep(S_ours[:, j]), y)
        a_all = ma.auc_fast(ma.auc_prep(S_all[:, j]), y)
        results["per_type"][t] = {"cases": int(y.sum()), "auc_ours": a_ours, "auc_all": a_all}
        print(f"  {t:<13} cases {int(y.sum()):>5}   our score {a_ours:.3f}   all data {a_all:.3f}")

    # does learning in other cities work for Munich? (only if there are other cities)
    if len(cities) > 1 and "munich" in cities:
        tr_c, te_c = (cases.city != "munich").values, (cases.city == "munich").values
        Xc = G[feat_all].values[cases.row.values]
        mu, sd = Xc[tr_c].mean(0), Xc[tr_c].std(0) + 1e-9
        m = LogisticRegression(C=0.3, max_iter=2000).fit((Xc[tr_c] - mu) / sd, cases.type[tr_c].values)
        P = m.predict_proba((Xc[te_c] - mu) / sd)
        cols = list(m.classes_)
        S = np.column_stack([P[:, cols.index(t)] if t in cols else np.zeros(len(P)) for t in types])
        r = evaluate(cases.type.values[te_c], S, types)
        results["transfer_to_munich_top3"] = float((r <= 3).mean())
        print(f"\nlearned only in the other cities, tested on Munich: top 3 = {(r <= 3).mean():.1%}")

    json.dump(results, open("landlord_results.json", "w"), indent=1)
    print("\nsaved landlord_results.json")


if __name__ == "__main__":
    main()
