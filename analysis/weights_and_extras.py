"""Learn the Munich weights per business type and decide the extra factors.

Uses the files location_test.py already downloaded (no new downloads) and the
openings test: which 200 m squares got a new business of the type since 2020.

For each type (café, bakery, fast food, hair salon):
  1. Learn weights for the main factors P, M, T, D, R
     (no negative weights, all weights add up to 1).
  2. Try the extra factors W (pedestrian zone), A (main road), K (parking),
     U (tourists) one by one. An extra is kept only if it raises the
     cross-validated AUC by at least 0.005 and gets a weight of at least 0.03.
  3. Compare the current backend score with the new weights.

Run (same folder as location_test.py and its downloaded files):
    python weights_and_extras.py

Writes:
    weights_munich.csv   the weights table for the backend (one row per type)
    roc_points.csv       ROC curve points, current score vs new weights
"""
import datetime

import numpy as np
import pandas as pd
from scipy.optimize import minimize
from scipy.spatial import cKDTree
from sklearn.metrics import roc_auc_score, roc_curve
from sklearn.model_selection import StratifiedKFold

import location_test as lt

MAIN = ["P", "M", "T", "D", "R"]
EXTRAS = ["W", "A", "K", "U"]
MIN_GAIN, MIN_WEIGHT = 0.005, 0.03


def setup():
    biz20 = lt.load_points("types_2020.json", lt.biz_type)
    biznow = lt.load_points("types_today.json", lt.biz_type)
    ctx = lt.load_points("context_2020.json", lt.context_cat)
    places = lt.load_points("places_2020.json", lt.place_cat)
    ped, mainroad = lt.load_streets("streets_2020.json")
    pop = pd.read_parquet(lt.POP)
    x0, y0, x1, y1 = biz20.x.min() - 2000, biz20.y.min() - 2000, biz20.x.max() + 2000, biz20.y.max() + 2000
    pop = pop[(pop.x > x0) & (pop.x < x1) & (pop.y > y0) & (pop.y < y1)]
    C = lt.Context(pop, ctx, places, ped, mainroad)
    cx0, cy0, cx1, cy1 = biz20.x.min() + 1500, biz20.y.min() + 1500, biz20.x.max() - 1500, biz20.y.max() - 1500
    gx = np.arange(cx0, cx1, 200) + 100
    gy = np.arange(cy0, cy1, 200) + 100
    grid = np.array([(a, b) for a in gx for b in gy])
    has_pop = np.array([len(v) > 0 for v in C.pt.query_ball_point(grid, 100)])
    has_shop = C.count(C.shop, grid, 100) > 0
    grid = grid[has_pop | has_shop]
    return biz20, biznow, C, grid


def fit_nonneg(X, y, l2=1e-3):
    """Logistic regression with weights >= 0 (intercept free). Returns the weights."""
    n, k = X.shape
    def loss(p):
        b, w = p[0], p[1:]
        z = b + X @ w
        ll = np.logaddexp(0, z) - y * z
        return ll.mean() + l2 * (w @ w)
    def grad(p):
        b, w = p[0], p[1:]
        s = 1 / (1 + np.exp(-(b + X @ w))) - y
        return np.concatenate([[s.mean()], X.T @ s / n + 2 * l2 * w])
    p0 = np.zeros(k + 1)
    res = minimize(loss, p0, jac=grad, method="L-BFGS-B", bounds=[(None, None)] + [(0, None)] * k)
    return res.x[1:]


def cv_auc(F, y, cols, seed=1):
    X = F[cols].values
    oof = np.zeros(len(y))
    for tr, te in StratifiedKFold(5, shuffle=True, random_state=seed).split(X, y):
        w = fit_nonneg(X[tr], y[tr])
        oof[te] = X[te] @ w if w.sum() > 0 else 0
    return roc_auc_score(y, oof)


def normalise(w):
    w = np.asarray(w, float)
    return w / w.sum() if w.sum() > 0 else np.full(len(w), 1 / len(w))


def round_weights(w, step=0.01):
    r = np.round(w / step) * step
    r[np.argmax(r)] += 1 - r.sum()          # make them add up to exactly 1
    return np.round(r, 2)


