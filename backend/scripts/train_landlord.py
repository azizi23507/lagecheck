"""Train the empty-shop ranking (service 2) on all cases of one city and save it.

Port of final_landlord_test_v2.py, trained on case set (b): every business that
opened since 1 Jan 2020 at its own location, with its previous use, INCLUDING
same-type takeovers of a map entry (4,449 shops in Munich). Types with at least 40
cases are learned (18 in Munich).

One model per city: in our Berlin test, a model trained in Berlin found the real type more often
than the one trained in Munich (top 3: 49.9% against 47.1%, guess 41.4%).

Why (b) for the app: in set (a) same-type takeovers are left out because of their
outcome, so a model learns that a spot always changes type, and a previous café
makes a café less likely. Set (a) stays the fair test in final_landlord_test_v2.py;
the app uses all cases.

Model, settings fixed in the tests (no tuning here):
    logistic regression: StandardScaler + LogisticRegression(C=0.003, L2)
    random forest: 500 trees, min_samples_leaf=8, max_features=0.3, random_state=0
    chance = average of the two
73 factors: location (39, from the nearest reference square), previous use
(25 dummies), building (9).

The API only loads the saved file and never trains at request time.

Trained on the 2020 tables in app/data/osm_2020/ (the data of our tests), also when the
app runs on a current map: the model stays the one we tested.

Run from backend/ after scripts/build_city_data.py ... 2020 (needs pandas, see scripts/requirements.txt):
    python scripts/train_landlord.py C:/Users/.../Documents/Lagecheck_data munich
Writes app/models/landlord_<city>.joblib (in git: commit a new one only when needed).
"""
from __future__ import annotations

import difflib
import re
import sys
import unicodedata
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from scipy.spatial import cKDTree
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from build_city_data import load_points  # noqa: E402
from app import data_source as ds  # noqa: E402
from app import scoring  # noqa: E402
from app.cities import CITIES  # noqa: E402
from app.weights import BUSINESS_TYPES  # noqa: E402

MIN_CASES = 40          # types with fewer openings are not learned
MAX_SQUARE_M = 150      # a case must be this close to a reference square


# ---------- cases (final_landlord_test_v2.find_cases) ----------

def prev_cat(tags: dict) -> str | None:
    t = scoring.business_type(tags)
    if t:
        return t
    if "shop" in tags:
        return "vacant shop" if tags["shop"] == "vacant" else "other shop"
    if "amenity" in tags:
        return "other gastro"
    return None


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKD", s.lower().replace("ß", "ss")).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", s)


def same_name(a: str, b: str) -> bool:
    """Same business by name (normalized, first 6 letters)."""
    a, b = norm(a), norm(b)
    return bool(a) and bool(b) and a[:6] == b[:6]


def respelled(a: str, b: str) -> bool:
    """Probably the same business written differently: similar text or a shared word."""
    def words(s):
        return {w for w in re.split(r"[^a-z0-9äöüß]+", s.lower()) if len(w) > 2}
    return difflib.SequenceMatcher(None, a.lower(), b.lower()).ratio() >= 0.6 or bool(words(a) & words(b))


def find_cases(b20: pd.DataFrame, now: pd.DataFrame, pl20: pd.DataFrame) -> pd.DataFrame:
    """New businesses with their previous use. 'same_entry' marks same-type takeovers of a map entry."""
    old_tree, now_tree = cKDTree(pl20[["x", "y"]].values), cKDTree(now[["x", "y"]].values)
    old_type = dict(zip(b20.key, b20.cat))
    old_cat, old_name = dict(zip(pl20.key, pl20.cat)), dict(zip(pl20.key, pl20.name))
    now_name = dict(zip(now.key, now.name))

    def still_there(i):
        key, name = pl20.key[i], pl20.name[i]
        if key in now_name and (not norm(name) or not norm(now_name[key]) or same_name(name, now_name[key])):
            return True
        return any(same_name(name, now.name[j]) for j in now_tree.query_ball_point((pl20.x[i], pl20.y[i]), 40))
    gone = np.array([not still_there(i) for i in range(len(pl20))])

    rows = []
    for r in now.itertuples():
        if any(same_name(r.name, pl20.name[i]) for i in old_tree.query_ball_point((r.x, r.y), 40)):
            continue                                            # name already within 40 m in 2020
        if r.key in old_type:
            if not norm(r.name) or not norm(old_name[r.key]):
                continue                                        # no name to tell old from new
            if respelled(old_name[r.key], r.name):
                continue                                        # same or respelled name at the same map entry
        if r.key in old_cat:
            prev = old_cat[r.key]
        else:
            idx = [i for i in old_tree.query_ball_point((r.x, r.y), 10) if gone[i]]
            prev = pl20.cat[min(idx, key=lambda i: (pl20.x[i] - r.x) ** 2 + (pl20.y[i] - r.y) ** 2)] if idx else "none"
        rows.append((r.key, r.cat, r.x, r.y, prev, old_type.get(r.key) == r.cat))
    return pd.DataFrame(rows, columns=["key", "cat", "x", "y", "prev", "same_entry"])


