"""Lagecheck scoring engine: pure functions, no data loading.

Service 1, the area score for one business type:

    Score = 100 * (wR*R + wP*P + wM*M + wT*T + wD*(1 - D))      (+ wL*L, weight 0 for now)

Each factor is a percentile from 0 to 1 against all Munich reference squares
(200 m grid, ties count half). In the API the factors are shown from 0 to 100.

    R  shops and gastronomy within 200 m, without the same type
    P  residents within 500 m (Zensus 2022, 100 m grid)
    M  schools, universities, supermarkets and offices within 500 m
    T  rail stations within 600 m and bus stops within 300 m
    D  same type within 300 m (high = many competitors, counts as a minus)

Ported from the test scripts location_test.py, model_analysis.py and
fit_all_types.py (same radii, OSM tags and percentile rule).
"""
from __future__ import annotations

import math
from bisect import bisect_left, bisect_right

from .weights import BUSINESS_TYPES, FACTORS

SHOP_RADIUS_M = 200
RESIDENT_RADIUS_M = 500
MAGNET_RADIUS_M = 500
STATION_RADIUS_M = 600
BUS_RADIUS_M = 300
COMPETITION_RADIUS_M = 300
WALK_M_PER_MIN = 80

GASTRO = ("restaurant", "cafe", "fast_food", "bar", "pub", "ice_cream")


# ---------- OpenStreetMap tags (as in location_test.py and landlord_test.py) ----------

def business_type(tags: dict) -> str | None:
    """One of the 22 business types, or None."""
    for t, info in BUSINESS_TYPES.items():
        k, v = info["osm"]
        if tags.get(k) == v:
            return t
    return None


def place_category(tags: dict) -> str | None:
    """'shop' for shops and gastronomy (the R count); parking and tourism are not used."""
    if tags.get("amenity") == "parking":
        return "parking"
    if "tourism" in tags:
        return "tourism"
    if "shop" in tags or tags.get("amenity") in GASTRO:
        return "shop"
    return None


def context_category(tags: dict) -> str | None:
    if tags.get("railway") == "station":
        return "station"
    if tags.get("highway") == "bus_stop":
        return "bus_stop"
    if tags.get("amenity") in ("school", "university") or tags.get("shop") == "supermarket" or "office" in tags:
        return "magnet"
    return None


def place_type(tags: dict, category: str) -> str:
    """The type of a place on the map (its icon): one of the 22 business types; school, university,
    supermarket or office for magnets; ubahn, sbahn or bus_stop; else the OSM shop or amenity value.
    Rail stations: U-Bahn if tagged as subway, else S-Bahn (in Munich every other station is an S-Bahn stop)."""
    if category == "station":
        return "ubahn" if tags.get("station") == "subway" or tags.get("subway") == "yes" else "sbahn"
    if category == "bus_stop":
        return category
    if category == "magnet":
        if tags.get("amenity") in ("school", "university"):
            return tags["amenity"]
        return "supermarket" if tags.get("shop") == "supermarket" else "office"
    return business_type(tags) or tags.get("shop") or tags.get("amenity") or ""


def place_group(kind: str, type_: str) -> str:
    """Colour group on the map: food (places to eat and drink), shop (other shops and services), magnet, transit."""
    if kind in ("magnet", "transit"):
        return kind
    return "food" if type_ in GASTRO else "shop"


def counted_as_shop(business: str) -> bool:
    """Is this type part of the shop count? (pharmacy is not: amenity=pharmacy)"""
    k, v = BUSINESS_TYPES[business]["osm"]
    return place_category({k: v}) == "shop"


# ---------- raw values ----------

def shops_value(n_shops: int, n_same_200: int, business: str) -> int:
    """R: shops and gastronomy within 200 m, minus the same type if that type is in the shop count."""
    same = n_same_200 if counted_as_shop(business) else 0
    return max(n_shops - same, 0)


def transit_value(station_m: float | None, n_bus: int) -> float:
    """T: nearest rail station (100 m or closer = 100, 600 m or more = 0) and bus stops within 300 m."""
    station = 0.0
    if station_m is not None and station_m < STATION_RADIUS_M:
        station = min(100.0, max(0.0, 100 - (station_m - 100) / 5))
    return 0.6 * station + 0.4 * min(100.0, max(0.0, n_bus / 5 * 100))