def main():
    biz20, biznow, C, grid = setup()
    print(f"grid squares: {len(grid)}; businesses 2020: {len(biz20)}")
    rows, rocs = [], []
    for t in lt.TYPES:
        old = biz20[biz20.cat == t].reset_index(drop=True)
        new = biznow[biznow.cat == t].reset_index(drop=True)
        same = cKDTree(old[["x", "y"]].values)
        opened = lt.new_openings(old, new)
        hit = np.zeros(len(grid), bool)
        if len(opened):
            _, idx = cKDTree(grid).query(opened[["x", "y"]].values)
            hit[np.unique(idx)] = True
        y = hit.astype(float)
        raw = C.factors(grid, same, False)
        F = pd.DataFrame({k: lt.pct(raw[k]) / 100 for k in MAIN + EXTRAS})

        current = roc_auc_score(hit, lt.old_score(raw, t))
        chosen = list(MAIN)
        base = cv_auc(F, y, chosen)
        log = [f"main factors: CV AUC {base:.3f}"]
        while True:
            best = None
            for e in [e for e in EXTRAS if e not in chosen]:
                a = cv_auc(F, y, chosen + [e])
                w = normalise(fit_nonneg(F[chosen + [e]].values, y))
                if a - base >= MIN_GAIN and w[-1] >= MIN_WEIGHT and (best is None or a > best[1]):
                    best = (e, a, w[-1])
                log.append(f"  + {e} ({lt.LABEL[e]}): CV AUC {a:.3f}, weight {w[-1]:.2f}")
            if best is None:
                break
            chosen.append(best[0])
            log.append(f"  -> keep {best[0]}: CV AUC {base:.3f} -> {best[1]:.3f}")
            base = best[1]

        w = round_weights(normalise(fit_nonneg(F[chosen].values, y)))
        weights = dict(zip(chosen, w))
        score_new = F[chosen].values @ w
        new_auc = roc_auc_score(hit, score_new)

        # survival of the 2020 businesses with the new weights (for honesty)
        inner = ((old.x > grid[:, 0].min() - 100) & (old.x < grid[:, 0].max() + 100)
                 & (old.y > grid[:, 1].min() - 100) & (old.y < grid[:, 1].max() + 100)).values
        rawb = C.factors(old[["x", "y"]].values, same, True)[inner].reset_index(drop=True)
        Fb = pd.DataFrame({k: lt.pct(rawb[k]) / 100 for k in chosen})
        yb = lt.survival(old, new)[inner]
        surv_auc = roc_auc_score(yb, Fb[chosen].values @ w) if 0 < yb.sum() < len(yb) else float("nan")

        print(f"\n=== {t}: {int(hit.sum())} of {len(grid)} squares got a new one ===")
        print("\n".join(log))
        print("  weights: " + ", ".join(f"{k} {v:.2f}" for k, v in weights.items()))
        print(f"  openings AUC: current score {current:.3f} -> new weights {new_auc:.3f} (cross-validated {base:.3f})")
        print(f"  survival AUC with new weights: {surv_auc:.3f}")

        row = {"city": "Munich", "city_class": "big", "type": t}
        for k in ["P", "M", "T", "L", "D", "R"] + EXTRAS:
            row[k] = weights.get(k, 0.0)
        row.update({"extras_kept": " ".join(e for e in chosen if e in EXTRAS) or "none",
                    "auc_openings_current": round(current, 3), "auc_openings_new": round(new_auc, 3),
                    "auc_openings_cv": round(base, 3), "auc_survival_new": round(surv_auc, 3),
                    "new_openings": int(len(opened)), "date": datetime.date.today().isoformat()})
        rows.append(row)
        for name, sc in (("current", lt.old_score(raw, t)), ("new", score_new)):
            fpr, tpr, _ = roc_curve(hit, sc)
            keep = np.unique(np.linspace(0, len(fpr) - 1, min(len(fpr), 200)).astype(int))
            rocs += [{"type": t, "model": name, "fpr": round(fpr[i], 4), "tpr": round(tpr[i], 4)} for i in keep]

    out = pd.DataFrame(rows)
    out.to_csv("weights_munich.csv", index=False)
    pd.DataFrame(rocs).to_csv("roc_points.csv", index=False)
    print("\nWEIGHTS TABLE (L stays 0 until street data is loaded)")
    print(out[["type", "P", "M", "T", "L", "D", "R"] + EXTRAS + ["extras_kept", "auc_openings_current", "auc_openings_new"]].to_string(index=False))
    print("saved weights_munich.csv and roc_points.csv")


if __name__ == "__main__":
    main()
