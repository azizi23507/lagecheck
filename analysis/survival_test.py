"""Café survival test for the Lagecheck score (Munich, 2020 to today).

Checks how well each factor and the full café score predict which cafés that
existed on 1 Jan 2020 still exist today.

Run (in the same folder as s_vs_huff.py, it reuses its downloads):
    pip install numpy pandas pyarrow pyproj scipy scikit-learn
    python survival_test.py

Downloads if missing:
    population_0.parquet  Zensus 2022 residents per 100 m cell
    old.json, new.json    cafés on the baseline date and today (Overpass)
    context_2020.json     magnets and transit stops on the baseline date (Overpass)

Two outcomes are tested:
    business  the same café is still open (same OSM element and name, or same name within 40 m)
    site      any café is at that spot today (within 25 m); less affected by renamed cafés
"""
import json, os, re, sys, time, unicodedata, urllib.parse, urllib.request

import numpy as np
import pandas as pd
from pyproj import Transformer
from scipy.spatial import cKDTree
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

OVERPASS = ["https://overpass-api.de/api/interpreter",
            "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]
BBOX = "48.06,11.36,48.25,11.72"  # Munich
BASELINE = "2020-01-01T00:00:00Z"
POP_URL = "https://github.com/JsLth/z22data/raw/main/z22_data_100m/population_0.parquet"
POP = "population_0.parquet"

# same radii as backend/app/scoring.py
COMPETITION_R, MAGNET_R, BUS_R, STATION_R, RESIDENT_R = 300, 500, 300, 600, 500

# café weights: current backend (old model) and the new D/S model (Score Model PDF)
W_OLD = {"P": 0.15, "M": 0.35, "T": 0.25, "C": 0.15, "L": 0.10}
W_NEW = {"P": 0.15, "M": 0.30, "T": 0.25, "L": 0.10, "D": 0.10, "S": 0.10}

to3035 = Transformer.from_crs("EPSG:4326", "EPSG:3035", always_xy=True)


# ---------- downloads ----------

def overpass(query, out):
    if os.path.exists(out):
        return
    wait = 10
    for _ in range(8):
        for url in OVERPASS:
            try:
                req = urllib.request.Request(
                    url, data=urllib.parse.urlencode({"data": query}).encode(),
                    headers={"User-Agent": "Lagecheck student project (TH Deggendorf)"})
                body = urllib.request.urlopen(req, timeout=300).read()
                json.loads(body)
                open(out, "wb").write(body)
                print("saved", out)
                return
            except Exception as e:
                print(f"{url}: {e}; retry in {wait} s")
        time.sleep(wait)
        wait = min(wait * 2, 300)
    sys.exit("Overpass not reachable, try again later")


def fetch_all():
    if not os.path.exists(POP):
        print("downloading Zensus 2022 grid (9 MB)")
        urllib.request.urlretrieve(POP_URL, POP)
    cafe = f'(node["amenity"="cafe"]({BBOX});way["amenity"="cafe"]({BBOX}););out center tags;'
    overpass(f'[out:json][timeout:180][date:"{BASELINE}"];' + cafe, "old.json")
    overpass('[out:json][timeout:180];' + cafe, "new.json")
    ctx = (f'[out:json][timeout:300][date:"{BASELINE}"];('
           f'nwr["amenity"="school"]({BBOX});'
           f'nwr["amenity"="university"]({BBOX});'
           f'nwr["shop"="supermarket"]({BBOX});'
           f'nwr["office"]({BBOX});'
           f'nwr["railway"="station"]({BBOX});'
           f'node["highway"="bus_stop"]({BBOX});'
           ');out center tags;')
    overpass(ctx, "context_2020.json")


# ---------- loading ----------

def coords(e):
    lat = e.get("lat", e.get("center", {}).get("lat"))
    lon = e.get("lon", e.get("center", {}).get("lon"))
    return lat, lon


def load_cafes(path):
    rows = []
    for e in json.load(open(path))["elements"]:
        lat, lon = coords(e)
        if lat is None:
            continue
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon,
                     "name": e.get("tags", {}).get("name", "")})
    d = pd.DataFrame(rows).drop_duplicates("key")
    d["x"], d["y"] = to3035.transform(d.lon.values, d.lat.values)
    return d.reset_index(drop=True)


