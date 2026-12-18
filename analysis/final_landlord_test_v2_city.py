"""final_landlord_test_v2.py for any city, as an independent check of the Munich model.

Case rules, features, models and settings are the ones in v2. They were fixed on
Munich before any result for another city was seen, and must not be tuned here.

Test 1 (as in v2): trained and tested within the city, spatial cross-validation.
Test 2 (transfer): trained on all cases of another city, tested on this one.
  Only types with enough cases in both cities are ranked. For comparison, the
  last rows show the better model trained within the test city on the same cases,
  once with all of them and once with as many training cases as the other city has.
  Location factors are ranks within each city, as in the product.

Fairer guess. The guess of v2 takes the shares of the training folds; when two types
are about equally common (Munich: cafes and beauty salons), it tends to pick the one
that is rarer in the test fold, so the guess is a little too weak. In the transfer,
the guess takes the shares of the other city, which also makes it too weak. So both
tests also compare with a guess from the shares of all cases of the test city, with
tied types sharing places. This guess knows the test city's totals, so it is if
anything a little generous.

Run in Lagecheck_data, with the tests folder on the import path:
    python tests/final_landlord_test_v2_city.py berlin                 test 1
    python tests/final_landlord_test_v2_city.py berlin --train munich  tests 1 and 2
Needs {city}_biz_2020/biz_today/context_2020/places_2020/buildings.json and
population_0.parquet.
"""
import argparse

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree

import building_test as BT
import final_landlord_test_v2 as v2
import landlord_test as L
import location_test as lt
import model_analysis as ma

PREV = list(L.TYPES) + ["vacant shop", "other shop", "other gastro", "none"]
SETS = [("(a) WITHOUT SAME-TYPE TAKEOVERS (main result)", False), ("(b) WITH ALL TAKEOVERS", True)]
LOCAL = "better, trained locally"
SMALL = "better, locally, same size"
OWN = "guess, own shares"
OWN_SAME = "same type, then own common"


def load(city, pop):
    d = L.load_city(city, pop)
    b20 = lt.load_points(f"{city}_biz_2020.json", L.biz_type)
    now = lt.load_points(f"{city}_biz_today.json", L.biz_type)
    pl20 = pd.concat([lt.load_points(f"{city}_places_2020.json", v2.prev_cat),
                      lt.load_points(f"{city}_biz_2020.json", v2.prev_cat)])
    pl20 = pl20.drop_duplicates("key").reset_index(drop=True)
    cases, skipped = v2.find_cases(b20, now, pl20)
    print(f"\n{city}: businesses today: {len(now)}; new since 2020: {len(cases)}, "
          f"of these same-type takeovers of a map entry: {int(cases.same_entry.sum())}")
    print("not counted as new: " + ", ".join(f"{k} {v}" for k, v in skipped.items()))
    return dict(F=d["F"], cases=cases, buildings=BT.load_buildings(f"{city}_buildings.json"),
                gtree=cKDTree(d["grid"]), blocks=ma.blocks_of(d["grid"]))


def pick(city, takeovers):
    c = city["cases"]
    return v2.on_grid(c if takeovers else c[~c.same_entry], city["gtree"])


def matrices(cases, city):
    """Features with the same columns in every city: all of them, and without previous use."""
    loc, _, building = v2.features(cases, city["F"], city["buildings"])
    prev = (cases.prev.to_numpy(object)[:, None] == np.array(PREV, dtype=object)[None, :]).astype(float)
    return np.column_stack([loc, prev, building]), np.column_stack([loc, building])


def hits(y, scores, types, n):
    """Is the real type in the top n? Types with equal scores share the remaining places
    (Munich has exactly as many new cafes as beauty salons, which matters for the guess)."""
    real = scores[np.arange(len(y)), [types.index(t) for t in y]][:, None]
    return np.clip((n - (scores > real).sum(1)) / (scores == real).sum(1), 0, 1)


