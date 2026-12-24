"""Lagecheck API (FastAPI).

Run locally:  uvicorn app.main:app --reload --port 8000
Docs:         http://localhost:8000/docs
"""
from __future__ import annotations

import os
from math import atan2, degrees
from threading import Thread
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import data_source as ds
from . import db, scoring, texts
from .geocode import geocode, suggest
from .weights import BUSINESS_TYPES, FACTORS

# language of the texts in the answer: labels, reasons, tips, notes (texts.py)
Lang = Literal["en", "de"]


def _footer(lang: Lang) -> dict:
    T = texts.TEXTS[lang]
    return {"sources": T["sources"], "disclaimer": T["disclaimer"],
            "note": T["map_date"].format(date=texts.date(ds.map_date(), lang))}


def _reliability_note(t: str, lang: Lang) -> str | None:
    return texts.TEXTS[lang]["low_reliability"] if BUSINESS_TYPES[t]["reliability"] == "low" else None


RADIUS_M = 500
BIN = 2                   # width in points of one bar in the score distribution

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
    db.status()           # creates the cache table if it is missing
    # in the background, so the app answers at once; a /match that comes too early waits for it
    Thread(target=ds.warm_up_match, daemon=True).start()


# ---------- helpers ----------

def _error(status: int, code: str, message: str, **extra) -> HTTPException:
    """Errors have a fixed code the frontend can rely on: {"detail": {"code", "message", ...}}."""
    return HTTPException(status, {"code": code, "message": message, **extra})


def _check_type(t: str) -> None:
    if t not in BUSINESS_TYPES:
        raise _error(422, "unknown_type", f"Unknown type. Use one of: {', '.join(BUSINESS_TYPES)}")


def _locate(address: str, lat: float | None = None, lon: float | None = None) -> dict:
    """The point of an address: lat and lon if sent (a picked suggestion), else geocoded.
    422 invalid_point, 404 not_found or outside, naming the address that failed."""
    if (lat is None) != (lon is None):
        raise _error(422, "invalid_point", "Send both lat and lon, or neither.", address=address)
    if lat is not None:
        loc = {"address": address, "lat": lat, "lon": lon}
    else:
        loc = geocode(address)
    if loc is None:
        raise _error(404, "not_found", "We could not find this address. Check the spelling, or try one of the suggestions.",
                     address=address)
    if not ds.in_area(loc["lat"], loc["lon"]):
        raise _error(404, "outside", "This address is outside our Munich data area for now.", address=address)
    return loc


def _places(places: list[dict]) -> list[dict]:
    return [{"name": p["name"], "kind": p["kind"], "category": p["category"], "type": p["type"],
             "group": scoring.place_group(p["kind"], p["type"]), "lat": p["lat"], "lon": p["lon"],
             "distance_m": round(p["distance_m"]), "walk_min": scoring.walk_min(p["distance_m"])}
            for p in places]


def _result(loc: dict, t: str, lang: Lang) -> dict:
    ev = ds.evaluate(loc["lat"], loc["lon"], t)
    raw = ev["raw"]
    places = _places(ev["places"])
    return {
        "address": loc["address"], "lat": loc["lat"], "lon": loc["lon"], "type": t, "label": texts.label(t, lang),
        "radius_m": RADIUS_M,
        "score": ev["shown_score"],
        "percentile": round(ev["percentile"], 1),
        "verdict": scoring.verdict(ev["score"]),
        "reliability": BUSINESS_TYPES[t]["reliability"],
        "reliability_note": _reliability_note(t, lang),
        "factors": {k: None if ev["values"][k] is None else round(ev["values"][k]) for k in FACTORS},
        "points": scoring.rounded_points(ev["values"], t),
        "counts": {"shops": raw["shops"], "residents": round(raw["residents"]), "magnets": raw["magnets"],
                   "bus_stops": raw["bus_stops"], "stations": sum(1 for p in places if p["category"] == "station"),
                   "competitors": raw["competition"]},
        "reasons": scoring.reasons(raw, ev["values"], t, lang),
        "places": places,
        **_footer(lang),
    }


def _model() -> dict:
    try:
        return ds.landlord_model()
    except ds.NotBuilt:
        raise _error(503, "model_not_built", "model not built yet")


def _direction(dx: float, dy: float) -> str:
    a = (degrees(atan2(dx, dy)) + 360) % 360
    return ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"][int((a + 22.5) // 45) % 8]


# ---------- endpoints ----------

@app.get("/health")
def health() -> dict:
    return {"status": "ok", "db": db.status()}


@app.get("/business-types")
def business_types(lang: Lang = "en") -> list[dict]:
    return [{"type": k, "label": texts.label(k, lang), "reliability": v["reliability"], "reliability_note": _reliability_note(k, lang),
             # the most points each factor can give; they add up to 100
             "weights": {f: round(w * 100) for f, w in v["weights"].items() if w > 0}}
            for k, v in BUSINESS_TYPES.items()]


@app.get("/city")
def city(response: Response, type: str = Query(...)) -> dict:
    """The score of every reference square of Munich for one type, for the city picture on the start page."""
    _check_type(type)
    g = ds.grid()
    response.headers["Cache-Control"] = "public, max-age=3600"      # changes only with new map data
    return {"type": type, "step_m": 200, "lat": [round(float(v), 5) for v in g["lat"]],
            "lon": [round(float(v), 5) for v in g["lon"]], "scores": ds.shown_square_scores(type)}


@app.get("/suggest")
def suggest_addresses(q: str = "") -> list[dict]:
    """Address suggestions while typing (Photon, Munich only; the demo addresses if Photon fails)."""
    return suggest(q)


