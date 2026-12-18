"""Compare S (people per competitor) and H (distance-only Huff) for café survival in Munich.

Run:  pip install numpy pandas pyarrow pyproj scipy scikit-learn  then  python s_vs_huff.py
Inputs (downloaded automatically):
  old.json  Overpass result: cafés on the baseline date
  new.json  Overpass result: cafés today
  Zensus 2022 population per 100 m cell (parquet, EPSG:3035 cell centres)
Output: AUC of each factor for predicting which baseline cafés still exist.
"""
import json, re, sys, unicodedata
import numpy as np, pandas as pd
from pyproj import Transformer
from scipy.spatial import cKDTree
from sklearn.metrics import roc_auc_score
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict, StratifiedKFold

import time, urllib.parse, urllib.request, os

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
BBOX = "48.06,11.36,48.25,11.72"   # Munich
BASELINE = "2020-01-01T00:00:00Z"
POP_URL = "https://github.com/JsLth/z22data/raw/main/z22_data_100m/population_0.parquet"


def overpass(date, out):
    if os.path.exists(out):
        return
    d = f'[date:"{date}"]' if date else ""
    q = (f'[out:json][timeout:180]{d};(node["amenity"="cafe"]({BBOX});way["amenity"="cafe"]({BBOX}););out center tags;')
    wait = 10
    for attempt in range(8):
        for url in OVERPASS:
            try:
                req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": q}).encode(),
                                             headers={"User-Agent": "Lagecheck student project (TH Deggendorf)"})
                body = urllib.request.urlopen(req, timeout=240).read()
                json.loads(body)
                open(out, "wb").write(body)
                print("saved", out)
                return
            except Exception as e:
                print(f"{url}: {e}; retry in {wait} s")
        time.sleep(wait); wait = min(wait * 2, 300)
    sys.exit("Overpass not reachable, try again later")


def fetch_all():
    if not os.path.exists("population_0.parquet"):
        print("downloading Zensus 2022 grid (9 MB)")
        urllib.request.urlretrieve(POP_URL, "population_0.parquet")
    overpass(BASELINE, "old.json")
    overpass(None, "new.json")

POP = "population_0.parquet"
to3035 = Transformer.from_crs("EPSG:4326", "EPSG:3035", always_xy=True)


def load(path):
    els = json.load(open(path))["elements"]
    rows = []
    for e in els:
        lat = e.get("lat", e.get("center", {}).get("lat"))
        lon = e.get("lon", e.get("center", {}).get("lon"))
        if lat is None:
            continue
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon,
                     "name": e.get("tags", {}).get("name", "")})
    d = pd.DataFrame(rows).drop_duplicates("key")
    d["x"], d["y"] = to3035.transform(d.lon.values, d.lat.values)
    return d.reset_index(drop=True)


def norm(s):
    s = unicodedata.normalize("NFKD", s.lower().replace("ß", "ss")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s)


def survival(old, new):
    """Alive = same OSM element still a café with a similar name, or a café of the same name within 40 m."""
    newkeys = dict(zip(new.key, new.name.map(norm)))
    tree = cKDTree(new[["x", "y"]].values)
    alive = []
    for r in old.itertuples():
        n = norm(r.name)
        ok = False
        if r.key in newkeys:
            ok = (not n) or (not newkeys[r.key]) or n[:6] == newkeys[r.key][:6]
        if not ok and n:
            for j in tree.query_ball_point([r.x, r.y], 40):
                if norm(new.name[j])[:6] == n[:6]:
                    ok = True
                    break
        alive.append(ok)
    return np.array(alive)


def factors(old, pop):
    xy = old[["x", "y"]].values
    ct = cKDTree(xy)
    pxy = pop[["x", "y"]].values
    pv = pop["value"].values.astype(float)
    pt = cKDTree(pxy)
    # D: other cafés within 300 m
    D = np.array([len(ct.query_ball_point(p, 300)) - 1 for p in xy])
    # P: residents within 500 m
    P = np.array([pv[pt.query_ball_point(p, 500)].sum() for p in xy])
    # S: residents within 500 m / (other cafés within 300 m + 1)
    S = P / (D + 1)
    # H: distance-only Huff, lambda = 2, cells within 1 km of the café, all cafés within 1.5 km of the cell
    H = np.zeros(len(xy))
    for i, p in enumerate(xy):
        cells = pt.query_ball_point(p, 1000)
        tot = 0.0
        for c in cells:
            cx = pxy[c]
            near = ct.query_ball_point(cx, 1500)
            d = np.maximum(np.hypot(*(xy[near] - cx).T), 50.0)
            att = 1.0 / d ** 2
            own = 1.0 / max(np.hypot(*(p - cx)), 50.0) ** 2
            tot += pv[c] * own / att.sum()
        H[i] = tot
    return pd.DataFrame({"P": P, "D": D, "S": S, "H": H})


def main(oldp, newp):
    old, new = load(oldp), load(newp)
    x0, y0 = old.x.min() - 2000, old.y.min() - 2000
    x1, y1 = old.x.max() + 2000, old.y.max() + 2000
    pop = pd.read_parquet(POP)
    pop = pop[(pop.x > x0) & (pop.x < x1) & (pop.y > y0) & (pop.y < y1)]
    # keep cafés at least 1.5 km inside the data edge, so circles are complete
    bx0, by0, bx1, by1 = old.x.min() + 1500, old.y.min() + 1500, old.x.max() - 1500, old.y.max() - 1500
    alive = survival(old, new)
    f = factors(old, pop)
    inner = ((old.x > bx0) & (old.x < bx1) & (old.y > by0) & (old.y < by1)).values
    f, y = f[inner], alive[inner]
    print(f"cafés on baseline date: {len(old)}, inside core area: {inner.sum()}, still open: {y.sum()} ({y.mean():.0%})")
    print(f"cafés today: {len(new)}")
    print("\nAUC (0.5 = guessing, 1.0 = perfect), single factor:")
    for k in ["P", "D", "S", "H"]:
        print(f"  {k}: {roc_auc_score(y, f[k]):.3f}")
    cv = StratifiedKFold(5, shuffle=True, random_state=1)
    print("\nAUC of D combined with S or H (logistic regression, 5-fold cross-validation):")
    for cols in (["D", "S"], ["D", "H"], ["P", "D", "S"], ["P", "D", "H"]):
        X = np.log1p(f[cols].values)
        p = cross_val_predict(LogisticRegression(), X, y, cv=cv, method="predict_proba")[:, 1]
        print(f"  {'+'.join(cols)}: {roc_auc_score(y, p):.3f}")
    # bootstrap: how often does H beat S?
    rng = np.random.default_rng(1)
    wins, diffs = 0, []
    for _ in range(1000):
        i = rng.integers(0, len(y), len(y))
        if y[i].min() == y[i].max():
            continue
        dlt = roc_auc_score(y[i], f.H.values[i]) - roc_auc_score(y[i], f.S.values[i])
        diffs.append(dlt); wins += dlt > 0
    diffs = np.array(diffs)
    print(f"\nH minus S AUC: mean {diffs.mean():+.3f}, 95% interval [{np.percentile(diffs,2.5):+.3f}, {np.percentile(diffs,97.5):+.3f}], H better in {wins/len(diffs):.0%} of resamples")
    print(f"\nSpearman correlation S vs H: {pd.Series(f.S.values).corr(pd.Series(f.H.values), method='spearman'):.2f}")
    f.assign(alive=y).to_csv("factors.csv", index=False)


if __name__ == "__main__":
    fetch_all()
    main("old.json", "new.json")
