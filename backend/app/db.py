"""PostGIS database (DATABASE_URL): the lasting cache of geocoded addresses, and the answers
from "Rate Lagecheck" until they are in the repository (rating.py).

The app also works without it. If DATABASE_URL is missing or the database cannot be
reached, one warning is logged, get() finds nothing and put() does nothing, so only the
memory cache in geocode.py is left. An unreachable database is tried again after RETRY_S.
"""
from __future__ import annotations

import logging
import os
import time

import psycopg

log = logging.getLogger(__name__)

CONNECT_TIMEOUT_S = 2
RETRY_S = 30

SCHEMA = """
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE TABLE IF NOT EXISTS geocode_cache (
    key text PRIMARY KEY,
    query text,
    label text,
    lat double precision,
    lon double precision,
    geom geometry(Point, 4326),
    created_at timestamptz DEFAULT now()
);
CREATE INDEX IF NOT EXISTS geocode_cache_geom ON geocode_cache USING gist (geom);
CREATE TABLE IF NOT EXISTS rating_waiting (
    id text PRIMARY KEY,
    answer text NOT NULL,
    created_at timestamptz DEFAULT now()
);
"""

_schema_ready = False
_off_until = 0.0        # no new try before this time (time.monotonic)
_warned = False


def status() -> str:
    """"ok" if the database answers, else "off" (for /health). Creates the table if it is missing."""
    return "ok" if _run("SELECT 1") else "off"


def get(key: str) -> dict | None:
    """The saved result {address, lat, lon}, or None."""
    rows = _run("SELECT label, lat, lon FROM geocode_cache WHERE key = %s", (key,))
    return {"address": rows[0][0], "lat": rows[0][1], "lon": rows[0][2]} if rows else None


def put(key: str, query: str, result: dict) -> None:
    lat, lon = result["lat"], result["lon"]
    _run("INSERT INTO geocode_cache (key, query, label, lat, lon, geom) "
         "VALUES (%s, %s, %s, %s, %s, ST_SetSRID(ST_MakePoint(%s, %s), 4326)) ON CONFLICT (key) DO NOTHING",
         (key, query.replace("\x00", ""), result["address"], lat, lon, lon, lat))


def add_rating(key: str, answer: str) -> bool:
    """False if the database is off."""
    return _run("INSERT INTO rating_waiting (id, answer) VALUES (%s, %s)", (key, answer)) is not None


def waiting_ratings(limit: int) -> list[tuple[str, str]]:
    return _run("SELECT id, answer FROM rating_waiting ORDER BY created_at LIMIT %s", (limit,)) or []


def delete_ratings(keys: list[str]) -> bool:
    return _run("DELETE FROM rating_waiting WHERE id = ANY(%s)", (keys,)) is not None


def _run(sql: str, params: tuple = ()) -> list[tuple] | None:
    """Rows of one statement ([] if it returns none), or None if the database is off."""
    global _schema_ready, _off_until, _warned
    url = os.getenv("DATABASE_URL")
    if not url:
        _warn("DATABASE_URL is not set")
        return None
    if time.monotonic() < _off_until:
        return None
    try:
        with psycopg.connect(url, connect_timeout=CONNECT_TIMEOUT_S) as con:
            if not _schema_ready:
                con.execute(SCHEMA)
            cur = con.execute(sql, params)
            rows = cur.fetchall() if cur.description else []
    except (psycopg.Error, OSError, ValueError) as e:
        _schema_ready = False
        _off_until = time.monotonic() + RETRY_S
        # not the message itself: with a malformed URL it can contain part of the password
        _warn("wrong user or password" if "authentication failed" in str(e) else type(e).__name__)
        return None
    _schema_ready, _warned = True, False
    return rows


def _warn(reason: str) -> None:
    global _warned
    if not _warned:
        log.warning("Database off (%s): geocoded addresses are only cached in memory.", reason)
    _warned = True