def category(tags):
    if tags.get("railway") == "station":
        return "station"
    if tags.get("highway") == "bus_stop":
        return "bus_stop"
    if tags.get("amenity") in ("school", "university") or tags.get("shop") == "supermarket" or "office" in tags:
        return "magnet"
    return None


def load_context(path):
    rows = []
    for e in json.load(open(path))["elements"]:
        lat, lon = coords(e)
        cat = category(e.get("tags", {}))
        if lat is None or cat is None:
            continue
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon, "cat": cat})
    d = pd.DataFrame(rows).drop_duplicates("key")
    d["x"], d["y"] = to3035.transform(d.lon.values, d.lat.values)
    return d.reset_index(drop=True)


# ---------- outcomes ----------

def norm(s):
    s = unicodedata.normalize("NFKD", s.lower().replace("ß", "ss")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s)


def business_survival(old, new):
    """Same OSM element still a café with a similar name, or a café of the same name within 40 m."""
    newkeys = dict(zip(new.key, new.name.map(norm)))
    tree = cKDTree(new[["x", "y"]].values)
    alive = []
    for r in old.itertuples():
        n = norm(r.name)
        ok = False
        if r.key in newkeys:
            ok = (not n) or (not newkeys[r.key]) or n[:6] == newkeys[r.key][:6]
        if not ok and n:
            ok = any(norm(new.name[j])[:6] == n[:6] for j in tree.query_ball_point([r.x, r.y], 40))
        alive.append(ok)
    return np.array(alive)


def site_survival(old, new):
    """Any café within 25 m today."""
    tree = cKDTree(new[["x", "y"]].values)
    return np.array([len(tree.query_ball_point([r.x, r.y], 25)) > 0 for r in old.itertuples()])


# ---------- factors ----------

def clamp(v):
    return np.clip(v, 0, 100)


def raw_factors(old, ctx, pop):
    xy = old[["x", "y"]].values
    ct = cKDTree(xy)
    pxy, pv = pop[["x", "y"]].values, pop["value"].values.astype(float)
    pt = cKDTree(pxy)

    def tree(cat):
        sub = ctx[ctx.cat == cat]
        return cKDTree(sub[["x", "y"]].values) if len(sub) else None

    mt, st, bt = tree("magnet"), tree("station"), tree("bus_stop")

    P = np.array([pv[pt.query_ball_point(p, RESIDENT_R)].sum() for p in xy])
    D = np.array([len(ct.query_ball_point(p, COMPETITION_R)) - 1 for p in xy])
    S = P / (D + 1)
    M = np.array([len(mt.query_ball_point(p, MAGNET_R)) for p in xy]) if mt else np.zeros(len(xy))

    # T as in scoring.py: nearest station (100 m best, 600 m nothing) 60 %, bus stops within 300 m 40 %
    if st:
        dist, _ = st.query(xy, distance_upper_bound=STATION_R)
        station_part = np.where(np.isfinite(dist), clamp(100 - (dist - 100) / 5), 0)
    else:
        station_part = np.zeros(len(xy))
    bus = np.array([len(bt.query_ball_point(p, BUS_R)) for p in xy]) if bt else np.zeros(len(xy))
    T = 0.6 * station_part + 0.4 * clamp(bus / 5 * 100)

    # H: distance-only Huff, lambda = 2 (same as s_vs_huff.py)
    H = np.zeros(len(xy))
    for i, p in enumerate(xy):
        tot = 0.0
        for c in pt.query_ball_point(p, 1000):
            cx = pxy[c]
            near = ct.query_ball_point(cx, 1500)
            att = 1.0 / np.maximum(np.hypot(*(xy[near] - cx).T), 50.0) ** 2
            own = 1.0 / max(np.hypot(*(p - cx)), 50.0) ** 2
            tot += pv[c] * own / att.sum()
        H[i] = tot
    return pd.DataFrame({"P": P, "M": M, "T": T, "D": D, "S": S, "H": H})


def pct(v):
    """Percentile 0 to 100 among the tested cafés (ties count half), like the backend."""
    return pd.Series(v).rank(pct=True, method="average").values * 100


# ---------- report ----------

def direction(a):
    if a >= 0.53:
        return "higher = survives more"
    if a <= 0.47:
        return "higher = closes more"
    return "no signal"


