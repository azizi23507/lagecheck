"""Address to coordinates.

1. Saved demo addresses (works offline, used in tests and the prototype).
2. Otherwise Nominatim (OpenStreetMap). Usage policy: max 1 request per
   second, a real User-Agent, cache every result. Results outside the demo
   area are rejected for now, because there is no data there yet.
"""
from __future__ import annotations

import json
import time
import unicodedata
from functools import lru_cache
from pathlib import Path

import httpx

ADDRESS_FILE = Path(__file__).parent / "demo_data" / "addresses.json"
USER_AGENT = "Lagecheck student project (TH Deggendorf)"
_last_call = 0.0


def key(text: str) -> str:
    text = text.lower().replace("ß", "ss")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = text.replace("strasse", "str").replace("str.", "str")
    text = text.replace("munchen", "").replace("muenchen", "").replace("munich", "")
    return "".join(ch for ch in text if ch.isalnum())


@lru_cache
def saved() -> list[dict]:
    return json.loads(ADDRESS_FILE.read_text(encoding="utf-8"))


def suggest(query: str, limit: int = 5) -> list[dict]:
    q = key(query)
    if not q:
        return saved()[:limit]
    return [a for a in saved() if q in key(a["address"])][:limit]


def geocode(address: str) -> dict | None:
    """Return {address, lat, lon} or None."""
    k = key(address.split(",")[0])
    for a in saved():
        if key(a["address"].split(",")[0]) == k:
            return a
    return _nominatim(address)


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
