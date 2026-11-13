"""Where the data around a point comes from.

Prototype: one saved demo area (Munich Schwabing, about 3 x 3 km) in
demo_data/schwabing.json with all relevant OpenStreetMap places and building
centroids. No internet needed.

Next step: replace these functions with spatial queries on PostGIS
(OpenStreetMap, Zensus 2022 grid, GTFS), keeping the same return formats.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

from . import scoring
from .weights import BUSINESS_TYPES

DEMO_FILE = Path(__file__).parent / "demo_data" / "schwabing.json"
REFERENCE_STEP_M = 100     # grid spacing for the reference points
REFERENCE_MARGIN_M = 600   # keep reference points away from the edge of the data
M_PER_DEG_LAT = 111_320
M_PER_DEG_LON = 74_300     # at about 48.15 degrees north


@lru_cache
def region() -> dict:
    return json.loads(DEMO_FILE.read_text(encoding="utf-8"))


def in_area(lat: float, lon: float, margin_m: float = REFERENCE_MARGIN_M) -> bool:
    w, s, e, n = region()["bbox"]
    return (s + margin_m / M_PER_DEG_LAT <= lat <= n - margin_m / M_PER_DEG_LAT
            and w + margin_m / M_PER_DEG_LON <= lon <= e - margin_m / M_PER_DEG_LON)


def places_near(lat: float, lon: float) -> list[scoring.Place]:
    return scoring.with_distances(lat, lon, region()["places"])


def near_building(lat: float, lon: float, metres: float = 40) -> bool:
    """True if a building centroid is within about 40 m (so parks and squares don't count)."""
    dlat, dlon = metres / M_PER_DEG_LAT, metres / M_PER_DEG_LON
    return any(abs(b[0] - lat) < dlat and abs(b[1] - lon) < dlon for b in region()["buildings"])


@lru_cache
def reference_points() -> list[tuple[float, float]]:
    """Grid points inside the area that are near buildings (so parks don't count)."""
    w, s, e, n = region()["bbox"]
    dlat = REFERENCE_STEP_M / M_PER_DEG_LAT
    dlon = REFERENCE_STEP_M / M_PER_DEG_LON
    pts = []
    lat = s
    while lat <= n:
        lon = w
        while lon <= e:
            if in_area(lat, lon):
                if near_building(lat, lon):
                    pts.append((lat, lon))
            lon += dlon
        lat += dlat
    return pts


@lru_cache
def reference(business_type: str) -> dict:
    """Sorted raw values at all reference points, per business type."""
    vals = {"magnets": [], "transit": [], "competition": []}
    rph = region()["residents_per_ha"]
    for lat, lon in reference_points():
        raw = scoring.raw_metrics(places_near(lat, lon), rph, business_type)
        for k in vals:
            vals[k].append(raw[k])
    return {k: sorted(v) for k, v in vals.items()}


def evaluate(lat: float, lon: float, business_type: str) -> dict:
    """Everything the API needs for one point and one business type."""
    places = places_near(lat, lon)
    raw = scoring.raw_metrics(places, region()["residents_per_ha"], business_type)
    values = scoring.factors(raw, reference(business_type))
    return {"places": places, "raw": raw, "values": values, "score": scoring.score(values, business_type)}


def warm_up() -> None:
    for t in BUSINESS_TYPES:
        reference(t)
