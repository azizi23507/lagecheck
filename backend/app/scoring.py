"""Lagecheck scoring engine.

Turns the places and residents around an address into five factors (0 to 100),
applies the weights of a business type and returns score, verdict and reasons.

    Score = w1*P + w2*M + w3*T + w4*(100 - C) + w5*L

P residents, M magnets, T transit, C competition, L local context.
"""
from __future__ import annotations

from dataclasses import dataclass
from math import asin, cos, radians, sin, sqrt

from .weights import BUSINESS_TYPES

COMPETITION_RADIUS_M = 300
MAGNET_RADIUS_M = 500
BUS_RADIUS_M = 300
STATION_RADIUS_M = 500

MAGNET_CATEGORIES = {"school", "university", "supermarket", "office"}


def distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great circle distance in metres (haversine)."""
    la1, lo1, la2, lo2 = map(radians, (lat1, lon1, lat2, lon2))
    h = sin((la2 - la1) / 2) ** 2 + cos(la1) * cos(la2) * sin((lo2 - lo1) / 2) ** 2
    return 2 * 6_371_000 * asin(sqrt(h))


def clamp(x: float) -> float:
    return max(0.0, min(100.0, x))


@dataclass
class Place:
    name: str
    category: str
    lat: float
    lon: float
    distance_m: float = 0.0


def with_distances(lat: float, lon: float, places: list[dict]) -> list[Place]:
    out = [Place(p["name"], p["category"], p["lat"], p["lon"]) for p in places]
    for p in out:
        p.distance_m = distance_m(lat, lon, p.lat, p.lon)
    return sorted(out, key=lambda p: p.distance_m)


def within(places: list[Place], categories: set[str], radius: float) -> list[Place]:
    return [p for p in places if p.category in categories and p.distance_m <= radius]


def factors(places: list[Place], residents: float, business_type: str, local: float = 50) -> dict:
    """Five factor values from 0 to 100.

    Scales are simple fixed ranges for the prototype. They will be replaced by
    percentiles compared with all of Munich once the data is in PostGIS.
    """
    competitor_cats = set(BUSINESS_TYPES[business_type]["competitors"])
    competitors = within(places, competitor_cats, COMPETITION_RADIUS_M)
    magnets = within(places, MAGNET_CATEGORIES, MAGNET_RADIUS_M)
    stations = within(places, {"station"}, STATION_RADIUS_M)
    bus = within(places, {"bus_stop"}, BUS_RADIUS_M)

    P = clamp(residents / 15_000 * 100)                 # 15,000 residents in 500 m = 100
    M = clamp(len(magnets) / 20 * 100)                  # 20 magnets in 500 m = 100
    station_score = clamp(100 - (stations[0].distance_m - 100) / 5) if stations else 0  # 100 m = 100, 600 m = 0
    T = 0.6 * station_score + 0.4 * clamp(len(bus) / 5 * 100)  # 5 bus stops in 300 m = 100
    C = clamp(len(competitors) * 10)                    # 10 competitors in 300 m = 100
    L = clamp(local)                                    # no city data yet: neutral

    return {
        "values": {"residents": P, "magnets": M, "transit": T, "competition": C, "local": L},
        "competitors": competitors,
        "magnets": magnets,
        "stations": stations,
        "bus": bus,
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
    if s >= 70:
        return "good"
    if s >= 50:
        return "average"
    return "risky"


def reasons(f: dict, business_type: str) -> dict:
    """Plain language reasons built from fixed rules over the numbers."""
    v = f["values"]
    label = BUSINESS_TYPES[business_type]["label_plural"]
    good, risk = [], []
    if f["stations"]:
        s = f["stations"][0]
        msg = f"{s.name} is {round(s.distance_m)} m away"
        (good if v["transit"] >= 75 else risk if v["transit"] < 40 else good).append(msg)
    if f["bus"]:
        good.append(f"{len(f['bus'])} bus stops within {BUS_RADIUS_M} m")
    if v["magnets"] >= 75:
        good.append(f"{len(f['magnets'])} places that bring people within {MAGNET_RADIUS_M} m")
    elif v["magnets"] < 40:
        risk.append(f"Only {len(f['magnets'])} places that bring people within {MAGNET_RADIUS_M} m")
    if v["residents"] >= 75:
        good.append("Many residents nearby")
    elif v["residents"] < 40:
        risk.append("Few residents nearby")
    n = len(f["competitors"])
    close = sum(1 for p in f["competitors"] if p.distance_m < 100)
    if v["competition"] >= 60:
        extra = f", {close} of them closer than 100 m" if close else ""
        risk.append(f"{n} {label} within {COMPETITION_RADIUS_M} m{extra}")
    elif n <= 2:
        good.append(f"Only {n} {label} within {COMPETITION_RADIUS_M} m")
    tip = BUSINESS_TYPES[business_type]["tip"] if v["competition"] >= 60 else None
    return {"good": good, "risk": risk, "tip": tip}
