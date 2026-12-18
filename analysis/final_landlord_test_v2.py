"""Landlord test, version 2: which type of business opens next at a spot? Munich.

Changes from final_landlord_test.py:
  1. Previous use. If the map entry itself was a business in 2020, that is the
     previous use. Otherwise it is the nearest 2020 business within 10 m that is
     no longer there today, so open neighbours don't count. This can only be
     checked for the 22 types: other shops may still be neighbours.
  2. Cases. A new business at an old map entry (a different name) now counts.
     Respelled names, and businesses whose name was already within 40 m in 2020,
     don't count as new.
  3. Better model: average of a strongly regularised logistic regression
     (C = 0.003) and a random forest. These settings were chosen on Munich and are
     fixed here; another city is needed for an independent check. The regression
     is also shown alone, to see what the forest adds.
  4. Results are averaged over 5 random splits into folds (1 km blocks). The 95%
     ranges come from a bootstrap over the blocks.

Two sets of cases:
  (a) main result: without takeovers of a map entry by the same type
  (b) with all takeovers
In (a), cases are left out because of their outcome, so for an old map entry the
new type always differs from the previous one. A model can learn that. The row
"better, no previous use" can't, and shows how much of the result depends on it.

Run in Lagecheck_data, with the tests folder on the import path:
    python tests/final_landlord_test_v2.py
"""
import difflib
import re
import warnings

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

import building_test as BT
import landlord_test as L
import location_test as lt
import model_analysis as ma

warnings.filterwarnings("ignore", category=FutureWarning)      # 'C' is renamed in newer scikit-learn

SPLITS = 5
FOLDS = 5
N_BOOT = 500
MODELS = ["guess", "same type, then common", "current model", "logistic C=0.003 alone",
          "better model", "better, no previous use"]


# ---------- cases and previous use ----------

def prev_cat(tags):
    t = L.biz_type(tags)
    if t:
        return t
    if "shop" in tags:
        return "vacant shop" if tags["shop"] == "vacant" else "other shop"
    if "amenity" in tags:
        return "other gastro"
    return None


def same_name(a, b):
    """Same business by name (normalised, first 6 letters, as in location_test.py)."""
    a, b = lt.norm(a), lt.norm(b)
    return bool(a) and bool(b) and a[:6] == b[:6]


def respelled(a, b):
    """Probably the same business written differently: similar text or a shared word."""
    def words(s):
        return {w for w in re.split(r"[^a-z0-9äöüß]+", s.lower()) if len(w) > 2}
    return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio() >= 0.6 or bool(words(a) & words(b))


def find_cases(b20, now, pl20):
    """New businesses with their previous use. 'same_entry' marks same-type takeovers of a map entry."""
    old_tree, now_tree = cKDTree(pl20[["x", "y"]].values), cKDTree(now[["x", "y"]].values)
    old_type = dict(zip(b20.key, b20.cat))
    old_cat, old_name = dict(zip(pl20.key, pl20.cat)), dict(zip(pl20.key, pl20.name))
    now_name = dict(zip(now.key, now.name))

    def still_there(i):
        key, name = pl20.key[i], pl20.name[i]
        if key in now_name and (not lt.norm(name) or not lt.norm(now_name[key]) or same_name(name, now_name[key])):
            return True
        return any(same_name(name, now.name[j]) for j in now_tree.query_ball_point((pl20.x[i], pl20.y[i]), 40))
    gone = np.array([not still_there(i) for i in range(len(pl20))])

    rows, skipped = [], {"name already within 40 m in 2020": 0, "same or respelled name at the same map entry": 0}
    for r in now.itertuples():
        if any(same_name(r.name, pl20.name[i]) for i in old_tree.query_ball_point((r.x, r.y), 40)):
            skipped["name already within 40 m in 2020"] += r.key not in old_type
            continue
        if r.key in old_type:
            if not lt.norm(r.name) or not lt.norm(old_name[r.key]):
                continue                                        # no name to tell old from new
            if respelled(old_name[r.key], r.name):
                skipped["same or respelled name at the same map entry"] += 1
                continue
        if r.key in old_cat:
            prev = old_cat[r.key]
        else:
            idx = [i for i in old_tree.query_ball_point((r.x, r.y), 10) if gone[i]]
            prev = pl20.cat[min(idx, key=lambda i: (pl20.x[i] - r.x) ** 2 + (pl20.y[i] - r.y) ** 2)] if idx else "none"
        rows.append((r.key, r.cat, r.x, r.y, prev, old_type.get(r.key) == r.cat))
    return pd.DataFrame(rows, columns=["key", "cat", "x", "y", "prev", "same_entry"]), skipped


