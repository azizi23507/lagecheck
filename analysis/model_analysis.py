"""Lagecheck: full model analysis for Munich (2020 map -> today).

Fixes the weak points of the earlier quick tests:
  1. Spatial cross-validation (1 km blocks), not random squares, so nearby
     squares can't leak into the test fold.
  2. Confidence intervals by block bootstrap, so small differences aren't
     read as real.
  3. R without the same type (R = other shops and gastronomy), so R and D
     don't count the same businesses twice.
  4. Four tests, not one:
       openings all     squares that got a new business of the type
       openings shops   the same, only squares with a shop within 100 m
                        (realistic shop locations, the fair number to quote)
       type fit         among squares that got a new business of any of the
                        4 types, did they get THIS type? (does the score know
                        which type fits where, or only where it's busy?)
       open vs close    new businesses vs closed businesses of the type, each
                        at its own location (does the score separate where a
                        type does well from where it fails, or only show where
                        the type is active?)
     plus survival of single businesses.
  5. Competition tested with its own effect (other factors held fixed).
  6. Weight stability by bootstrap.
  7. Score bands: how many new businesses per 100 squares in each band.

Decision rules (set before looking at the results):
  R weight       one R weight for all types: the smallest whose AUC (openings
                 shops) is within one standard error of the best, for every type.
  P, M, T split  learned from the type fit test (what makes a square fit this
                 type rather than another), median of the bootstrap, moved
                 half-way to an equal split so no factor drops to 0 on thin evidence.
  Competition    sign from its own effect in openings shops. If the 95% range
                 includes 0 (no measurable effect), it stays a small penalty
                 of 0.10, because founders expect it, and we check the cost.

Run next to location_test.py and weights_and_extras.py (same data files):
    python model_analysis.py
Writes model_results.json (all numbers, also for the charts).
"""
import json

import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.linear_model import LogisticRegression

import location_test as lt
import weights_and_extras as wx

TYPES = list(lt.TYPES)
BLOCK = 1000          # m, size of the spatial blocks
N_BOOT = 200
COMP = 0.10
FACT = ["P", "M", "T", "R", "D"]
rng = np.random.default_rng(1)


# ---------- helpers ----------

def pct(v):
    return lt.pct(v) / 100


def auc_prep(s):
    """Sort a score once; AUC for any weights is then just two bincounts."""
    _, inv = np.unique(np.asarray(s, float), return_inverse=True)
    return inv


def auc_fast(inv, y, w=None):
    w = np.ones(len(y)) if w is None else w
    pos = np.bincount(inv, w * y)
    neg = np.bincount(inv, w * (1 - y))
    below = np.cumsum(neg) - neg
    den = pos.sum() * neg.sum()
    return float((pos * (below + 0.5 * neg)).sum() / den) if den > 0 else float("nan")


def blocks_of(xy):
    bx = np.floor(xy[:, 0] / BLOCK).astype(int)
    by = np.floor(xy[:, 1] / BLOCK).astype(int)
    _, b = np.unique(bx * 100000 + by, return_inverse=True)
    return b


def boot_weights(blocks, n=N_BOOT):
    """One row of unit weights per bootstrap sample (blocks drawn with replacement)."""
    nb = blocks.max() + 1
    out = np.empty((n, len(blocks)))
    for i in range(n):
        cnt = np.bincount(rng.integers(0, nb, nb), minlength=nb)
        out[i] = cnt[blocks]
    return out


def folds_of(blocks, k=5):
    order = np.random.default_rng(1).permutation(blocks.max() + 1)
    return order[blocks] % k


def fit_nonneg_w(X, y, w, l2=1e-4):
    """Non-negative logistic regression with unit weights (for the bootstrap)."""
    from scipy.optimize import minimize
    k = X.shape[1]
    sw = w / w.sum()
    def loss(p):
        z = p[0] + X @ p[1:]
        return (sw * (np.logaddexp(0, z) - y * z)).sum() + l2 * p[1:] @ p[1:]
    def grad(p):
        s = (1 / (1 + np.exp(-(p[0] + X @ p[1:]))) - y) * sw
        return np.concatenate([[s.sum()], X.T @ s + 2 * l2 * p[1:]])
    r = minimize(loss, np.zeros(k + 1), jac=grad, method="L-BFGS-B", bounds=[(None, None)] + [(0, None)] * k)
    return r.x[1:]


