"""Lagecheck API (FastAPI).

Run locally:  uvicorn app.main:app --reload --port 8000
Docs:         http://localhost:8000/docs
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

from . import scoring
from .data_source import demo_addresses, load_area
from .weights import BUSINESS_TYPES

SOURCES = "© OpenStreetMap contributors, Destatis (Zensus 2022)"
DISCLAIMER = "Estimate based on public data, no guarantee of business success."
RADIUS_M = 500

app = FastAPI(title="Lagecheck API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


def _area_or_404(address: str) -> dict:
    area = load_area(address)
    if area is None:
        raise HTTPException(
            status_code=404,
            detail=f"Address not found. Demo addresses: {', '.join(demo_addresses())}",
        )
    return area


def _kind(category: str, competitor_cats: set[str]) -> str:
    if category in competitor_cats:
        return "competitor"
    if category in ("station", "bus_stop"):
        return "transit"
    return "magnet"


def _score_area(area: dict, business_type: str) -> dict:
    places = scoring.with_distances(area["lat"], area["lon"], area["places"])
    f = scoring.factors(places, area["residents_estimate"], business_type)
    s = scoring.score(f["values"], business_type)
    return {"places": places, "factors": f, "score": s}


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/business-types")
def business_types() -> list[dict]:
    return [{"type": k, "label": v["label"]} for k, v in BUSINESS_TYPES.items()]


@app.get("/score")
def score(address: str = Query(..., min_length=3), type: str = Query(...)) -> dict:
    if type not in BUSINESS_TYPES:
        raise HTTPException(status_code=422, detail=f"Unknown type. Use one of: {', '.join(BUSINESS_TYPES)}")
    area = _area_or_404(address)
    r = _score_area(area, type)
    competitor_cats = set(BUSINESS_TYPES[type]["competitors"])
    shown = [p for p in r["places"] if p.distance_m <= RADIUS_M and
             (p.category in competitor_cats or p.category in scoring.MAGNET_CATEGORIES
              or p.category in ("station", "bus_stop"))]
    return {
        "address": area["address"],
        "lat": area["lat"],
        "lon": area["lon"],
        "type": type,
        "radius_m": RADIUS_M,
        "score": round(r["score"]),
        "verdict": scoring.verdict(r["score"]),
        "factors": {k: round(v) for k, v in r["factors"]["values"].items()},
        "reasons": scoring.reasons(r["factors"], type),
        "places": [
            {"name": p.name, "kind": _kind(p.category, competitor_cats), "category": p.category,
             "lat": p.lat, "lon": p.lon, "distance_m": round(p.distance_m)}
            for p in shown
        ],
        "sources": SOURCES,
        "disclaimer": DISCLAIMER,
    }


@app.get("/match")
def match(address: str = Query(..., min_length=3)) -> dict:
    area = _area_or_404(address)
    ranking = []
    for t, info in BUSINESS_TYPES.items():
        r = _score_area(area, t)
        rs = scoring.reasons(r["factors"], t)
        main = (rs["good"][:1] + rs["risk"][:1])
        ranking.append({
            "type": t,
            "label": info["label"],
            "score": round(r["score"]),
            "verdict": scoring.verdict(r["score"]),
            "main_reason": ". ".join(main),
        })
    ranking.sort(key=lambda x: -x["score"])
    return {"address": area["address"], "lat": area["lat"], "lon": area["lon"], "ranking": ranking}