def on_grid(cases, gtree):
    dist, sq = gtree.query(cases[["x", "y"]].values)
    cases = cases.assign(sq=sq)[dist <= 150]
    types = [t for t in L.TYPES if (cases.cat == t).sum() >= L.MIN_CASES]
    return cases[cases.cat.isin(types)].reset_index(drop=True), types


# ---------- features and models ----------

def features(cases, F, b):
    prev = pd.get_dummies(cases.prev).astype(float).values
    bi = BT.building_of(cases[["x", "y"]].values, b)
    found, j = bi >= 0, np.maximum(bi, 0)
    area = np.where(found, b.area.values[j], np.nan)
    levels = np.where(found, b.levels.values[j], np.nan)
    kind = np.where(found, b.kind.values[j], "none")
    building = np.column_stack(
        [np.log(np.nan_to_num(area, nan=np.nanmedian(area))), np.nan_to_num(levels, nan=np.nanmedian(levels)),
         ~np.isnan(levels)] + [kind == k for k in list(BT.KIND) + ["other", "none"]]).astype(float)
    return F.values[cases.sq.values], prev, building


def logistic(C):
    return make_pipeline(StandardScaler(), LogisticRegression(C=C, max_iter=3000))


def forest():
    return RandomForestClassifier(500, min_samples_leaf=8, max_features=0.3, n_jobs=-1, random_state=0)


def predict(model, X, y, tr, te, types):
    model.fit(X[tr], y[tr])
    pr, cl = model.predict_proba(X[te]), list(model.classes_)
    return np.column_stack([pr[:, cl.index(t)] if t in cl else np.zeros(len(pr)) for t in types])


def all_scores(cases, types, X_all, X_noprev, grid_blocks, seed):
    """Out-of-fold scores (cases x types) of every model for one split into folds."""
    y, prev = cases.cat.to_numpy(object), cases.prev.to_numpy(object)
    fold = (np.random.default_rng(seed).permutation(grid_blocks.max() + 1)[grid_blocks] % FOLDS)[cases.sq.values]
    S = {m: np.zeros((len(cases), len(types))) for m in MODELS}
    is_prev = prev[:, None] == np.array(types, dtype=object)[None, :]
    for k in range(FOLDS):
        tr, te = fold != k, fold == k
        freq = pd.Series(y[tr]).value_counts(normalize=True).reindex(types).fillna(0).values
        S["guess"][te] = freq
        S["same type, then common"][te] = freq + is_prev[te]    # shares are below 1, so the previous type comes first
        S["current model"][te] = predict(logistic(0.3), X_all, y, tr, te, types)
        for name, X in (("better model", X_all), ("better, no previous use", X_noprev)):
            lr = predict(logistic(0.003), X, y, tr, te, types)
            S[name][te] = (lr + predict(forest(), X, y, tr, te, types)) / 2
            if name == "better model":
                S["logistic C=0.003 alone"][te] = lr
    return S


# ---------- report ----------

def rng95(values):
    return np.percentile(values, [2.5, 97.5])