def norm_w(w):
    return w / w.sum() if w.sum() > 0 else np.full(len(w), 1 / len(w))


def summary(a):
    a = np.asarray(a, float)
    a = a[np.isfinite(a)]
    return {"mid": float(np.median(a)), "lo": float(np.percentile(a, 2.5)), "hi": float(np.percentile(a, 97.5))}


# ---------- factors and outcomes ----------

def grid_factors(C, grid, same):
    raw = C.factors(grid, same, False)
    same200 = C.count(same, grid, 200)
    raw["R"] = np.maximum(raw["R"] - same200, 0)          # other shops only
    return raw


def biz_factors(C, pts, same):
    raw = C.factors(pts, same, True)
    same200 = C.count(same, pts, 200) - 1
    raw["R"] = np.maximum(raw["R"] - same200, 0)
    return raw


def to_grid(grid_tree, pts, n):
    hit = np.zeros(n, bool)
    if len(pts):
        _, idx = grid_tree.query(pts)
        hit[np.unique(idx)] = True
    return hit


def score(F, w, comp_sign=-1, comp=COMP):
    """F: percentiles 0..1. w: dict with P, M, T, R. Competition added with its sign."""
    s = sum(w[k] * F[k] for k in ["P", "M", "T", "R"])
    if comp_sign < 0:
        s = s + comp * (1 - F["D"])
    elif comp_sign > 0:
        s = s + comp * F["D"]
    else:
        s = s / (1 - comp)
    return np.asarray(s, float)


def ref_pct(v, ref):
    """Percentile of v against a reference set (ties count half)."""
    ref = np.sort(np.asarray(ref, float))
    v = np.asarray(v, float)
    return (np.searchsorted(ref, v, "left") + np.searchsorted(ref, v, "right")) / 2 / len(ref)


def fair_factors(C, pts, same):
    """Factors for the openings-vs-closures test: the business itself and anything
    within 40 m are left out, so a closed business doesn't count as its own competitor."""
    f = C.factors(pts, same, False)
    f["D"] = C.count(same, pts, 300) - C.count(same, pts, 40)
    f["R"] = np.maximum(C.count(C.shop, pts, 200) - C.count(C.shop, pts, 40)
                        - (C.count(same, pts, 200) - C.count(same, pts, 40)), 0)
    return f


def current_from_F(F, t):
    """The current backend score on percentiles 0..1 (same as lt.old_score, other reference set)."""
    w = lt.W_OLD[t]
    return np.asarray(w["P"] * F["P"] + w["M"] * F["M"] + w["T"] * F["T"] + w["C"] * (1 - F["D"]) + w["L"] * 0.5, float)


# ---------- main ----------

