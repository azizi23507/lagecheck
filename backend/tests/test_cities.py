"""More than one city: which city an address belongs to, and that the answers use its data (Berlin)."""
import pytest
from fastapi.testclient import TestClient

from app import data_source as ds
from app import geocode
from app.cities import CITIES
from app.main import app

client = TestClient(app)
BERLIN = "Oranienstraße 188"
MUNICH = "Leopoldstraße 50"


@pytest.fixture(autouse=True)
def no_look_up(monkeypatch):
    monkeypatch.setattr(geocode, "_nominatim", lambda a: pytest.fail(f"{a} looked up online"))


def test_squares_of_each_city():
    for city, n in {"munich": 6108, "berlin": 9701}.items():
        d = client.get("/city", params={"type": "cafe", "city": city}).json()
        assert d["city"] == city and len(d["scores"]) == n
        south, west, north, east = CITIES[city]["box"]
        assert south < min(d["lat"]) and max(d["lat"]) < north and west < min(d["lon"]) and max(d["lon"]) < east
    assert client.get("/city", params={"type": "cafe"}).json()["city"] == "munich"          # the default
    assert client.get("/city", params={"type": "cafe", "city": "hamburg"}).status_code == 422


def test_address_without_a_town_is_looked_up_in_the_chosen_city():
    r = client.get("/score", params={"address": BERLIN, "type": "cafe", "city": "berlin"}).json()
    assert r["address"] == "Oranienstraße 188, 10999 Berlin" and r["city"] == "berlin"
    assert sum(r["distribution"]) == 9701
    assert r["note"] == "Map data as of Dec 23, 2026."
    r = client.get("/score", params={"address": MUNICH, "type": "cafe"}).json()
    assert r["city"] == "munich" and r["note"] == "Map data as of Dec 17, 2026."


def test_a_town_in_the_address_wins_over_the_chosen_city():
    for chosen in CITIES:
        r = client.get("/score", params={"address": f"{BERLIN}, Berlin", "type": "cafe", "city": chosen}).json()
        assert r["city"] == "berlin"
        r = client.get("/match", params={"address": f"{MUNICH}, 80802 München", "city": chosen}).json()
        assert r["city"] == "munich"


def test_named_city_reads_whole_words():
    assert geocode.named_city("Alexanderplatz 1, Berlin-Mitte") == "berlin"
    assert geocode.named_city("Marienplatz 1, 80331 Muenchen") == "munich"
    assert geocode.named_city("Berliner Straße 4") is None
    assert geocode.with_town("Berliner Straße 4", "munich") == "Berliner Straße 4, München"
    assert geocode.with_town("Rathausplatz 1, Augsburg", "munich") == "Rathausplatz 1, Augsburg"


def test_the_same_street_in_another_city_is_not_the_saved_address(monkeypatch):
    asked = []
    monkeypatch.setattr(geocode, "_nominatim", lambda a: asked.append(a))
    client.get("/score", params={"address": "Leopoldstraße 50, Berlin", "type": "cafe"})
    # Berlin has several streets with this name: a postcode that does not fit is another one
    client.get("/score", params={"address": "Kastanienallee 84, 13158 Berlin", "type": "cafe"})
    assert len(asked) == 2 and all("Berlin" in a for a in asked)


def test_the_point_decides_the_city():
    r = client.get("/heatmap", params={"address": "Here", "type": "cafe", "city": "munich", "lat": 52.5004453, "lon": 13.4217754}).json()
    assert r["city"] == "berlin" and len(r["cells"]) > 20


def test_compare_within_one_city():
    r = client.post("/compare", json={"addresses": [BERLIN, "Waldowallee 102"], "type": "cafe", "city": "berlin"}).json()
    assert r["city"] == "berlin" and [x["score"] for x in r["results"]] == [87, 38]
    r = client.post("/compare", json={"addresses": [f"{MUNICH}, München", f"{BERLIN}, Berlin"], "type": "cafe"})
    assert r.status_code == 422
    assert r.json()["detail"]["code"] == "different_cities"
    assert r.json()["detail"]["address"] == "Oranienstraße 188, 10999 Berlin"


def test_suggestions_of_the_chosen_city(monkeypatch):
    asked = []

    def fake(q, city):
        asked.append(city)
        return [{"type": "Feature", "geometry": {"type": "Point", "coordinates": [13.4217754, 52.5004453]},
                 "properties": {"street": "Oranienstraße", "housenumber": "188", "postcode": "10999", "city": "Berlin", "type": "house"}}]
    assert [s["label"] for s in client.get("/suggest", params={"q": "oranien", "city": "berlin"}).json()] == ["Oranienstraße 188, 10999 Berlin"]
    monkeypatch.setattr(geocode, "_photon", fake)
    assert client.get("/suggest", params={"q": "Oranienstr", "city": "berlin"}).json()[0]["label"] == "Oranienstraße 188, 10999 Berlin"
    assert client.get("/suggest", params={"q": "Oranienstr"}).json() == []          # not in Munich
    assert asked == ["berlin", "munich"]                                            # not one cache for both


@pytest.mark.skipif(not ds.model_file("berlin").exists(), reason="Berlin model not built (scripts/train_landlord.py)")
def test_match_uses_the_model_of_the_city():
    m = client.get("/match", params={"address": BERLIN, "city": "berlin", "previous_use": "bakery"}).json()
    assert len(m["ranking"]) == 21 and [r["type"] for r in m["rare"]] == ["butcher"]
    assert abs(sum(r["chance"] for r in m["ranking"]) - 1) < 0.02
    assert m["building"]["kind"] == "residential"
    # the frontend loads one list of previous uses for all cities
    values = [{u["value"] for u in client.get("/previous-uses", params={"city": c}).json()} for c in CITIES]
    assert values[0] == values[1]
