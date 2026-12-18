"""Service 1 check for all types: does the area score find where each type opens? (spatial CV, shop squares)"""
import numpy as np, pandas as pd
from sklearn.linear_model import LogisticRegression
import landlord_test as L, location_test as lt, model_analysis as ma
pop = pd.read_parquet(lt.POP); d = L.load_city("munich", pop)
F = d["F"]; grid = d["grid"]; folds = ma.folds_of(ma.blocks_of(grid)); blocks = ma.blocks_of(grid)
from scipy.spatial import cKDTree
shop = np.array([len(v) > 0 for v in cKDTree(grid).query_ball_point(grid, 0)])  # placeholder
shop = F["R"].values > np.percentile(F["R"].values, 0)  # all squares
boot = ma.boot_weights(blocks, 200)
print(f"{'type':<13}{'openings':>9}{'generic score':>15}{'own weights (CV)':>18}   95% range own")
for t in L.TYPES:
    y = d["hits"][t].astype(float)
    if y.sum() < 20: continue
    gen = 0.5 * F["R"] + 0.13 * F["P"] + 0.13 * F["M"] + 0.14 * F["T"] + 0.10 * (1 - d["own_d"][t])
    X = np.column_stack([F[["P", "M", "T", "R"]].values, d["own_d"][t]]); oof = np.zeros(len(y))
    for k in range(5):
        m = LogisticRegression(C=1, max_iter=1000).fit(X[folds != k], y[folds != k]); oof[folds == k] = m.decision_function(X[folds == k])
    i = ma.auc_prep(oof); s = ma.summary([ma.auc_fast(i, y, bw) for bw in boot])
    print(f"{t:<13}{int(y.sum()):>9}{ma.auc_fast(ma.auc_prep(gen.values), y):>15.3f}{ma.auc_fast(i, y):>18.3f}   [{s['lo']:.2f},{s['hi']:.2f}]")