# lat and lon (optional, both or neither): the point of a picked suggestion, so the address is not looked up again
LAT = Query(None, ge=-90, le=90)
LON = Query(None, ge=-180, le=180)


@app.get("/score")
def score(address: str = Query(..., min_length=3), type: str = Query(...),
          lat: float | None = LAT, lon: float | None = LON, lang: Lang = "en") -> dict:
    _check_type(type)
    bins = [0] * (100 // BIN)                 # how many reference squares score 0-1, 2-3, ... 98-100
    for s in ds.shown_square_scores(type):
        bins[min(s // BIN, len(bins) - 1)] += 1
    return {**_result(_locate(address, lat, lon), type, lang), "distribution": bins}


@app.get("/previous-uses")
def previous_uses(lang: Lang = "en") -> list[dict]:
    """Allowed values for previous_use in /match (the previous uses the model has learned)."""
    cats = _model()["prev_categories"]
    return [{"value": scoring.previous_use_key(c), "label": scoring.previous_use_label(c, lang)} for c in cats]


@app.get("/match")
def match(address: str = Query(..., min_length=3), previous_use: str = Query("none"),
          lat: float | None = LAT, lon: float | None = LON, lang: Lang = "en") -> dict:
    """Empty-store ranking: the learned types ranked by their chance at this spot, plus the rare types."""
    m = _model()
    cats = {scoring.previous_use_key(c): c for c in m["prev_categories"]}
    if previous_use not in cats:
        raise _error(422, "unknown_previous_use", f"Unknown previous_use. Use one of: {', '.join(cats)}")
    loc = _locate(address, lat, lon)
    try:
        res = ds.match(loc["lat"], loc["lon"], cats[previous_use], lang)
    except ds.NotBuilt:
        raise _error(503, "model_not_built", "model not built yet")
    n = len(res["types"])
    area = {t: ds.evaluate(loc["lat"], loc["lon"], t)["shown_score"] for t in BUSINESS_TYPES}
    ranking = []
    for t, chance in zip(res["types"], res["chance"]):
        vs = chance * n                                   # chance / (1 / number of learned types)
        ranking.append({"type": t, "label": texts.label(t, lang), "chance": round(chance, 3),
                        "vs_average": round(vs, 2), "fit": scoring.fit_label(vs), "area_score": area[t],
                        "reasons": res["reasons"][t]})
    ranking.sort(key=lambda r: -r["chance"])
    rare = [{"type": t, "label": texts.label(t, lang), "area_score": area[t], "note": texts.TEXTS[lang]["rare"]}
            for t in BUSINESS_TYPES if t not in res["types"]]
    b = res["building"]
    building = {"area_m2": round(b["area"]) if b else None,
                "levels": None if not b or b["levels"] != b["levels"] else int(b["levels"]),
                "kind": b["kind"] if b else "none"}
    # for the map: shops, magnets and transit around the address; no competitors (no single type here)
    places = _places(ds.area_places(loc["lat"], loc["lon"]))
    count = lambda key, value: sum(1 for p in places if p[key] == value)
    counts = {"shops": count("kind", "shop"), "magnets": count("kind", "magnet"),
              "stations": count("category", "station"), "bus_stops": count("type", "bus_stop"),
              "residents": round(ds.evaluate(loc["lat"], loc["lon"], "cafe")["raw"]["residents"])}
    return {"address": loc["address"], "lat": loc["lat"], "lon": loc["lon"], "previous_use": previous_use,
            "building": building, "counts": counts, "ranking": ranking, "rare": rare, "places": places,
            **_footer(lang)}


class PointIn(BaseModel):
    """An address with the point of a picked suggestion."""
    address: str = Field(..., min_length=3)
    lat: float = Field(..., ge=-90, le=90)
    lon: float = Field(..., ge=-180, le=180)


class CompareIn(BaseModel):
    addresses: list[str | PointIn] = Field(..., min_length=2, max_length=3)
    type: str


@app.post("/compare")
def compare(body: CompareIn, lang: Lang = "en") -> dict:
    """2 or 3 addresses side by side for one business type."""
    _check_type(body.type)
    locs = [_locate(a) if isinstance(a, str) else _locate(a.address, a.lat, a.lon) for a in body.addresses]
    results = [_result(loc, body.type, lang) for loc in locs]
    best = max(results, key=lambda r: r["score"])
    return {"type": body.type, "results": results, "best": best["address"]}


@app.get("/heatmap")
def heatmap(address: str = Query(..., min_length=3), type: str = Query(...),
            radius_m: int = Query(600, ge=200, le=1000), lat: float | None = LAT, lon: float | None = LON) -> dict:
    """Area score of the reference squares (200 m) around the address, to show better spots nearby."""
    _check_type(type)
    loc = _locate(address, lat, lon)
    here = ds.evaluate(loc["lat"], loc["lon"], type)["shown_score"]
    scores = ds.shown_square_scores(type)
    cells = [{"lat": c["lat"], "lon": c["lon"], "dx": c["dx"], "dy": c["dy"], "score": scores[c["index"]]}
             for c in ds.squares_near(loc["lat"], loc["lon"], radius_m)]
    better = None
    if cells:
        best = max(cells, key=lambda c: c["score"])
        if best["score"] >= here + 3:
            dist = round((best["dx"] ** 2 + best["dy"] ** 2) ** 0.5)
            better = {"score": best["score"], "distance_m": dist, "direction": _direction(best["dx"], best["dy"]),
                      "lat": best["lat"], "lon": best["lon"]}
    return {"address": loc["address"], "type": type, "score_here": here, "step_m": 200, "cells": cells, "better": better}
