"""Lagecheck scoring engine.

Turns the places and residents around a point into five factors (0 to 100),
applies the weights of a business type and returns score and reasons.

    Score = w1*P + w2*M + w3*T + w4*(100 - C) + w5*L

P residents, M magnets, T transit, C competition, L local context.

Factors are percentiles: a value of 80 means the point is better (or, for
competition, more crowded) than 80 % of reference points in the same area.
"""
from __future__ import annotations

from bisect import bisect_left, bisect_right
from dataclasses import dataclass
from math import asin, cos, pi, radians, sin, sqrt

from .weights import BUSINESS_TYPES

COMPETITION_RADIUS_M = 300
MAGNET_RADIUS_M = 500
BUS_RADIUS_M = 300
STATION_RADIUS_M = 600
RESIDENT_RADIUS_M = 500
WALK_M_PER_MIN = 80

MAGNET_CATEGORIES = {"school", "university", "supermarket", "office"}


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great circle distance in metres (haversine)."""
    la1, lo1, la2, lo2 = map(radians, (lat1, lon1, lat2, lon2))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6_371_000 * asin(sqrt(h))


def walk_min(metres: float) -> int:
    return max(1, round(metres / WALK_M_PER_MIN))


def clamp(x: float) -> float:
    return max(0.0, min(100.0, x))


@dataclass
class Place:
    name: str
    category: str
    lat: float
    lon: float
    distance_m: float = 0.0


def with_distances(lat: float, lon: float, places: list[dict], max_m: float = 800) -> list[Place]:
    out = []
    for p in places:
        d = distance_m(lat, lon, p["lat"], p["lon"])
        if d <= max_m:
            out.append(Place(p["name"], p["category"], p["lat"], p["lon"], d))
    return sorted(out, key=lambda p: p.distance_m)


def within(places: list[Place], categories: set[str], radius: float) -> list[Place]:
    return [p for p in places if p.category in categories and p.distance_m <= radius]


def raw_metrics(places: list[Place], residents_per_ha: float, business_type: str) -> dict:
    """Raw counts around a point, before they are compared with the area."""
    competitor_cats = set(BUSINESS_TYPES[business_type]["competitors"])
    competitors = within(places, competitor_cats, COMPETITION_RADIUS_M)
    magnets = within(places, MAGNET_CATEGORIES, MAGNET_RADIUS_M)
    stations = within(places, {"station"}, STATION_RADIUS_M)
    bus = within(places, {"bus_stop"}, BUS_RADIUS_M)
    # transit: nearest station (100 m = best, 600 m = nothing) plus bus stops
    station_part = clamp(100 - (stations[0].distance_m - 100) / 5) if stations else 0
    transit = 0.6 * station_part + 0.4 * clamp(len(bus) / 5 * 100)
    residents = residents_per_ha * pi * (RESIDENT_RADIUS_M / 100) ** 2
    return {
        "residents": residents,
        "magnets": len(magnets),
        "transit": transit,
        "competition": len(competitors),
        "lists": {"competitors": competitors, "magnets": magnets, "stations": stations, "bus": bus},
    }


def percentile(sorted_values: list[float], x: float) -> float:
    """Share of reference values below x (ties count half), 0 to 100."""
    if not sorted_values:
        return 50.0
    lo = bisect_left(sorted_values, x)
    hi = bisect_right(sorted_values, x)
    return 100.0 * (lo + 0.5 * (hi - lo)) / len(sorted_values)


def factors(raw: dict, reference: dict, local: float = 50) -> dict:
    """Turn raw counts into five factors from 0 to 100.

    reference: sorted raw values of the same business type at reference
    points in the area (see data_source.reference()).
    Residents use a fixed scale for now, because the resident estimate is the
    same density everywhere until the Zensus grid is loaded.
    """
    return {
        "residents": clamp(raw["residents"] / 15_000 * 100),
        "magnets": percentile(reference["magnets"], raw["magnets"]),
        "transit": percentile(reference["transit"], raw["transit"]),
        "competition": percentile(reference["competition"], raw["competition"]),
        "local": clamp(local),
    }


def score(values: dict, business_type: str) -> float:
    w = BUSINESS_TYPES[business_type]["weights"]
    return (
        w["residents"] * values["residents"]
        + w["magnets"] * values["magnets"]
        + w["transit"] * values["transit"]
        + w["competition"] * (100 - values["competition"])
        + w["local"] * values["local"]
    )


def verdict(s: float) -> str:
    """Kept for the API (filters, ranking). The frontend shows the number only."""
    if s >= 70:
        return "good"
    if s >= 50:
        return "average"
    return "risky"


def reasons(raw: dict, values: dict, business_type: str) -> dict:
    """Plain language reasons built from fixed rules over the numbers."""
    lists = raw["lists"]
    label = BUSINESS_TYPES[business_type]["label_plural"]
    good, risk = [], []

    if lists["stations"]:
        s = lists["stations"][0]
        msg = f"U-Bahn {s.name} is a {walk_min(s.distance_m)} min walk ({round(s.distance_m)} m)"
        (good if values["transit"] >= 50 else risk).append(msg)
    else:
        risk.append(f"No U-Bahn station within {STATION_RADIUS_M} m")
    if lists["bus"]:
        good.append(f"{len(lists['bus'])} bus stops within {BUS_RADIUS_M} m")

    n_mag = len(lists["magnets"])
    if values["magnets"] >= 60:
        good.append(f"{n_mag} schools, universities and supermarkets within {MAGNET_RADIUS_M} m")
    elif values["magnets"] < 35:
        risk.append(f"Only {n_mag} schools, universities and supermarkets within {MAGNET_RADIUS_M} m")

    if values["residents"] >= 75:
        good.append("Many residents nearby")
    elif values["residents"] < 40:
        risk.append("Few residents nearby")

    n = len(lists["competitors"])
    close = sum(1 for p in lists["competitors"] if p.distance_m < 100)
    if values["competition"] >= 60:
        extra = f", {close} of them closer than 100 m" if close else ""
        risk.append(f"{n} {label} within {COMPETITION_RADIUS_M} m{extra}")
    elif values["competition"] <= 35:
        good.append(f"Only {n} {label} within {COMPETITION_RADIUS_M} m")

    tip = BUSINESS_TYPES[business_type]["tip"] if values["competition"] >= 60 else None
    return {"good": good, "risk": risk, "tip": tip}