def city_cases(src: Path, city: str) -> tuple[pd.DataFrame, list[str]]:
    """Case set (b), all cases including same-type takeovers, on the reference squares, and the learned types."""
    b20 = load_points(src / f"{city}_biz_2020.json", scoring.business_type)
    now = load_points(src / f"{city}_biz_today.json", scoring.business_type)
    pl20 = pd.concat([load_points(src / f"{city}_places_2020.json", prev_cat),
                      load_points(src / f"{city}_biz_2020.json", prev_cat)]).drop_duplicates("key").reset_index(drop=True)
    cases = find_cases(b20, now, pl20)                         # set (b): same-type takeovers are kept
    dist, sq = ds.grid(city)["tree"].query(cases[["x", "y"]].values)
    cases = cases.assign(sq=sq)[dist <= MAX_SQUARE_M]
    types = [t for t in BUSINESS_TYPES if (cases.cat == t).sum() >= MIN_CASES]
    return cases[cases.cat.isin(types)].reset_index(drop=True), types


def features(cases: pd.DataFrame, city: str) -> tuple[np.ndarray, list[str], list[str], float, float]:
    """73 factors per case, as final_landlord_test_v2.features."""
    g = ds.grid(city)["landlord_factors"]
    loc = np.array(g["values"])[cases.sq.values]
    prev_categories = sorted(cases.prev.unique())              # pd.get_dummies order
    found = [ds.building_at(x, y, city) for x, y in zip(cases.x, cases.y)]
    area_median = float(np.nanmedian([b["area"] if b else np.nan for b in found]))
    levels_median = float(np.nanmedian([b["levels"] if b else np.nan for b in found]))
    X = np.array([scoring.landlord_vector(loc[i], cases.prev.iloc[i], prev_categories, found[i], area_median, levels_median)
                  for i in range(len(cases))])
    names = (list(g["names"]) + [f"prev_{c}" for c in prev_categories]
             + ["log_area", "levels", "levels_known"] + [f"kind_{k}" for k in scoring.BUILDING_KINDS])
    return X, names, prev_categories, area_median, levels_median


def main(src: Path, city: str) -> None:
    ds.use_data_dir(ds.DATA_2020_DIR)                          # train on the map of our tests
    cases, types = city_cases(src, city)
    X, names, prev_categories, area_median, levels_median = features(cases, city)
    y = cases.cat.to_numpy(object)
    print(f"{city}: cases {len(cases)}, learned types {len(types)}, factors {X.shape[1]} "
          f"(location {len(ds.grid(city)['landlord_factors']['names'])}, previous use {len(prev_categories)}, building 9)")
    logistic = make_pipeline(StandardScaler(), LogisticRegression(C=0.003, max_iter=3000)).fit(X, y)
    forest = RandomForestClassifier(500, min_samples_leaf=8, max_features=0.3, n_jobs=-1, random_state=0).fit(X, y)
    bundle = {"logistic": logistic, "forest": forest, "types": types, "feature_names": names,
              "prev_categories": prev_categories, "area_median": area_median, "levels_median": levels_median,
              "n_cases": int(len(cases)), "map_date": ds.map_date(city), "sklearn_version": sklearn.__version__}
    path = ds.model_file(city)
    path.parent.mkdir(exist_ok=True)
    joblib.dump(bundle, path, compress=("xz", 6))              # takes 2 minutes, but half as big as zlib
    print(f"saved {path} ({path.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[2] not in CITIES:
        sys.exit(f"usage: python scripts/train_landlord.py <path to Lagecheck_data> {'|'.join(CITIES)}")
    main(Path(sys.argv[1]), sys.argv[2])