def percentile(sorted_values, x: float) -> float:
    """Share of reference values below x (ties count half), from 0 to 100."""
    if len(sorted_values) == 0:
        return 50.0
    lo = bisect_left(sorted_values, x)
    hi = bisect_right(sorted_values, x)
    return 100.0 * (lo + 0.5 * (hi - lo)) / len(sorted_values)


def factor_values(raw: dict, reference: dict) -> dict:
    """Raw values -> factors from 0 to 100. reference: sorted raw values at the reference squares."""
    values = {k: percentile(reference[k], raw[k]) for k in ("shops", "residents", "magnets", "transit", "competition")}
    values["local"] = None          # not loaded yet, weight 0
    return values


# ---------- score ----------

def points(values: dict, business: str) -> dict:
    """What each factor adds to the score. Competition adds w * (100 - D)."""
    w = BUSINESS_TYPES[business]["weights"]
    out = {}
    for k in FACTORS:
        if values.get(k) is None:
            continue
        v = 100 - values[k] if k == "competition" else values[k]
        out[k] = w[k] * v
    return out


def score(values: dict, business: str) -> float:
    """The exact score (used for percentiles and comparisons)."""
    return sum(points(values, business).values())


def rounded_points(values: dict, business: str) -> dict:
    """Points as the API shows them, rounded to 0.1."""
    return {k: round(v, 1) for k, v in points(values, business).items()}


def shown_score(values: dict, business: str) -> int:
    """The score the API shows: the rounded sum of the shown points, so the parts add up to it."""
    return round(sum(rounded_points(values, business).values()))


def verdict(s: float) -> str:
    """Kept for the API (filters, ranking). The frontend shows the number only."""
    if s >= 70:
        return "good"
    if s >= 50:
        return "average"
    return "risky"


def walk_min(metres: float) -> int:
    return max(1, round(metres / WALK_M_PER_MIN))


# ---------- reasons ----------

def _factor_text(k: str, raw: dict, business: str) -> str:
    plural = BUSINESS_TYPES[business]["label_plural"]
    if k == "shops":
        return f"{raw['shops']} shops and restaurants within {SHOP_RADIUS_M} m"
    if k == "residents":
        return f"About {round(raw['residents'], -2):,.0f} residents within {RESIDENT_RADIUS_M} m"
    if k == "magnets":
        return f"{raw['magnets']} schools, universities, supermarkets and offices within {MAGNET_RADIUS_M} m"
    if k == "transit":
        bus = f"{raw['bus_stops']} bus stops within {BUS_RADIUS_M} m"
        s = raw.get("nearest_station")
        if s is None:
            return f"No rail station within {STATION_RADIUS_M} m, {bus}"
        return f"Station {s['name']} is a {walk_min(s['distance_m'])} min walk ({round(s['distance_m'])} m), {bus}"
    if k == "competition":
        n, close = raw["competition"], raw["competitors_within_100m"]
        extra = f", {close} of them closer than 100 m" if close else ""
        return f"{n} {plural} within {COMPETITION_RADIUS_M} m{extra}"
    raise KeyError(k)


def reasons(raw: dict, values: dict, business: str) -> dict:
    """good: the factors with the most points (and at least average). risk: weak factors, most important first."""
    w = BUSINESS_TYPES[business]["weights"]
    pts = points(values, business)

    def strength(k):                 # 0 to 100, high is good for the business
        return 100 - values[k] if k == "competition" else values[k]

    ranked = sorted(pts, key=lambda k: -pts[k])
    good = [f"{_factor_text(k, raw, business)} (+{round(pts[k])} points)"
            for k in ranked if strength(k) >= 50][:3]
    weak = sorted((k for k in pts if w[k] > 0 and strength(k) < 35), key=lambda k: -w[k])
    risk = [_factor_text(k, raw, business) for k in weak]
    tip = BUSINESS_TYPES[business]["tip"] if values["competition"] >= 60 else None
    return {"good": good, "risk": risk, "tip": tip}


