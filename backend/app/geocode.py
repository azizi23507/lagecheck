"""Address to coordinates, and address suggestions while typing.

geocode():
1. Saved demo addresses (works offline, used in tests and the prototype).
2. The database cache (db.py), which survives restarts and deploys.
3. The memory cache, then Nominatim (OpenStreetMap). Usage policy: max 1 request
   per second, a real User-Agent, cache every result. Found addresses are saved in
   the database. Results outside our cities are rejected for now, because there
   is no data there yet.
An address without a town is looked up in the chosen city; a town in the address comes first.

suggest(): Photon (photon.komoot.io, OpenStreetMap data), limited to the box of the city.
The public Photon server is for the demo only; a real launch needs our own Photon
server or a paid plan. If Photon fails, the saved demo addresses are suggested.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

import httpx

from . import db
from .cities import CITIES, DEFAULT

ADDRESS_FILE = Path(__file__).parent / "demo_data" / "addresses.json"
USER_AGENT = "Lagecheck student project (TH Deggendorf)"
_last_call = 0.0

PHOTON_URL = "https://photon.komoot.io/api/"
PHOTON_LIMIT = 6
PHOTON_TIMEOUT_S = 3
MIN_QUERY = 3                                 # shorter queries only search the demo addresses
CACHE_SIZE = 2000
# Photon types that are areas, not a place to score
AREA_TYPES = {"city", "district", "locality", "county", "state", "country", "postcode"}
_suggest_cache: dict[tuple[str, str], list[dict]] = {}


def _plain(text: str) -> str:
    text = text.lower().replace("ß", "ss")
    return unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()


CITY_WORDS = {city: re.compile(rf"\b({'|'.join(info['words'])})\b") for city, info in CITIES.items()}


def key(text: str) -> str:
    text = _plain(text)
    text = text.replace("strasse", "str").replace("str.", "str")
    for words in CITY_WORDS.values():
        text = words.sub("", text)
    return "".join(ch for ch in text if ch.isalnum())


def named_city(address: str) -> str | None:
    """The city of ours that the address names, or None. "Berliner Straße" does not name Berlin."""
    text = _plain(address)
    return next((city for city, words in CITY_WORDS.items() if words.search(text)), None)


def with_town(address: str, city: str = DEFAULT) -> str:
    """The address with the chosen city, if it has no town yet: "Hauptstraße 5" or "Hauptstraße 5, 10115".
    Letters after a comma count as a town ("Hauptstraße 5, Dachau")."""
    if named_city(address) or any(ch.isalpha() for ch in address.partition(",")[2]):
        return address
    joint = " " if "," in address else ", "
    return address.strip().rstrip(",") + joint + CITIES[city]["osm_name"]


def cache_key(address: str) -> str:
    """key() of the whole address for the database cache. key() drops the name of our cities, so
    addresses that name one get a mark: "Hauptstraße 5" may be found in another town than
    "Hauptstraße 5, München". "" = nothing to save it under (no Latin letters)."""
    k, city = key(address), named_city(address)
    return f"{k}@{city}" if k and city else k


@lru_cache
def saved() -> list[dict]:
    return json.loads(ADDRESS_FILE.read_text(encoding="utf-8"))


# ---------- suggestions ----------

def suggest(query: str, city: str = DEFAULT) -> list[dict]:
    """Up to 6 suggestions: {label, kind, street, housenumber, postcode, lat, lon}.

    kind "address" (street and house number) or "place" (a named place) can be scored
    as they are; kind "street" only completes the street name (no house number yet).
    """
    q = " ".join(query.split())
    if len(q) < MIN_QUERY:
        return demo_suggestions(q, city)
    k = (city, q.lower())
    if k in _suggest_cache:
        return _suggest_cache[k]
    try:
        out = photon_suggestions(_photon(q, city), city)
    except (httpx.HTTPError, ValueError, KeyError, TypeError):
        return demo_suggestions(q, city)      # not cached: Photon may work again on the next request
    if len(_suggest_cache) >= CACHE_SIZE:
        _suggest_cache.clear()
    _suggest_cache[k] = out
    return out


def _photon(q: str, city: str) -> list[dict]:
    """Photon search inside the box of the city; returns its GeoJSON features."""
    south, west, north, east = CITIES[city]["box"]
    r = httpx.get(PHOTON_URL, params={"q": q, "bbox": f"{west},{south},{east},{north}", "lang": "de", "limit": PHOTON_LIMIT},
                  headers={"User-Agent": USER_AGENT}, timeout=PHOTON_TIMEOUT_S)
    r.raise_for_status()
    return r.json()["features"]


def photon_suggestions(features: list[dict], city: str = DEFAULT) -> list[dict]:
    """Photon features -> suggestions: only inside the city, only with street and house number or a
    named place; streets (no house number) are merged into one suggestion per street name."""
    town_name = CITIES[city]["osm_name"]
    out, labels, streets = [], set(), set()
    for f in features:
        p = f.get("properties", {})
        lon, lat = f["geometry"]["coordinates"]
        if p.get("city") != town_name:
            continue
        name, street, number, postcode = p.get("name"), p.get("street"), p.get("housenumber"), p.get("postcode")
        town = f"{postcode} {town_name}" if postcode else town_name
        if street and number:
            kind = "address"
            label = ", ".join(([name] if name else []) + [f"{street} {number}", town])
        elif p.get("type") == "street" and name:
            if name in streets:
                continue
            streets.add(name)
            kind, street, postcode, label = "street", name, None, f"{name}, {town_name}"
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


def demo_suggestions(query: str, city: str = DEFAULT) -> list[dict]:
    """The saved demo addresses that match the query, in the suggestion format."""
    q = key(query)
    out = []
    for a in saved():
        if a["city"] != city or (q and q not in key(a["address"])):
            continue
        street_number, town = [s.strip() for s in a["address"].split(",", 1)]
        street, number = street_number.rsplit(" ", 1)
        out.append({"label": a["address"], "kind": "address", "street": street, "housenumber": number,
                    "postcode": town.split()[0], "lat": a["lat"], "lon": a["lon"]})
    return out[:PHOTON_LIMIT]


# ---------- address to coordinates ----------


def geocode(address: str, city: str = DEFAULT) -> dict | None:
    """Return {address, lat, lon} or None. city: where to look if the address has no town."""
    address = with_town(address, city)
    k, town = key(address.split(",")[0]), named_city(address)
    postcode = re.search(r"\b\d{5}\b", address.partition(",")[2])
    for a in saved():
        # a street name can exist twice in one city, then the postcode decides
        if a["city"] == town and key(a["address"].split(",")[0]) == k and (not postcode or postcode[0] in a["address"]):
            return {f: a[f] for f in ("address", "lat", "lon")}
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
