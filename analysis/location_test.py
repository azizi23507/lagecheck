"""Lagecheck location test for all four business types (Munich, 2020 to today).

For café, bakery, fast food and hair salon it checks how well each factor, the
current score and the best possible mix predict:
  survival  businesses open on 1 Jan 2020 that are still open today
  site      a business of the same type is at that spot today (less affected by renames)
  openings  where new businesses of the type opened since 2020 (200 m grid cells)

New factors (free OpenStreetMap data, state of 1 Jan 2020):
  R  shops, cafés, restaurants and bars within 200 m (shopping street)
  W  pedestrian zone nearby (distance to the nearest pedestrian street, shorter is better)
  A  main road nearby (distance to the nearest primary, secondary or tertiary road, shorter is better)
  K  car parks within 300 m
  U  hotels and sights within 500 m (tourists)

Run (same folder as before, it reuses population_0.parquet and context_2020.json):
    pip install numpy pandas pyarrow pyproj scipy scikit-learn
    python location_test.py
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

TYPES = {  # key: (OSM key, OSM value)
    "cafe": ("amenity", "cafe"),
    "bakery": ("shop", "bakery"),
    "fast_food": ("amenity", "fast_food"),
    "hair_salon": ("shop", "hairdresser"),
}
# current weights in backend/app/weights.py (old model with 100 - C)
W_OLD = {
    "cafe": {"P": 0.15, "M": 0.35, "T": 0.25, "C": 0.15, "L": 0.10},
    "bakery": {"P": 0.40, "M": 0.10, "T": 0.15, "C": 0.25, "L": 0.10},
    "fast_food": {"P": 0.15, "M": 0.30, "T": 0.30, "C": 0.15, "L": 0.10},
    "hair_salon": {"P": 0.45, "M": 0.05, "T": 0.10, "C": 0.30, "L": 0.10},
}
BASE = ["P", "M", "T", "D", "S"]
NEW = ["R", "W", "A", "K", "U"]
LABEL = {"P": "residents", "M": "magnets", "T": "transit", "D": "same type nearby", "S": "customers per competitor",
         "R": "shops nearby", "W": "pedestrian zone", "A": "main road", "K": "parking", "U": "tourists"}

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
                body = urllib.request.urlopen(req, timeout=600).read()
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
    biz = "".join(f'nwr["{k}"="{v}"]({BBOX});' for k, v in TYPES.values())
    overpass(f'[out:json][timeout:300][date:"{BASELINE}"];({biz});out center tags;', "types_2020.json")
    overpass(f'[out:json][timeout:300];({biz});out center tags;', "types_today.json")
    overpass(f'[out:json][timeout:300][date:"{BASELINE}"];('
             f'nwr["amenity"="school"]({BBOX});nwr["amenity"="university"]({BBOX});'
             f'nwr["shop"="supermarket"]({BBOX});nwr["office"]({BBOX});'
             f'nwr["railway"="station"]({BBOX});'
             f'node["highway"="bus_stop"]({BBOX}););out center tags;', "context_2020.json")
    overpass(f'[out:json][timeout:600][date:"{BASELINE}"];('
             f'nwr["shop"]({BBOX});'
             f'nwr["amenity"~"^(restaurant|cafe|fast_food|bar|pub|ice_cream)$"]({BBOX});'
             f'nwr["amenity"="parking"]({BBOX});'
             f'nwr["tourism"~"^(hotel|hostel|guest_house|attraction|museum|gallery)$"]({BBOX});'
             ');out center tags;', "places_2020.json")
    overpass(f'[out:json][timeout:600][date:"{BASELINE}"];('
             f'way["highway"~"^(pedestrian|living_street)$"]({BBOX});'
             f'way["highway"~"^(trunk|primary|secondary|tertiary)$"]({BBOX});'
             ');out geom tags;', "streets_2020.json")


# ---------- loading ----------

def xy(lon, lat):
    x, y = to3035.transform(np.asarray(lon), np.asarray(lat))
    return np.column_stack([x, y])


def coords(e):
    return e.get("lat", e.get("center", {}).get("lat")), e.get("lon", e.get("center", {}).get("lon"))


def load_points(path, classify):
    rows = []
    for e in json.load(open(path))["elements"]:
        lat, lon = coords(e)
        tags = e.get("tags", {})
        cat = classify(tags)
        if lat is None or cat is None:
            continue
        rows.append({"key": f"{e['type']}/{e['id']}", "lat": lat, "lon": lon, "cat": cat, "name": tags.get("name", "")})
    d = pd.DataFrame(rows, columns=["key", "lat", "lon", "cat", "name"]).drop_duplicates(["key", "cat"])
    if len(d):
        p = xy(d.lon.values, d.lat.values)
        d["x"], d["y"] = p[:, 0], p[:, 1]
    return d.reset_index(drop=True)


def biz_type(tags):
    for t, (k, v) in TYPES.items():
        if tags.get(k) == v:
            return t
    return None


def context_cat(tags):
    if tags.get("railway") == "station":
        return "station"
    if tags.get("highway") == "bus_stop":
        return "bus_stop"
    if tags.get("amenity") in ("school", "university") or tags.get("shop") == "supermarket" or "office" in tags:
        return "magnet"
    return None


def place_cat(tags):
    if tags.get("amenity") == "parking":
        return "parking"
    if "tourism" in tags:
        return "tourism"
    if "shop" in tags or tags.get("amenity") in ("restaurant", "cafe", "fast_food", "bar", "pub", "ice_cream"):
        return "shop"
    return None


def load_streets(path):
    """Vertices of pedestrian streets and of main roads, every 25 m at most."""
    ped, main = [], []
    for e in json.load(open(path))["elements"]:
        g = e.get("geometry")
        if not g:
            continue
        pts = xy([p["lon"] for p in g], [p["lat"] for p in g])
        dense = [pts[0]]
        for a, b in zip(pts[:-1], pts[1:]):
            n = max(1, int(np.hypot(*(b - a)) // 25))
            dense += [a + (b - a) * k / n for k in range(1, n + 1)]
        hw = e.get("tags", {}).get("highway", "")
        (ped if hw in ("pedestrian", "living_street") else main).extend(dense)
    return np.array(ped) if ped else np.zeros((0, 2)), np.array(main) if main else np.zeros((0, 2))


# ---------- outcomes ----------

def norm(s):
    s = unicodedata.normalize("NFKD", s.lower().replace("ß", "ss")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s)


def survival(old, new):
    newkeys = dict(zip(new.key, new.name.map(norm)))
    tree = cKDTree(new[["x", "y"]].values) if len(new) else None
    out = []
    for r in old.itertuples():
        n, ok = norm(r.name), False
        if r.key in newkeys:
            ok = (not n) or (not newkeys[r.key]) or n[:6] == newkeys[r.key][:6]
        if not ok and n and tree is not None:
            ok = any(norm(new.name.iloc[j])[:6] == n[:6] for j in tree.query_ball_point([r.x, r.y], 40))
        out.append(ok)
    return np.array(out)


def site(old, new):
    tree = cKDTree(new[["x", "y"]].values)
    return np.array([len(tree.query_ball_point([r.x, r.y], 25)) > 0 for r in old.itertuples()])


def new_openings(old, new):
    """Businesses today with no business of the same type within 40 m on the baseline date."""
    tree = cKDTree(old[["x", "y"]].values) if len(old) else None
    keep = [tree is None or len(tree.query_ball_point([r.x, r.y], 40)) == 0 for r in new.itertuples()]
    return new[np.array(keep)]


# ---------- factors ----------

class Context:
    def __init__(self, pop, ctx, places, ped, main):
        self.pxy, self.pv = pop[["x", "y"]].values, pop["value"].values.astype(float)
        self.pt = cKDTree(self.pxy)
        def tree(df, cat):
            sub = df[df.cat == cat]
            return cKDTree(sub[["x", "y"]].values) if len(sub) else None
        self.mag, self.sta, self.bus = tree(ctx, "magnet"), tree(ctx, "station"), tree(ctx, "bus_stop")
        self.shop, self.park, self.tour = tree(places, "shop"), tree(places, "parking"), tree(places, "tourism")
        self.ped = cKDTree(ped) if len(ped) else None
        self.main = cKDTree(main) if len(main) else None

    @staticmethod
    def count(tree, pts, r, minus=0):
        if tree is None:
            return np.zeros(len(pts))
        return np.array([len(v) for v in tree.query_ball_point(pts, r)]) - minus

    @staticmethod
    def dist(tree, pts, cap):
        if tree is None:
            return np.full(len(pts), cap)
        d, _ = tree.query(pts, distance_upper_bound=cap)
        return np.where(np.isfinite(d), d, cap)

    def factors(self, pts, same_tree, self_in_tree):
        P = np.array([self.pv[i].sum() for i in self.pt.query_ball_point(pts, 500)])
        D = self.count(same_tree, pts, 300, minus=1 if self_in_tree else 0)
        S = P / (D + 1)
        M = self.count(self.mag, pts, 500)
        sd = self.dist(self.sta, pts, 600)
        station = np.where(sd < 600, np.clip(100 - (sd - 100) / 5, 0, 100), 0)
        T = 0.6 * station + 0.4 * np.clip(self.count(self.bus, pts, 300) / 5 * 100, 0, 100)
        R = self.count(self.shop, pts, 200, minus=1 if self_in_tree else 0)
        W = -self.dist(self.ped, pts, 1000)   # closer = higher
        A = -self.dist(self.main, pts, 500)   # closer = higher
        K = self.count(self.park, pts, 300)
        U = self.count(self.tour, pts, 500)
        return pd.DataFrame({"P": P, "M": M, "T": T, "D": D, "S": S, "R": R, "W": W, "A": A, "K": K, "U": U})


def pct(v):
    return pd.Series(v).rank(pct=True, method="average").values * 100


def old_score(f, t):
    w = W_OLD[t]
    p = {k: pct(f[k]) for k in ["P", "M", "T", "D"]}
    return w["P"] * p["P"] + w["M"] * p["M"] + w["T"] * p["T"] + w["C"] * (100 - p["D"]) + w["L"] * 50


def best_mix(f, y, cols):
    if y.min() == y.max() or min(y.sum(), (~y).sum()) < 10:
        return float("nan"), None
    X = np.column_stack([pct(f[c]) for c in cols]) / 100
    cv = StratifiedKFold(5, shuffle=True, random_state=1)
    p = cross_val_predict(LogisticRegression(max_iter=1000), X, y, cv=cv, method="predict_proba")[:, 1]
    coef = LogisticRegression(max_iter=1000).fit(X, y).coef_[0]
    return roc_auc_score(y, p), dict(zip(cols, coef))


def auc(y, v):
    if y.min() == y.max():
        return float("nan")
    return roc_auc_score(y, v)


def report_outcome(name, f, y, t):
    print(f"  {name}: {int(y.sum())} of {len(y)} positive ({y.mean():.0%})")
    singles = "  ".join(f"{k} {auc(y, f[k]):.2f}" for k in BASE + NEW)
    print(f"    single factors AUC: {singles}")
    base, _ = best_mix(f, y, BASE)
    ext, coef = best_mix(f, y, BASE + NEW)
    print(f"    current score {auc(y, old_score(f, t)):.3f} | best mix old factors {base:.3f} | best mix with new factors {ext:.3f}")
    if coef:
        print("    direction (+ good, - bad): " + ", ".join(f"{k} {c:+.1f}" for k, c in coef.items()))
    return {"outcome": name, "current": auc(y, old_score(f, t)), "base": base, "extended": ext}


def main():
    biz20 = load_points("types_2020.json", biz_type)
    biznow = load_points("types_today.json", biz_type)
    ctx = load_points("context_2020.json", context_cat)
    places = load_points("places_2020.json", place_cat)
    ped, mainroad = load_streets("streets_2020.json")
    pop = pd.read_parquet(POP)
    x0, y0, x1, y1 = biz20.x.min() - 2000, biz20.y.min() - 2000, biz20.x.max() + 2000, biz20.y.max() + 2000
    pop = pop[(pop.x > x0) & (pop.x < x1) & (pop.y > y0) & (pop.y < y1)]
    C = Context(pop, ctx, places, ped, mainroad)

    # core area: 1.5 km inside the data edge, so circles are complete
    cx0, cy0, cx1, cy1 = biz20.x.min() + 1500, biz20.y.min() + 1500, biz20.x.max() - 1500, biz20.y.max() - 1500
    def inside(d):
        return ((d.x > cx0) & (d.x < cx1) & (d.y > cy0) & (d.y < cy1)).values

    # grid of 200 m cells for openings: cells with residents or any shop in 2020
    gx = np.arange(cx0, cx1, 200) + 100
    gy = np.arange(cy0, cy1, 200) + 100
    grid = np.array([(a, b) for a in gx for b in gy])
    has_pop = np.array([len(v) > 0 for v in C.pt.query_ball_point(grid, 100)])
    has_shop = C.count(C.shop, grid, 100) > 0
    grid = grid[has_pop | has_shop]

    print(f"data 2020: {len(biz20)} businesses of the 4 types, {len(places)} shops/parking/tourism places, "
          f"{len(ctx)} magnets and stops, {len(ped)} pedestrian and {len(mainroad)} main road points; grid cells: {len(grid)}")
    results = []
    for t in TYPES:
        old = biz20[(biz20.cat == t)].reset_index(drop=True)
        new = biznow[(biznow.cat == t)].reset_index(drop=True)
        if len(old) < 30:
            print(f"\n=== {t}: only {len(old)} on the baseline date, skipped ===")
            continue
        same = cKDTree(old[["x", "y"]].values)
        inner = inside(old)
        f = C.factors(old[["x", "y"]].values, same, True)[inner].reset_index(drop=True)
        ys = survival(old, new)[inner]
        yt = site(old, new)[inner]
        opened = new_openings(old, new)
        og = cKDTree(grid)
        hit = np.zeros(len(grid), bool)
        if len(opened):
            _, idx = og.query(opened[["x", "y"]].values)
            hit[np.unique(idx)] = True
        fg = C.factors(grid, same, False)

        print(f"\n=== {t}: {len(old)} on 1 Jan 2020 ({inner.sum()} in core area), {len(new)} today, {len(opened)} new since 2020 ===")
        results.append({"type": t, **report_outcome("survival (same business still open)", f, ys, t)})
        results.append({"type": t, **report_outcome("site (same type at that spot today)", f, yt, t)})
        results.append({"type": t, **report_outcome("openings (grid cells with a new one)", fg, hit, t)})

    print("\nSUMMARY (AUC, 0.5 = guessing)")
    s = pd.DataFrame(results)
    s["outcome"] = s["outcome"].str.split(" ").str[0]
    print(s.pivot(index="type", columns="outcome", values="extended").round(3).to_string())
    print("\n(values above: best mix with the new factors; current score and old-factor mix are in each block)")
    s.to_csv("location_test_summary.csv", index=False)
    print("saved location_test_summary.csv")


if __name__ == "__main__":
    fetch_all()
    main()
