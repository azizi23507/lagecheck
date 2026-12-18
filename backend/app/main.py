"""Lagecheck API (FastAPI).

Run locally:  uvicorn app.main:app --reload --port 8000
Docs:         http://localhost:8000/docs
"""
from __future__ import annotations

import os
from math import atan2, degrees

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import data_source as ds
from . import scoring
from .geocode import geocode, suggest
from .weights import BUSINESS_TYPES, FACTORS

SOURCES = "© OpenStreetMap contributors, Destatis (Zensus 2022)"
DISCLAIMER = "Estimate based on public data, no guarantee of business success."
NOTE = f"Map data as of {ds.MAP_DATE}."
RADIUS_M = 500

app = FastAPI(title="Lagecheck API", version="0.3.0")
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
        raise HTTPException(404, "This address is outside our Munich data area for now.")
    return loc


def _result(loc: dict, t: str) -> dict:
    ev = ds.evaluate(loc["lat"], loc["lon"], t)
    raw = ev["raw"]
    places = [{"name": p["name"], "kind": p["kind"], "category": p["category"], "lat": p["lat"], "lon": p["lon"],
               "distance_m": round(p["distance_m"]), "walk_min": scoring.walk_min(p["distance_m"])}
              for p in ev["places"]]
    return {
        "address": loc["address"], "lat": loc["lat"], "lon": loc["lon"], "type": t, "label": BUSINESS_TYPES[t]["label"],
        "radius_m": RADIUS_M,
        "score": round(ev["score"]),
        "verdict": scoring.verdict(ev["score"]),
        "factors": {k: None if ev["values"][k] is None else round(ev["values"][k]) for k in FACTORS},
        "points": {k: round(v, 1) for k, v in ev["points"].items()},
        "counts": {"shops": raw["shops"], "residents": round(raw["residents"]), "magnets": raw["magnets"],
                   "bus_stops": raw["bus_stops"], "stations": sum(1 for p in places if p["category"] == "station"),
                   "competitors": raw["competition"]},
        "reasons": scoring.reasons(raw, ev["values"], t),
        "places": places,
        "sources": SOURCES, "disclaimer": DISCLAIMER, "note": NOTE,
    }


def _direction(dx: float, dy: float) -> str:
    a = (degrees(atan2(dx, dy)) + 360) % 360
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][int((a + 22.5) // 45) % 8]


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
            radius_m: int = Query(600, ge=200, le=1000)) -> dict:
    """Area score of the reference squares (200 m) around the address, to show better spots nearby."""
    _check_type(type)
    loc = _locate(address)
    here = round(ds.evaluate(loc["lat"], loc["lon"], type)["score"])
    scores = ds.square_scores(type)
    cells = [{"lat": c["lat"], "lon": c["lon"], "dx": c["dx"], "dy": c["dy"], "score": round(float(scores[c["index"]]))}
             for c in ds.squares_near(loc["lat"], loc["lon"], radius_m)]
    better = None
    if cells:
        best = max(cells, key=lambda c: c["score"])
        if best["score"] >= here + 3:
            dist = round((best["dx"] ** 2 + best["dy"] ** 2) ** 0.5)
            better = {"score": best["score"], "distance_m": dist, "direction": _direction(best["dx"], best["dy"]),
                      "lat": best["lat"], "lon": best["lon"]}
    return {"address": loc["address"], "type": type, "score_here": here, "step_m": 200, "cells": cells, "better": better}