def main():
    biz20, biznow, C, grid = wx.setup()
    gtree = cKDTree(grid)
    shop_near = C.count(C.shop, grid, 100) > 0
    gblocks = blocks_of(grid)
    gboot = boot_weights(gblocks)
    folds = folds_of(gblocks)
    print(f"grid squares {len(grid)}, with a shop within 100 m {int(shop_near.sum())}, "
          f"blocks {gblocks.max() + 1}")

    data = {}
    for t in TYPES:
        old = biz20[biz20.cat == t].reset_index(drop=True)
        new = biznow[biznow.cat == t].reset_index(drop=True)
        same = cKDTree(old[["x", "y"]].values)
        raw = grid_factors(C, grid, same)
        F = pd.DataFrame({k: pct(raw[k]) for k in FACT})
        opened = lt.new_openings(old, new)
        surv = lt.survival(old, new)
        hit = to_grid(gtree, opened[["x", "y"]].values, len(grid))
        closed = to_grid(gtree, old[~surv][["x", "y"]].values, len(grid))
        inner = ((old.x > grid[:, 0].min() - 100) & (old.x < grid[:, 0].max() + 100)
                 & (old.y > grid[:, 1].min() - 100) & (old.y < grid[:, 1].max() + 100)).values
        braw = biz_factors(C, old[["x", "y"]].values, same)[inner].reset_index(drop=True)
        # openings vs closures at the businesses' own locations
        def inside(dd):
            return ((dd.x > grid[:, 0].min() - 100) & (dd.x < grid[:, 0].max() + 100)
                    & (dd.y > grid[:, 1].min() - 100) & (dd.y < grid[:, 1].max() + 100)).values
        ev = pd.concat([opened[inside(opened)], old[(~surv) & inside(old)]])
        gref = fair_factors(C, grid, same)
        efr = fair_factors(C, ev[["x", "y"]].values, same)
        eF = pd.DataFrame({k: ref_pct(efr[k].values, gref[k].values) for k in FACT})
        ey = np.r_[np.ones(int(inside(opened).sum())), np.zeros(int(((~surv) & inside(old)).sum()))]
        data[t] = dict(old=old, raw=raw, F=F, hit=hit, closed=closed, braw=braw,
                       eF=eF, ey=ey, exy=ev[["x", "y"]].values,
                       bF=pd.DataFrame({k: pct(braw[k]) for k in FACT}), ysurv=surv[inner].astype(float),
                       bxy=old[["x", "y"]].values[inner], n_open=len(opened))
    any_hit = np.any([data[t]["hit"] for t in TYPES], axis=0)
    print(f"squares with a new business of any of the 4 types: {int(any_hit.sum())}")

    results = {"grid": int(len(grid)), "shop_squares": int(shop_near.sum()), "types": {}}
    stage = {}
    rgrid = np.round(np.arange(0.20, 0.81, 0.05), 2)

    for t in TYPES:
        d = data[t]
        F, hit = d["F"], d["hit"].astype(float)
        print(f"\n==================== {t} ====================")
        print(f"new since 2020: {d['n_open']} -> {int(hit.sum())} squares; closed: {int(d['closed'].sum())} squares; "
              f"events for open vs close: {int(d['ey'].sum())} openings, {int((1 - d['ey']).sum())} closures; "
              f"type fit set: {int(any_hit.sum())} squares, {int(hit[any_hit].sum())} with this type")
        res = {"n_open_squares": int(hit.sum())}

        # --- 1. competition: own effect with the others held fixed (free signs) ---
        def comp_effect(mask, y):
            X = F[FACT].values[mask]
            X = (X - X.mean(0)) / X.std(0)
            yy = y[mask]
            coefs = []
            for bw in gboot[:, mask]:
                if bw.sum() == 0 or yy[bw > 0].min() == yy[bw > 0].max():
                    continue
                m = LogisticRegression(C=10, max_iter=500).fit(X, yy, sample_weight=bw)
                coefs.append(m.coef_[0])
            coefs = np.array(coefs)
            return {k: summary(coefs[:, i]) for i, k in enumerate(FACT)}
        eff = {"openings all": comp_effect(np.ones(len(grid), bool), hit),
               "openings shops": comp_effect(shop_near, hit),
               "type fit": comp_effect(any_hit, hit)}
        res["effects"] = eff
        print("own effect of each factor (standardised, others fixed; 95% range):")
        for name, e in eff.items():
            print(f"  {name:<15}" + "  ".join(f"{k} {v['mid']:+.2f} [{v['lo']:+.2f},{v['hi']:+.2f}]" for k, v in e.items()))
        dD = eff["openings shops"]["D"]
        comp_sign = -1 if dD["hi"] < 0 else (1 if dD["lo"] > 0 else -1)
        comp_rule = ("lower score (measured)" if dD["hi"] < 0 else
                     "higher score (measured)" if dD["lo"] > 0 else "no measurable effect -> small penalty")
        print(f"  competition rule: {comp_rule}")

        # --- 2. P, M, T split from the type fit test ---
        Xtf = F[["P", "M", "T"]].values[any_hit]
        ytf = hit[any_hit]
        splits = []
        for bw in gboot[:, any_hit]:
            if bw.sum() == 0 or ytf[bw > 0].min() == ytf[bw > 0].max():
                continue
            splits.append(norm_w(fit_nonneg_w(Xtf, ytf, bw)))
        splits = np.array(splits)
        split = {k: summary(splits[:, i]) for i, k in enumerate(["P", "M", "T"])}
        learned_split = norm_w(np.array([split[k]["mid"] for k in ["P", "M", "T"]]))
        mid = 0.5 * learned_split + 0.5 * np.full(3, 1 / 3)   # half-way to equal: no factor drops to 0 on thin evidence
        print("P/M/T split from type fit (median, 95% range): " +
              ", ".join(f"{k} {split[k]['mid']:.2f} [{split[k]['lo']:.2f},{split[k]['hi']:.2f}]" for k in ["P", "M", "T"]) +
              " -> used (half-way to equal): " + ", ".join(f"{k} {v:.2f}" for k, v in zip(["P", "M", "T"], mid)))
        res["pmt_split"] = split

        # --- 3. R weight: CV AUC on openings shops for R weight 0.2 ... 0.8 ---
        curve = []
        for rw in rgrid:
            rest = 1 - COMP - rw
            w = {"P": rest * mid[0], "M": rest * mid[1], "T": rest * mid[2], "R": rw}
            s = score(F, w, comp_sign)
            inv = auc_prep(s[shop_near])
            ys = hit[shop_near]
            boots = [auc_fast(inv, ys, bw) for bw in gboot[:, shop_near]]
            curve.append((rw, auc_fast(inv, ys), float(np.std(boots))))
        best = max(curve, key=lambda c: c[1])
        r_weight = min(c[0] for c in curve if c[1] >= best[1] - best[2])
        print("R weight -> AUC openings shops: " + "  ".join(f"{c[0]:.2f}:{c[1]:.3f}" for c in curve))
        print(f"  best {best[0]:.2f} ({best[1]:.3f} +- {best[2]:.3f}) -> smallest R weight within one SE: {r_weight:.2f}")
        res["r_curve"] = [{"r": float(c[0]), "auc": c[1], "se": c[2]} for c in curve]
        res["r_own"] = float(r_weight)
        stage[t] = dict(res=res, mid=mid, comp_sign=comp_sign, curve=curve)

    # one R weight for all types: the smallest within one SE of the best for every type
    def ok(t, r):
        cv = stage[t]["curve"]
        best = max(cv, key=lambda c: c[1])
        return next(c for c in cv if c[0] == r)[1] >= best[1] - best[2]
    r_common = float(min(r for r in rgrid if all(ok(t, r) for t in TYPES)))
    results["r_common"] = r_common
    print(f"\nCOMMON R weight for all types (within one SE of the best for every type): {r_common:.2f}")

    for t in TYPES:
        d = data[t]
        F, hit = d["F"], d["hit"].astype(float)
        res, mid, comp_sign = stage[t]["res"], stage[t]["mid"], stage[t]["comp_sign"]
        r_weight = r_common
        print(f"\n==================== {t}: final model and comparison ====================")
        rest = 1 - COMP - r_weight
        final = {"P": rest * mid[0], "M": rest * mid[1], "T": rest * mid[2], "R": r_weight}
        final = {k: round(v, 2) for k, v in final.items()}
        final["R"] = round(1 - COMP - final["P"] - final["M"] - final["T"], 2)
        res["final_weights"] = {**final, "competition": COMP, "competition_sign": comp_sign}
        print("FINAL weights: " + ", ".join(f"{k} {v:.2f}" for k, v in final.items()) +
              f", competition {COMP:.2f} ({'more competitors = lower' if comp_sign < 0 else 'more = higher'})")

        # --- 4. compare models with spatial CV and bootstrap ranges ---
        learned_oof = np.zeros(len(grid))
        for k in range(5):
            tr = folds != k
            w = fit_nonneg_w(F[FACT].values[tr], hit[tr], np.ones(tr.sum()))
            learned_oof[~tr] = F[FACT].values[~tr] @ w
        w_all = norm_w(fit_nonneg_w(F[FACT].values, hit, np.ones(len(grid))))
        res["learned_free_weights"] = dict(zip(FACT, np.round(w_all, 2).tolist()))

        models_g = {
            "current": lt.old_score(d["raw"], t),
            "R alone": F["R"].values,
            "equal": (F["P"] + F["M"] + F["T"] + F["R"] + (1 - F["D"])).values / 5,
            "final": score(F, final, comp_sign),
            "final, comp +": score(F, final, +1),
            "final, no comp": score(F, final, 0),
            "learned (CV)": learned_oof,
        }
        bF = d["bF"]
        models_b = {
            "current": lt.old_score(d["braw"], t),
            "R alone": bF["R"].values,
            "equal": (bF["P"] + bF["M"] + bF["T"] + bF["R"] + (1 - bF["D"])).values / 5,
            "final": score(bF, final, comp_sign),
            "final, comp +": score(bF, final, +1),
            "final, no comp": score(bF, final, 0),
            "learned (CV)": bF[FACT].values @ w_all,
        }
        tests = {
            "openings all": (np.ones(len(grid), bool), hit),
            "openings shops": (shop_near, hit),
            "type fit": (any_hit, hit),
        }
        eF = d["eF"]
        models_e = {
            "current": current_from_F(eF, t),
            "R alone": eF["R"].values,
            "equal": (eF["P"] + eF["M"] + eF["T"] + eF["R"] + (1 - eF["D"])).values / 5,
            "final": score(eF, final, comp_sign),
            "final, comp +": score(eF, final, +1),
            "final, no comp": score(eF, final, 0),
            "learned (CV)": eF[FACT].values @ w_all,
        }
        eboot = boot_weights(blocks_of(d["exy"]))
        bblocks = blocks_of(d["bxy"])
        bboot = boot_weights(bblocks)
        table = {}
        for name in models_g:
            row = {}
            for test, (mask, y) in tests.items():
                inv = auc_prep(models_g[name][mask])
                row[test] = {"auc": auc_fast(inv, y[mask]),
                             **{k: v for k, v in summary([auc_fast(inv, y[mask], bw) for bw in gboot[:, mask]]).items() if k != "mid"}}
            inv = auc_prep(models_e[name])
            row["open vs close"] = {"auc": auc_fast(inv, d["ey"]),
                                    **{k: v for k, v in summary([auc_fast(inv, d["ey"], bw) for bw in eboot]).items() if k != "mid"}}
            inv = auc_prep(models_b[name])
            row["survival"] = {"auc": auc_fast(inv, d["ysurv"]),
                               **{k: v for k, v in summary([auc_fast(inv, d["ysurv"], bw) for bw in bboot]).items() if k != "mid"}}
            table[name] = row
        res["models"] = table
        cols = list(tests) + ["open vs close", "survival"]
        print(f"\n  {'model':<15}" + "".join(f"{c:>22}" for c in cols))
        for name, row in table.items():
            print(f"  {name:<15}" + "".join(f"{row[c]['auc']:>8.3f} [{row[c]['lo']:.2f},{row[c]['hi']:.2f}]   " for c in cols))

        # paired difference final vs others on openings shops
        ys = hit[shop_near]
        inv_f = auc_prep(models_g["final"][shop_near])
        diffs = {}
        for name in models_g:
            if name == "final":
                continue
            inv_o = auc_prep(models_g[name][shop_near])
            dd = [auc_fast(inv_f, ys, bw) - auc_fast(inv_o, ys, bw) for bw in gboot[:, shop_near]]
            diffs[name] = summary(dd)
        res["diff_final_vs"] = diffs
        print("  final minus other model (openings shops, 95% range): " +
              "  ".join(f"{k} {v['mid']:+.3f} [{v['lo']:+.3f},{v['hi']:+.3f}]" for k, v in diffs.items()))

        # --- 5. score bands: new businesses per 100 squares ---
        s100 = 100 * models_g["final"]
        bands = []
        for lo, hi in [(0, 30), (30, 45), (45, 60), (60, 75), (75, 101)]:
            m = (s100 >= lo) & (s100 < hi)
            ms = m & shop_near
            bands.append({"band": f"{lo}-{min(hi, 100)}", "squares": int(m.sum()),
                          "rate_all": float(hit[m].mean() * 100) if m.any() else float("nan"),
                          "shop_squares": int(ms.sum()),
                          "rate_shops": float(hit[ms].mean() * 100) if ms.any() else float("nan")})
        res["bands"] = bands
        print("  score band -> new businesses of this type per 100 squares (all | shop squares):")
        for b in bands:
            print(f"    {b['band']:>7}: {b['rate_all']:5.1f} of {b['squares']:5d} | {b['rate_shops']:5.1f} of {b['shop_squares']:5d}")

        # --- 6. radius check (single factor AUC, openings shops) ---
        old = d["old"]
        same = cKDTree(old[["x", "y"]].values)
        rad = {}
        for r in (100, 200, 300, 500):
            v = np.maximum(C.count(C.shop, grid, r) - C.count(same, grid, r), 0)
            rad[f"R {r} m"] = auc_fast(auc_prep(pct(v)[shop_near]), ys)
        for r in (150, 300, 500):
            rad[f"D {r} m"] = auc_fast(auc_prep(pct(C.count(same, grid, r))[shop_near]), ys)
        res["radius"] = rad
        print("  radius check (single factor AUC, openings shops): " + "  ".join(f"{k} {v:.3f}" for k, v in rad.items()))

        results["types"][t] = res

    json.dump(results, open("model_results.json", "w"), indent=1)
    print("\nsaved model_results.json")


if __name__ == "__main__":
    main()
