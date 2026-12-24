"""Address suggestions (Photon, mocked) and picked points (lat and lon next to the address)."""
import httpx
import pytest
from fastapi.testclient import TestClient

from app import data_source as ds
from app import geocode
from app.main import app

client = TestClient(app)
LEO = "Leopoldstraße 50, 80802 München"
LEO_POINT = {"lat": 48.1578048, "lon": 11.5853266}
HERZOG = "Herzogstraße 61, 80803 München"
HERZOG_POINT = {"lat": 48.162454, "lon": 11.5759519}


def feature(lon, lat, **props):
    return {"type": "Feature", "geometry": {"type": "Point", "coordinates": [lon, lat]}, "properties": props}


# Photon's answer for "Leopoldstr" is street pieces only; for "Leopoldstraße 50" houses (shortened real answers)
STREET_PIECES = [
    feature(11.5848675, 48.1812559, name="Leopoldstraße", postcode="80807", city="München", type="street"),
    feature(11.5862651, 48.1624953, name="Leopoldstraße", postcode="80802", city="München", type="street"),
]
HOUSES = [
    feature(11.5853266, 48.1578048, street="Leopoldstraße", housenumber="50", postcode="80802", city="München",
            type="house"),
    feature(11.5852, 48.1579, name="Papa Benz", street="Leopoldstraße", housenumber="50", postcode="80802",
            city="München", type="house"),
    feature(11.58, 48.17, name="Englischer Garten", postcode="80538", city="München", type="other"),
    feature(11.57, 48.15, name="Schwabing", city="München", type="district"),                     # an area
    feature(11.40, 48.10, street="Leopoldstraße", housenumber="5", postcode="82152", city="Planegg", type="house"),
]


def test_photon_filter():
    out = geocode.photon_suggestions(STREET_PIECES + HOUSES)
    assert [s["label"] for s in out] == [
        "Leopoldstraße, München",                         # the street pieces, merged
        "Leopoldstraße 50, 80802 München",
        "Papa Benz, Leopoldstraße 50, 80802 München",
        "Englischer Garten, 80538 München",               # a named place
    ]                                                     # no area, nothing outside Munich
    assert [s["kind"] for s in out] == ["street", "address", "address", "place"]
    assert out[1] == {"label": "Leopoldstraße 50, 80802 München", "kind": "address", "street": "Leopoldstraße",
                      "housenumber": "50", "postcode": "80802", "lat": 48.1578048, "lon": 11.5853266}
    assert out[0]["housenumber"] is None and out[3]["street"] is None


def test_suggest_calls_photon_once_per_query(monkeypatch):
    calls = []

    def fake(q, city):
        calls.append(q)
        return HOUSES
    monkeypatch.setattr(geocode, "_photon", fake)
    first = client.get("/suggest", params={"q": "Leopoldstraße 50"}).json()
    again = client.get("/suggest", params={"q": "  leopoldstraße   50 "}).json()
    assert first == again and len(first) == 3
    assert calls == ["Leopoldstraße 50"]                  # the second answer came from the cache


def test_short_query_does_not_call_photon(monkeypatch):
    monkeypatch.setattr(geocode, "_photon", lambda q, city: pytest.fail("Photon called for 2 characters"))
    assert [s["label"] for s in client.get("/suggest", params={"q": "le"}).json()] == [LEO]


def test_suggest_falls_back_to_demo_addresses():
    # conftest.py: Photon is unreachable
    out = client.get("/suggest", params={"q": "herzog"}).json()
    assert out == [{"label": HERZOG, "kind": "address", "street": "Herzogstraße", "housenumber": "61",
                    "postcode": "80803", **HERZOG_POINT}]


def test_photon_errors_are_not_cached(monkeypatch):
    def broken(q, city):
        raise httpx.ReadTimeout("slow")
    monkeypatch.setattr(geocode, "_photon", broken)
    assert client.get("/suggest", params={"q": "Leopoldstraße 50"}).json()[0]["label"] == LEO   # demo fallback
    monkeypatch.setattr(geocode, "_photon", lambda q, city: HOUSES)
    assert len(client.get("/suggest", params={"q": "Leopoldstraße 50"}).json()) == 3


# ---------- a picked suggestion: lat and lon next to the address ----------

def test_point_gives_the_same_score():
    by_address = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    by_point = client.get("/score", params={"address": LEO, "type": "cafe", **LEO_POINT}).json()
    assert by_point == by_address
    heat_a = client.get("/heatmap", params={"address": LEO, "type": "cafe"}).json()
    heat_p = client.get("/heatmap", params={"address": LEO, "type": "cafe", **LEO_POINT}).json()
    assert heat_p == heat_a


def test_point_skips_the_lookup(monkeypatch):
    from app import main
    monkeypatch.setattr(main, "geocode", lambda a, city: pytest.fail("address looked up although lat and lon were sent"))
    r = client.get("/score", params={"address": "Papa Benz, Leopoldstraße 50, 80802 München", "type": "cafe",
                                     **LEO_POINT})
    assert r.status_code == 200
    assert r.json()["address"] == "Papa Benz, Leopoldstraße 50, 80802 München"


def test_compare_with_points():
    plain = client.post("/compare", json={"addresses": [LEO, HERZOG], "type": "cafe"}).json()
    mixed = client.post("/compare", json={"addresses": [{"address": LEO, **LEO_POINT}, HERZOG], "type": "cafe"}).json()
    assert mixed == plain


def test_point_errors():
    r = client.get("/score", params={"address": LEO, "type": "cafe", "lat": 48.1578})
    assert r.status_code == 422 and r.json()["detail"]["code"] == "invalid_point"
    r = client.get("/score", params={"address": "Rathausplatz 1, Augsburg", "type": "cafe", "lat": 48.3705, "lon": 10.8978})
    assert r.status_code == 404 and r.json()["detail"] == {
        "code": "outside", "message": r.json()["detail"]["message"], "address": "Rathausplatz 1, Augsburg"}


@pytest.mark.skipif(not (ds.model_file("munich").exists() and ds.table("munich", "buildings").exists()),
                    reason="service 2 model not built (scripts/train_landlord.py)")
def test_match_with_point():
    by_address = client.get("/match", params={"address": LEO}).json()
    by_point = client.get("/match", params={"address": LEO, **LEO_POINT}).json()
    assert by_point == by_address