def own_guess(cases, types):
    """Scores of the guesses from the shares of all cases of this city (the fairer guess)."""
    freq = cases.cat.value_counts(normalize=True).reindex(types).fillna(0).values
    guess = np.tile(freq, (len(cases), 1))
    is_prev = cases.prev.to_numpy(object)[:, None] == np.array(types, dtype=object)[None, :]
    return {OWN: guess, OWN_SAME: guess + is_prev}             # shares are below 1: the previous type comes first


def diff(t3, boot, m, ref):
    d = t3[m] - t3[ref]
    lo, hi = v2.rng95([np.average(d, weights=w) for w in boot])
    return f"{d.mean():+.1%} [{lo:+.1%},{hi:+.1%}]"


def table(t3, boot, t1=None):
    """Top 3 of every row, compared with the fairer guesses."""
    print(f"  {'model':<34}{'top 1':>7}{'top 3':>8}  {'':<16}{'top 3 vs own guess':<24}top 3 vs same type, then own common")
    for m in t3:
        lo, hi = v2.rng95([np.average(t3[m], weights=w) for w in boot])
        top1 = f"{t1[m].mean():>7.1%}" if t1 else f"{'':>7}"
        print(f"  {m:<34}{top1}{t3[m].mean():>8.1%}  {f'[{lo:.1%},{hi:.1%}]':<16}"
              f"{'-' if m == OWN else diff(t3, boot, m, OWN):<24}"
              f"{'-' if m in (OWN, OWN_SAME) else diff(t3, boot, m, OWN_SAME)}")


def fair(cases, types, t3, boot):
    """Test 1 compared with the fairer guess (from the shares of the whole city)."""
    y = cases.cat.to_numpy(object)
    rows = {m: hits(y, s, types, 3) for m, s in own_guess(cases, types).items()}
    rows.update({m: t3[m] for m in v2.MODELS[2:]})
    print("\n  COMPARED WITH THE FAIRER GUESS (shares of the whole city, tied types share places)")
    table(rows, boot)


def better_small(cases, types, X, grid_blocks, n, seed):
    """Better model within the city, as in v2.all_scores, but each fold trains on n random cases."""
    y = cases.cat.to_numpy(object)
    fold = (np.random.default_rng(seed).permutation(grid_blocks.max() + 1)[grid_blocks] % v2.FOLDS)[cases.sq.values]
    scores = np.zeros((len(cases), len(types)))
    for k in range(v2.FOLDS):
        tr, te = np.where(fold != k)[0], np.where(fold == k)[0]
        tr = np.random.default_rng(100 * seed + k).choice(tr, min(n, len(tr)), replace=False)
        scores[te] = (v2.predict(v2.logistic(0.003), X, y, tr, te, types)
                      + v2.predict(v2.forest(), X, y, tr, te, types)) / 2
    return scores


