"""Where the data around an address comes from.

Prototype: saved demo files in demo_data/ (no internet needed).
Next step: replace load_area() with spatial queries on PostGIS
(OpenStreetMap, Zensus 2022 grid, GTFS), keeping the same return format.
"""
from __future__ import annotations

import json
import unicodedata
from pathlib import Path

DEMO_DIR = Path(__file__).parent / "demo_data"


def _key(text: str) -> str:
    text = text.lower().replace("ß", "ss")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    text = text.replace("strasse", "str").replace("str.", "str")
    return "".join(ch for ch in text if ch.isalnum())


def _demo_files() -> dict[str, dict]:
    out = {}
    for f in DEMO_DIR.glob("*.json"):
        area = json.loads(f.read_text(encoding="utf-8"))
        out[_key(area["address"].split(",")[0])] = area
    return out


def load_area(address: str) -> dict | None:
    """Return {address, lat, lon, residents_estimate, places[]} or None if unknown."""
    wanted = _key(address.split(",")[0])
    return _demo_files().get(wanted)


def demo_addresses() -> list[str]:
    return sorted(a["address"] for a in _demo_files().values())