# ---------- service 2: empty-shop ranking (final_landlord_test_v2.py) ----------

BUILDING_KINDS = ["residential", "commercial", "industrial", "public", "other", "none"]
FIT_LEVELS = [(2.5, "strong"), (1.5, "good"), (0.75, "medium")]
GROUP_LABELS = {"fashion": "fashion shops", "daily food": "daily food shops", "beauty": "beauty and hair shops",
                "nightlife": "bars and pubs", "gastro": "cafés and restaurants", "services": "service shops",
                "culture": "book and culture shops", "cars": "car shops", "vacant": "vacant shops"}
PART_LABELS = {"uni": "university buildings", "school": "schools", "office": "offices", "station": "rail stations"}


def previous_use_key(category: str) -> str:
    """'vacant shop' -> 'vacant_shop' (the value used in the API)."""
    return category.replace(" ", "_")


def previous_use_label(category: str) -> str:
    if category in BUSINESS_TYPES:
        return BUSINESS_TYPES[category]["label"]
    return {"none": "No known previous use", "vacant shop": "Vacant shop", "other shop": "Other shop",
            "other gastro": "Other gastronomy"}.get(category, category)


def fit_label(vs_average: float) -> str:
    """strong >= 2.5x the average chance, good >= 1.5x, medium >= 0.75x, else weak."""
    for limit, label in FIT_LEVELS:
        if vs_average >= limit:
            return label
    return "weak"


def building_factors(building: dict | None, area_median: float, levels_median: float) -> list[float]:
    """log area, floors, floors known, kind (6 dummies). Missing values get the median of the training cases."""
    area = building["area"] if building else None
    levels = building["levels"] if building else None
    known = levels is not None and levels == levels          # NaN check
    kind = building["kind"] if building else "none"
    return ([math.log(area if area is not None else area_median),
             levels if known else levels_median, float(known)]
            + [float(kind == k) for k in BUILDING_KINDS])


def landlord_vector(location: list[float], previous_use: str, prev_categories: list[str],
                    building: dict | None, area_median: float, levels_median: float) -> list[float]:
    """The 73 factors in the order of the test script: location (39), previous use (25), building (9)."""
    return (list(location) + [float(previous_use == c) for c in prev_categories]
            + building_factors(building, area_median, levels_median))


def factor_reason(name: str, z: float) -> str | None:
    """Plain text for one factor of service 2, or None if the factor is not used as a reason.

    Used: residents, magnets, transit, shops within 200 m, the 9 shop-mix groups,
    university/school/office/station within 500 m, previous use, building kind and size.
    Not used: each of the 22 types within 300 m, floors.
    Only values above the Munich average (z > 0) are reasons, so a reason is always
    "Many ...", a previous use or a building, never "Few ..." (negative weight x low value).
    """
    if z <= 0:
        return None
    if name == "P":
        return "Many residents nearby"
    if name == "M":
        return "Many schools, universities, supermarkets and offices nearby"
    if name == "T":
        return "Good public transport"
    if name == "R":
        return "Many shops and restaurants within 200 m"
    if name.startswith("mix_"):
        return f"Many {GROUP_LABELS[name[4:]]} within 200 m"
    if name.startswith("near_"):
        return f"Many {PART_LABELS[name[5:]]} within 500 m"
    if name.startswith("prev_"):
        c = name[5:]
        return f"Previous use: {previous_use_label(c)}" if c != "none" else None
    if name == "log_area":
        return "Large building"
    if name.startswith("kind_"):
        k = name[5:]
        return f"{k.capitalize()} building" if k not in ("other", "none") else None
    return None


def main_reasons(names: list[str], contributions, z, n: int = 3) -> list[str]:
    """Up to n understandable factors with the largest positive weight x value in the logistic
    regression, i.e. the factors that push this type up the most."""
    out = []
    for i in sorted(range(len(names)), key=lambda i: -contributions[i]):
        if contributions[i] <= 0 or len(out) == n:
            break                                       # only factors that push the type up
        text = factor_reason(names[i], z[i])
        if text and text not in out:
            out.append(text)
    return out
