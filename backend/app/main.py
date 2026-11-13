"""Lagecheck API (FastAPI).

Run locally:  uvicorn app.main:app --reload --port 8000
Docs:         http://localhost:8000/docs
"""
from __future__ import annotations

import os

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import data_source as ds
from . import scoring
from .geocode import geocode, suggest
from .weights import BUSINESS_TYPES

SOURCES = "© OpenStreetMap contributors, Destatis (Zensus 2022)"
DISCLAIMER = "Estimate based on public data, no guarantee of business success."
NOTE = "Prototype: demo area Munich Schwabing. Residents are an estimate until the Zensus grid is loaded."
RADIUS_M = 500

app = FastAPI(title="Lagecheck API", version="0.2.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "http://localhost:5173").split(","),
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _warm() -> None:
    ds.warm_up()


# ---------- helpers ----------

def _check_type(t: str) -> None:
    if t not in BUSINESS_TYPES:
        raise HTTPException(422, f"Unknown type. Use one of: {', '.join(BUSINESS_TYPES)}")


def _locate(address: str) -> dict:
    loc = geocode(address)
    if loc is None:
        raise HTTPException(404, "We could not find this address. Check the spelling, or try one of the suggestions.")
    if not ds.in_area(loc["lat"], loc["lon"]):
        raise HTTPException(404, "This address is outside our demo area (Munich Schwabing) for now.")
    return loc


def _kind(category: str, competitor_cats: set[str]) -> str:
    if category in competitor_cats:
        return "competitor"
    if category in ("station", "bus_stop"):
        return "transit"
    if category in scoring.MAGNET_CATEGORIES:
        return "magnet"
    return "other"


def _result(loc: dict, t: str) -> dict:
    ev = ds.evaluate(loc["lat"], loc["lon"], t)
    competitor_cats = set(BUSINESS_TYPES[t]["competitors"])
    places = []
    for p in ev["places"]:
        k = _kind(p.category, competitor_cats)
        if k == "other" or p.distance_m > RADIUS_M + 100:
            continue
        places.append({"name": p.name, "kind": k, "category": p.category, "lat": p.lat, "lon": p.lon,
                       "distance_m": round(p.distance_m), "walk_min": scoring.walk_min(p.distance_m)})
    return {
        "address": loc["address"], "lat": loc["lat"], "lon": loc["lon"], "type": t, "label": BUSINESS_TYPES[t]["label"],
        "radius_m": RADIUS_M,
        "score": round(ev["score"]),
        "verdict": scoring.verdict(ev["score"]),
        "factors": {k: round(v) for k, v in ev["values"].items()},
        "counts": {"magnets": ev["raw"]["magnets"], "competitors": ev["raw"]["competition"],
                   "bus_stops": len(ev["raw"]["lists"]["bus"]), "stations": len(ev["raw"]["lists"]["stations"])},
        "reasons": scoring.reasons(ev["raw"], ev["values"], t),
        "places": places,
        "sources": SOURCES, "disclaimer": DISCLAIMER, "note": NOTE,
    }


# ---------- endpoints ----------

@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.get("/business-types")
def business_types() -> list[dict]:
    return [{"type": k, "label": v["label"]} for k, v in BUSINESS_TYPES.items()]


@app.get("/suggest")
def suggest_addresses(q: str = "") -> list[dict]:
    """Address suggestions while typing (prototype: saved demo addresses)."""
    return suggest(q)


@app.get("/score")
def score(address: str = Query(..., min_length=3), type: str = Query(...)) -> dict:
    _check_type(type)
    return _result(_locate(address), type)


@app.get("/match")
def match(address: str = Query(..., min_length=3)) -> dict:
    """Rank all business types for an empty shop."""
    loc = _locate(address)
    ranking = []
    for t, info in BUSINESS_TYPES.items():
        r = _result(loc, t)
        main = r["reasons"]["good"][:1] + r["reasons"]["risk"][:1]
        ranking.append({"type": t, "label": info["label"], "score": r["score"], "verdict": r["verdict"],
                        "main_reason": ". ".join(main)})
    ranking.sort(key=lambda x: -x["score"])
    return {"address": loc["address"], "lat": loc["lat"], "lon": loc["lon"], "ranking": ranking}


class CompareIn(BaseModel):
    addresses: list[str] = Field(..., min_length=2, max_length=3)
    type: str


@app.post("/compare")
def compare(body: CompareIn) -> dict:
    """2 or 3 addresses side by side for one business type."""
    _check_type(body.type)
    results = [_result(_locate(a), body.type) for a in body.addresses]
    best = max(results, key=lambda r: r["score"])
    return {"type": body.type, "results": results, "best": best["address"]}


@app.get("/heatmap")
def heatmap(address: str = Query(..., min_length=3), type: str = Query(...),
            radius_m: int = Query(400, ge=100, le=600), step_m: int = Query(50, ge=25, le=200)) -> dict:
    """Score on a grid around the address, to show better spots nearby."""
    _check_type(type)
    loc = _locate(address)
    here = round(ds.evaluate(loc["lat"], loc["lon"], type)["score"])
    cells = []
    for dy in range(-radius_m, radius_m + 1, step_m):
        for dx in range(-radius_m, radius_m + 1, step_m):
            if dx * dx + dy * dy > radius_m * radius_m:
                continue
            lat = loc["lat"] + dy / ds.M_PER_DEG_LAT
            lon = loc["lon"] + dx / ds.M_PER_DEG_LON
            if not ds.near_building(lat, lon):
                continue
            cells.append({"lat": lat, "lon": lon, "dx": dx, "dy": dy,
                          "score": round(ds.evaluate(lat, lon, type)["score"])})
    best = max(cells, key=lambda c: c["score"])
    better = None
    if best["score"] >= here + 3:
        dist = round((best["dx"] ** 2 + best["dy"] ** 2) ** 0.5)
        better = {"score": best["score"], "distance_m": dist, "direction": _direction(best["dx"], best["dy"]),
                  "lat": best["lat"], "lon": best["lon"]}
    return {"address": loc["address"], "type": type, "score_here": here, "step_m": step_m, "cells": cells, "better": better}


def _direction(dx: float, dy: float) -> str:
    from math import atan2, degrees
    a = (degrees(atan2(dx, dy)) + 360) % 360
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][int((a + 22.5) // 45) % 8]