def report(name, f, y):
    print(f"\n=== Outcome: {name}  ({y.sum()} of {len(y)} survived, {y.mean():.0%}) ===")
    print("Single factors, AUC (0.5 = guessing):")
    for k in ["P", "M", "T", "D", "S", "H"]:
        a = roc_auc_score(y, f[k])
        print(f"  {k}: {a:.3f}  {direction(a)}")

    pf = {k: pct(f[k]) for k in ["P", "M", "T", "D", "S"]}
    old_score = (W_OLD["P"] * pf["P"] + W_OLD["M"] * pf["M"] + W_OLD["T"] * pf["T"]
                 + W_OLD["C"] * (100 - pf["D"]) + W_OLD["L"] * 50)
    new_score = (W_NEW["P"] * pf["P"] + W_NEW["M"] * pf["M"] + W_NEW["T"] * pf["T"]
                 + W_NEW["L"] * 50 + W_NEW["D"] * pf["D"] + W_NEW["S"] * pf["S"])
    print("Full café score, AUC:")
    print(f"  old model (100 - C):  {roc_auc_score(y, old_score):.3f}")
    print(f"  new model (D and S):  {roc_auc_score(y, new_score):.3f}")

    rng = np.random.default_rng(1)
    diffs = []
    for _ in range(1000):
        i = rng.integers(0, len(y), len(y))
        if y[i].min() != y[i].max():
            diffs.append(roc_auc_score(y[i], new_score[i]) - 0.5)
    diffs = np.array(diffs)
    print(f"  new model minus guessing: {diffs.mean():+.3f}, 95% interval "
          f"[{np.percentile(diffs, 2.5):+.3f}, {np.percentile(diffs, 97.5):+.3f}]")

    cols = ["P", "M", "T", "D", "S"]
    X = np.column_stack([pf[k] for k in cols]) / 100
    cv = StratifiedKFold(5, shuffle=True, random_state=1)
    p = cross_val_predict(LogisticRegression(), X, y, cv=cv, method="predict_proba")[:, 1]
    coef = LogisticRegression().fit(X, y).coef_[0]
    print(f"Best possible mix of P, M, T, D, S (logistic regression, 5-fold CV): AUC {roc_auc_score(y, p):.3f}")
    print("  direction per factor (+ helps survival, - hurts): "
          + ", ".join(f"{k} {c:+.2f}" for k, c in zip(cols, coef)))
    return old_score, new_score


def main():
    old, new = load_cafes("old.json"), load_cafes("new.json")
    ctx = load_context("context_2020.json")
    pop = pd.read_parquet(POP)
    x0, y0, x1, y1 = old.x.min() - 2000, old.y.min() - 2000, old.x.max() + 2000, old.y.max() + 2000
    pop = pop[(pop.x > x0) & (pop.x < x1) & (pop.y > y0) & (pop.y < y1)]

    # keep cafés at least 1.5 km inside the data edge, so circles are complete
    inner = ((old.x > old.x.min() + 1500) & (old.x < old.x.max() - 1500)
             & (old.y > old.y.min() + 1500) & (old.y < old.y.max() - 1500)).values
    f = raw_factors(old, ctx, pop)[inner].reset_index(drop=True)
    yb = business_survival(old, new)[inner]
    ys = site_survival(old, new)[inner]

    counts = ctx.cat.value_counts().to_dict()
    print(f"cafés on baseline date: {len(old)}, inside core area: {inner.sum()}, cafés today: {len(new)}")
    print(f"context 2020: {counts.get('magnet', 0)} magnets, {counts.get('station', 0)} rail stations, "
          f"{counts.get('bus_stop', 0)} bus stops")

    ob, nb = report("business (same café still open)", f, yb)
    os_, ns = report("site (a café is at that spot today)", f, ys)
    print(f"\nSpearman S vs H: {pd.Series(f.S).corr(pd.Series(f.H), method='spearman'):.2f}, "
          f"P vs M: {pd.Series(f.P).corr(pd.Series(f.M), method='spearman'):.2f}")
    f.assign(alive_business=yb, alive_site=ys, score_old=ob, score_new=nb).to_csv("factors_full.csv", index=False)
    print("saved factors_full.csv")


if __name__ == "__main__":
    fetch_all()
    main()
