"""Address to coordinates, and address suggestions while typing.

geocode():
1. Saved demo addresses (works offline, used in tests and the prototype).
2. The database cache (db.py), which survives restarts and deploys.
3. The memory cache, then Nominatim (OpenStreetMap). Usage policy: max 1 request
   per second, a real User-Agent, cache every result. Found addresses are saved in
   the database. Results outside the demo area are rejected for now, because there
   is no data there yet.

suggest(): Photon (photon.komoot.io, OpenStreetMap data), limited to the Munich box.
The public Photon server is for the demo only; a real launch needs our own Photon
server or a paid plan. If Photon fails, the saved demo addresses are suggested.
"""
from __future__ import annotations

import json
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

import httpx

from . import db

ADDRESS_FILE = Path(__file__).parent / "demo_data" / "addresses.json"
USER_AGENT = "Lagecheck student project (TH Deggendorf)"
_last_call = 0.0

PHOTON_URL = "https://photon.komoot.io/api/"
MUNICH_BBOX = "11.36,48.06,11.72,48.25"      # west, south, east, north: the Munich box of our data
PHOTON_LIMIT = 6
PHOTON_TIMEOUT_S = 3
MIN_QUERY = 3                                 # shorter queries only search the demo addresses
CACHE_SIZE = 2000
# Photon types that are areas, not a place to score
AREA_TYPES = {"city", "district", "locality", "county", "state", "country", "postcode"}
_suggest_cache: dict[str, list[dict]] = {}


def _plain(text: str) -> str:
    text = text.lower().replace("ß", "ss")
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


def key(text: str) -> str:
    text = _plain(text)
    text = text.replace("strasse", "str").replace("str.", "str")
    text = text.replace("munchen", "").replace("muenchen", "").replace("munich", "")
    return "".join(ch for ch in text if ch.isalnum())


def cache_key(address: str) -> str:
    """key() of the whole address for the database cache. key() drops the word München, but
    Nominatim may find "Hauptstraße 5" in another town than "Hauptstraße 5, München", so
    addresses that name Munich get a mark. "" = nothing to save it under (no Latin letters)."""
    k = key(address)
    munich = any(name in _plain(address) for name in ("munchen", "muenchen", "munich"))
    return k + "@munich" if k and munich else k


@lru_cache
def saved() -> list[dict]:
    return json.loads(ADDRESS_FILE.read_text(encoding="utf-8"))


# ---------- suggestions ----------

def suggest(query: str) -> list[dict]:
    """Up to 6 suggestions: {label, kind, street, housenumber, postcode, lat, lon}.

    kind "address" (street and house number) or "place" (a named place) can be scored
    as they are; kind "street" only completes the street name (no house number yet).
    """
    q = " ".join(query.split())
    if len(q) < MIN_QUERY:
        return demo_suggestions(q)
    k = q.lower()
    if k in _suggest_cache:
        return _suggest_cache[k]
    try:
        out = photon_suggestions(_photon(q))
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return demo_suggestions(q)            # not cached: Photon may work again on the next request
    if len(_suggest_cache) >= CACHE_SIZE:
        _suggest_cache.clear()
    _suggest_cache[k] = out
    return out


def _photon(q: str) -> list[dict]:
    """Photon search inside the Munich box; returns its GeoJSON features."""
    r = httpx.get(PHOTON_URL, params={"q": q, "bbox": MUNICH_BBOX, "lang": "de", "limit": PHOTON_LIMIT},
                  headers={"User-Agent": USER_AGENT}, timeout=PHOTON_TIMEOUT_S)
    r.raise_for_status()
    return r.json()["features"]


def photon_suggestions(features: list[dict]) -> list[dict]:
    """Photon features -> suggestions: only inside Munich, only with street and house number or a
    named place; streets (no house number) are merged into one suggestion per street name."""
    out, labels, streets = [], set(), set()
    for f in features:
        p = f.get("properties", {})
        lon, lat = f["geometry"]["coordinates"]
        if p.get("city") != "München":
            continue
        name, street, number, postcode = p.get("name"), p.get("street"), p.get("housenumber"), p.get("postcode")
        town = f"{postcode} München" if postcode else "München"
        if street and number:
            kind = "address"
            label = ", ".join(([name] if name else []) + [f"{street} {number}", town])
        elif p.get("type") == "street" and name:
            if name in streets:
                continue
            streets.add(name)
            kind, street, postcode, label = "street", name, None, f"{name}, München"
        elif name and p.get("type") not in AREA_TYPES:
            kind, label = "place", f"{name}, {town}"
        else:
            continue
        if label in labels:
            continue
        labels.add(label)
        out.append({"label": label, "kind": kind, "street": street, "housenumber": number if kind == "address" else None,
                    "postcode": postcode, "lat": round(float(lat), 7), "lon": round(float(lon), 7)})
    return out


def demo_suggestions(query: str) -> list[dict]:
    """The saved demo addresses that match the query, in the suggestion format."""
    q = key(query)
    out = []
    for a in saved():
        if q and q not in key(a["address"]):
            continue
        street_number, town = [s.strip() for s in a["address"].split(",", 1)]
        street, number = street_number.rsplit(" ", 1)
        out.append({"label": a["address"], "kind": "address", "street": street, "housenumber": number,
                    "postcode": town.split()[0], "lat": a["lat"], "lon": a["lon"]})
    return out[:PHOTON_LIMIT]


# ---------- address to coordinates ----------


def geocode(address: str) -> dict | None:
    """Return {address, lat, lon} or None."""
    k = key(address.split(",")[0])
    for a in saved():
        if key(a["address"].split(",")[0]) == k:
            return a
    k = cache_key(address)
    found = db.get(k) if k else None
    if found is None:
        found = _nominatim(address)           # from its memory cache if it was asked before
        if found is not None and k:
            db.put(k, address, found)
    return found


@lru_cache(maxsize=2048)
def _nominatim(address: str) -> dict | None:
    global _last_call
    wait = 1.0 - (time.time() - _last_call)
    if wait > 0:
        time.sleep(wait)
    _last_call = time.time()
    try:
        r = httpx.get(
            "https://nominatim.openstreetmap.org/search",
            params={"q": address, "format": "jsonv2", "limit": 1, "countrycodes": "de"},
            headers={"User-Agent": USER_AGENT},
            timeout=10,
        )
        r.raise_for_status()
        hits = r.json()
    except (httpx.HTTPError, ValueError):
        return None
    if not hits:
        return None
    h = hits[0]
    return {"address": h["display_name"], "lat": float(h["lat"]), "lon": float(h["lon"])}
