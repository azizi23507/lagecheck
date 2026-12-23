"""The geocoding cache in the database, and the fallback without one.

The tests marked needs_db only run when DATABASE_URL points to a database that answers
(not in the CI pytest job). They only add rows for the address below and delete them again.
"""
import logging
import os

import psycopg
import pytest
from fastapi.testclient import TestClient

from app import db, geocode
from app.main import app

client = TestClient(app)
QUERY = "Pytestweg 7, 80999 München"
RESULT = {"address": "7, Pytestweg, München", "lat": 48.1912345, "lon": 11.4654321}

needs_db = pytest.mark.skipif(db.status() != "ok", reason="no database (DATABASE_URL)")


def _reset(monkeypatch):
    monkeypatch.setattr(db, "_schema_ready", False)
    monkeypatch.setattr(db, "_off_until", 0.0)
    monkeypatch.setattr(db, "_warned", False)


@pytest.fixture(autouse=True)
def clean(monkeypatch):
    _reset(monkeypatch)
    memory = geocode._nominatim                       # a test may put a fake in its place
    memory.cache_clear()
    yield
    memory.cache_clear()


@pytest.fixture
def nominatim(monkeypatch):
    """A fake Nominatim (same memory cache as the real one); returns the list of its calls."""
    calls = []

    class Answer:
        def raise_for_status(self):
            pass

        def json(self):
            return [{"display_name": RESULT["address"], "lat": str(RESULT["lat"]), "lon": str(RESULT["lon"])}]

    def fake_get(url, params, **kwargs):
        calls.append(params["q"])
        return Answer()
    monkeypatch.setattr(geocode.httpx, "get", fake_get)
    monkeypatch.setattr(geocode, "_last_call", 0.0)
    return calls


# ---------- without a database ----------

# port 1: nothing listens there; the last one is not a valid URL (a "/" in the password)
@pytest.mark.parametrize("url", [None, "postgresql://u:secret@127.0.0.1:1/x", "postgresql://u:sec/ret@127.0.0.1/x"])
def test_without_database_the_memory_cache_is_used(url, monkeypatch, nominatim, caplog):
    if url is None:
        monkeypatch.delenv("DATABASE_URL", raising=False)
    else:
        monkeypatch.setenv("DATABASE_URL", url)
    with caplog.at_level(logging.WARNING, logger="app.db"):
        assert geocode.geocode(QUERY) == RESULT
        assert geocode.geocode(QUERY) == RESULT
        assert client.get("/health").json() == {"status": "ok", "db": "off"}
    assert nominatim == [QUERY]                       # the second time from memory
    assert len(caplog.records) == 1                   # one warning, not one per request
    assert "sec" not in caplog.text


def test_off_database_is_not_tried_again_at_once(monkeypatch):
    tries = []

    def connect(*args, **kwargs):
        tries.append(1)
        raise psycopg.OperationalError("off")
    monkeypatch.setenv("DATABASE_URL", "postgresql://x")
    monkeypatch.setattr(db.psycopg, "connect", connect)
    assert db.get("a") is None and db.status() == "off"
    assert len(tries) == 1
    monkeypatch.setattr(db, "_off_until", 0.0)        # RETRY_S later
    assert db.status() == "off" and len(tries) == 2


# ---------- the order in geocode() ----------

@pytest.fixture
def table(monkeypatch):
    """A dict in place of the database table."""
    rows = {}
    monkeypatch.setattr(db, "get", rows.get)
    monkeypatch.setattr(db, "put", lambda k, query, result: rows.setdefault(k, result))
    return rows


def test_demo_addresses_skip_the_database(monkeypatch):
    monkeypatch.setattr(db, "get", lambda k: pytest.fail("demo address looked up in the database"))
    assert geocode.geocode("Leopoldstraße 50, München")["lat"] == 48.1578048


def test_database_comes_before_nominatim(table, nominatim):
    assert geocode.geocode(QUERY) == RESULT
    geocode._nominatim.cache_clear()                  # as after a restart
    assert geocode.geocode("pytestweg 7,  80999 Muenchen") == RESULT       # same key, other spelling
    assert nominatim == [QUERY]


def test_only_successful_results_are_stored(table, monkeypatch):
    monkeypatch.setattr(geocode, "_nominatim", lambda a: None)
    assert geocode.geocode(QUERY) is None
    assert table == {}


def test_cache_key_keeps_the_town():
    # Nominatim may answer "Hauptstraße 5" with another town: it must not be saved for Munich
    munich = geocode.cache_key("Hauptstraße 5, München")
    assert munich == geocode.cache_key("Hauptstr. 5, Munich") == geocode.cache_key("hauptstrasse 5 Muenchen")
    assert len({munich, geocode.cache_key("Hauptstraße 5"), geocode.cache_key("Hauptstraße 5, Dachau")}) == 3
    assert geocode.cache_key("東京 München") == ""                          # nothing left to tell it apart


# ---------- with a database ----------

@pytest.fixture
def clean_row():
    def delete():
        with psycopg.connect(os.environ["DATABASE_URL"]) as con:
            con.execute("DELETE FROM geocode_cache WHERE key = %s", (geocode.cache_key(QUERY),))
    delete()
    yield
    delete()


@needs_db
def test_saved_in_the_database(clean_row, nominatim):
    k = geocode.cache_key(QUERY)
    assert db.get(k) is None
    assert geocode.geocode(QUERY) == RESULT
    geocode._nominatim.cache_clear()                  # as after a restart
    assert geocode.geocode(QUERY) == RESULT
    assert nominatim == [QUERY]
    with psycopg.connect(os.environ["DATABASE_URL"]) as con:
        row = con.execute("SELECT query, label, ST_X(geom), ST_Y(geom), ST_SRID(geom), created_at IS NOT NULL "
                          "FROM geocode_cache WHERE key = %s", (k,)).fetchone()
        assert row == (QUERY, RESULT["address"], RESULT["lon"], RESULT["lat"], 4326, True)
        index = con.execute("SELECT indexdef FROM pg_indexes WHERE indexname = 'geocode_cache_geom'").fetchone()[0]
        assert "USING gist (geom)" in index


@needs_db
def test_saving_twice_keeps_one_row(clean_row):
    k = geocode.cache_key(QUERY)
    db.put(k, QUERY, RESULT)
    db.put(k, QUERY + "\x00", RESULT)                 # a zero byte in the query does no harm
    assert db.get(k) == RESULT
    assert db.status() == "ok"


@needs_db
def test_health_with_database():
    assert client.get("/health").json() == {"status": "ok", "db": "ok"}