def transfer(title, train, test, names, takeovers):
    (tr, t_tr), (te, t_te) = pick(train, takeovers), pick(test, takeovers)
    types = [t for t in t_tr if t in t_te]
    n_all = len(te)
    tr, te = (c[c.cat.isin(types)].reset_index(drop=True) for c in (tr, te))
    print(f"\n==================== TRAINED ON {names[0].upper()}, TESTED ON {names[1].upper()}: {title} ====================")
    print(f"training cases: {len(tr)}; test cases: {len(te)} of {n_all}; types with enough cases in both: {len(types)}")
    X_tr, X_te = matrices(tr, train), matrices(te, test)
    y_tr, y = tr.cat.to_numpy(object), te.cat.to_numpy(object)
    X = [np.vstack(p) for p in zip(X_tr, X_te)]
    i_tr, i_te = np.arange(len(tr)), len(tr) + np.arange(len(te))
    y_all = np.concatenate([y_tr, y])

    def fit(model, k):
        return v2.predict(model, X[k], y_all, i_tr, i_te, types)         # y of the test cases is never used
    freq = pd.Series(y_tr).value_counts(normalize=True).reindex(types).fillna(0).values
    guess = np.tile(freq, (len(te), 1))
    lr = fit(v2.logistic(0.003), 0)
    S = {"guess, " + names[0] + " shares": guess,
         "same type, then " + names[0] + " common": guess + (te.prev.to_numpy(object)[:, None] == np.array(types, dtype=object)[None, :]),
         **own_guess(te, types),
         "current model": fit(v2.logistic(0.3), 0),
         "logistic C=0.003 alone": lr,
         "better model": (lr + fit(v2.forest(), 0)) / 2,
         "better, no previous use": (fit(v2.logistic(0.003), 1) + fit(v2.forest(), 1)) / 2}
    t1, t3, auc = {}, {}, {}

    def add(name, scores):
        t1[name], t3[name] = (np.mean([hits(y, s, types, n) for s in scores], 0) for n in (1, 3))
        auc[name] = np.mean([[ma.auc_fast(ma.auc_prep(s[:, j]), (y == t).astype(float)) for j, t in enumerate(types)]
                             for s in scores], 0)
    for name, s in S.items():
        add(name, [s])
    add(LOCAL, [v2.all_scores(te, types, X_te[0], X_te[1], test["blocks"], seed)["better model"]
                for seed in range(1, v2.SPLITS + 1)])
    add(SMALL, [better_small(te, types, X_te[0], test["blocks"], len(tr), seed) for seed in range(1, v2.SPLITS + 1)])

    block = np.unique(test["blocks"][te.sq.values], return_inverse=True)[1]
    r, nb = np.random.default_rng(1), block.max() + 1
    boot = [np.bincount(r.integers(0, nb, nb), minlength=nb)[block] for _ in range(v2.N_BOOT)]

    print(f"\nRANKING {len(types)} TYPES (random top 3 = {3 / len(types):.0%}), 95% range over {names[1]} blocks in brackets")
    print(f"  own = shares of all {names[1]} cases, tied types share places; "
          f"'same size' trains each fold on {len(tr)} {names[1]} cases")
    table(t3, boot, t1)
    print()
    for label, m, ref in (("better model vs current model", "better model", "current model"),
                          ("added by the random forest", "better model", "logistic C=0.003 alone"),
                          ("trained elsewhere vs locally", "better model", LOCAL),
                          ("  with the same number of cases", "better model", SMALL),
                          ("locally: all vs same number", LOCAL, SMALL)):
        print(f"  {label:<33}top 3 {diff(t3, boot, m, ref)}")
    print("\nPER TYPE, AUC (0.5 = guessing)")
    print(f"  {'type':<14}{'cases':>6}{'current':>10}{'better':>9}{'locally':>10}")
    for j, t in enumerate(types):
        print(f"  {t:<14}{int((y == t).sum()):>6}{auc['current model'][j]:>10.3f}{auc['better model'][j]:>9.3f}{auc[LOCAL][j]:>10.3f}")
    print(f"  {'mean of types':<20}{auc['current model'].mean():>10.3f}{auc['better model'].mean():>9.3f}{auc[LOCAL].mean():>10.3f}")


def main():
    p = argparse.ArgumentParser()
    p.add_argument("city")
    p.add_argument("--train", help="also train on this city and test on the first one")
    a = p.parse_args()
    if a.train == a.city:
        p.error("--train must be a different city")
    pop = pd.read_parquet(lt.POP)
    test = load(a.city, pop)
    for title, takeovers in SETS:
        cases, types = pick(test, takeovers)
        t3, boot = v2.report(title, cases, types, test["F"], test["buildings"], test["blocks"])
        fair(cases, types, t3, boot)
    if a.train:
        train = load(a.train, pop)
        for title, takeovers in SETS:
            transfer(title, train, test, (a.train, a.city), takeovers)


if __name__ == "__main__":
    main()
