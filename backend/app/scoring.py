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
    return sum(points(values, business).values())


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