def report(title, cases, types, F, b, grid_blocks):
    known = (cases.prev != "none").values
    print(f"\n==================== {title} ====================")
    print(f"cases: {len(cases)}, {len(types)} types; known previous use: {known.mean():.0%}, "
          f"of these same type as before: {(cases.prev == cases.cat)[known].mean():.0%}")
    loc, prev, building = features(cases, F, b)
    X_all, X_noprev = np.column_stack([loc, prev, building]), np.column_stack([loc, building])
    y = cases.cat.to_numpy(object)
    top1, top3 = {m: [] for m in MODELS}, {m: [] for m in MODELS}
    auc = {m: [] for m in MODELS}
    for seed in range(1, SPLITS + 1):
        S = all_scores(cases, types, X_all, X_noprev, grid_blocks, seed)
        for m in MODELS:
            rank = L.evaluate(y, S[m], types)
            top1[m].append(rank <= 1)
            top3[m].append(rank <= 3)
            auc[m].append([ma.auc_fast(ma.auc_prep(S[m][:, j]), (y == t).astype(float)) for j, t in enumerate(types)])
    t1 = {m: np.mean(top1[m], 0) for m in MODELS}              # per case, averaged over the splits
    t3 = {m: np.mean(top3[m], 0) for m in MODELS}

    block = np.unique(grid_blocks[cases.sq.values], return_inverse=True)[1]
    r, nb = np.random.default_rng(1), block.max() + 1
    boot = [np.bincount(r.integers(0, nb, nb), minlength=nb)[block] for _ in range(N_BOOT)]

    print(f"\nRANKING {len(types)} TYPES (random top 3 = {3 / len(types):.0%}), mean of {SPLITS} fold splits, 95% range in brackets")
    print(f"  {'model':<25}{'top 1':>7}{'top 3':>8}  {'':<16}{'splits':<14}{'top 3 vs guess':<24}top 3 vs same type, then common")
    for m in MODELS:
        lo, hi = rng95([np.average(t3[m], weights=w) for w in boot])
        line = f"  {m:<25}{t1[m].mean():>7.1%}{t3[m].mean():>8.1%}  [{lo:.1%},{hi:.1%}]"
        per = [x.mean() for x in top3[m]]
        line = f"{line:<59}{min(per):.1%}-{max(per):.1%}   "
        for ref in MODELS[:2]:
            if m in MODELS[:MODELS.index(ref) + 1]:
                line += f"{'-':<24}"
                continue
            diff = t3[m] - t3[ref]
            lo, hi = rng95([np.average(diff, weights=w) for w in boot])
            line += f"{f'{diff.mean():+.1%} [{lo:+.1%},{hi:+.1%}]':<24}"
        print(line.rstrip())
    print()
    for label, m, ref in (("better model vs current model", "better model", "current model"),
                          ("stronger regularisation alone", "logistic C=0.003 alone", "current model"),
                          ("added by the random forest", "better model", "logistic C=0.003 alone")):
        parts = []
        for name, t in (("top 1", t1), ("top 3", t3)):
            diff = t[m] - t[ref]
            lo, hi = rng95([np.average(diff, weights=w) for w in boot])
            parts.append(f"{name} {diff.mean():+.1%} [{lo:+.1%},{hi:+.1%}]")
        print(f"  {label:<31}" + "   ".join(parts))

    print("\n  top 3 by previous use" + "".join(f"{m:>26}" for m in MODELS))
    for label, mask in (("known", known), ("unknown", ~known)):
        print(f"  {label:<8} n={int(mask.sum()):<10}" + "".join(f"{t3[m][mask].mean():>26.1%}" for m in MODELS))

    print("\nPER TYPE, AUC (0.5 = guessing), mean of the splits")
    print(f"  {'type':<14}{'cases':>6}{'current':>10}{'logistic':>10}{'better':>9}{'95% range':>18}")
    S_auc = {m: np.mean(auc[m], 0) for m in MODELS}
    # range for the better model: bootstrap of the last split, shifted to the mean of the splits
    for j, t in enumerate(types):
        yy = (y == t).astype(float)
        inv = ma.auc_prep(S["better model"][:, j])
        values = np.array([ma.auc_fast(inv, yy, w) for w in boot])
        lo, hi = rng95(values[np.isfinite(values)]) - auc["better model"][-1][j] + S_auc["better model"][j]
        print(f"  {t:<14}{int(yy.sum()):>6}{S_auc['current model'][j]:>10.3f}{S_auc['logistic C=0.003 alone'][j]:>10.3f}{S_auc['better model'][j]:>9.3f}{f'[{lo:.2f},{hi:.2f}]':>18}")
    print(f"  {'mean of types':<20}{S_auc['current model'].mean():>10.3f}{S_auc['logistic C=0.003 alone'].mean():>10.3f}{S_auc['better model'].mean():>9.3f}")
    return t3, boot                                            # used by final_landlord_test_v2_city.py


def main():
    d = L.load_city("munich", pd.read_parquet(lt.POP))
    b20 = lt.load_points("munich_biz_2020.json", L.biz_type)
    now = lt.load_points("munich_biz_today.json", L.biz_type)
    pl20 = pd.concat([lt.load_points("munich_places_2020.json", prev_cat), lt.load_points("munich_biz_2020.json", prev_cat)])
    pl20 = pl20.drop_duplicates("key").reset_index(drop=True)
    b = BT.load_buildings("munich_buildings.json")
    gtree, grid_blocks = cKDTree(d["grid"]), ma.blocks_of(d["grid"])

    cases, skipped = find_cases(b20, now, pl20)
    print(f"businesses today: {len(now)}; new since 2020: {len(cases)}, "
          f"of these same-type takeovers of a map entry: {int(cases.same_entry.sum())}")
    print("not counted as new: " + ", ".join(f"{k} {v}" for k, v in skipped.items()))
    for title, sub in (("(a) WITHOUT SAME-TYPE TAKEOVERS (main result)", cases[~cases.same_entry]),
                       ("(b) WITH ALL TAKEOVERS", cases)):
        sub, types = on_grid(sub, gtree)
        report(title, sub, types, d["F"], b, grid_blocks)


if __name__ == "__main__":
    main()
