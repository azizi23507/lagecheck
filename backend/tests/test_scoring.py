"""API and scoring tests on the Munich data (current map, as of Dec 17, 2026)."""
import threading
import time

import pytest
from fastapi.testclient import TestClient

from app import data_source as ds
from app import main, scoring
from app.main import app
from app.weights import BUSINESS_TYPES, FACTORS

client = TestClient(app)
LEO = "Leopoldstraße 50, München"

# Leopoldstraße 50, area score per type (service 1). Change only with a new map or new weights.
LEO_SCORES = {
    "cafe": 87, "bakery": 86, "fast_food": 87, "hair_salon": 86, "restaurant": 87, "bar": 87, "pub": 87,
    "ice_cream": 87, "pharmacy": 88, "supermarket": 87, "kiosk": 87, "convenience": 87, "clothes": 87,
    "beauty": 87, "florist": 92, "optician": 87, "bicycle": 88, "car_repair": 92, "butcher": 87,
    "chemist": 87, "mobile_phone": 87, "books": 87,
}


def test_22_types_and_weights_add_up_to_one():
    assert len(BUSINESS_TYPES) == 22
    for t in BUSINESS_TYPES.values():
        assert list(t["weights"]) == FACTORS
        assert round(sum(t["weights"].values()), 6) == 1
        assert t["weights"]["local"] == 0


def test_percentile_ties_count_half():
    assert scoring.percentile([1, 2, 3, 4], 0) == 0
    assert scoring.percentile([1, 2, 3, 4], 5) == 100
    assert scoring.percentile([1, 2, 3, 4], 2) == 37.5
    assert scoring.percentile([1, 2, 2, 4], 2) == 50


def test_transit_value():
    assert scoring.transit_value(None, 0) == 0
    assert scoring.transit_value(100, 5) == 100
    assert scoring.transit_value(350, 0) == 0.6 * 50
    assert scoring.transit_value(600, 10) == 40         # 600 m is too far for the station part


def test_shops_value_subtracts_same_type_only_if_counted():
    assert scoring.shops_value(10, 3, "cafe") == 7
    assert scoring.shops_value(10, 3, "pharmacy") == 10   # amenity=pharmacy is not in the shop count
    assert scoring.shops_value(2, 3, "bakery") == 0


def test_score_formula():
    values = {"shops": 80, "residents": 60, "magnets": 40, "transit": 20, "competition": 30, "local": None}
    w = BUSINESS_TYPES["cafe"]["weights"]
    expected = 80 * w["shops"] + 60 * w["residents"] + 40 * w["magnets"] + 20 * w["transit"] + 70 * w["competition"]
    assert abs(scoring.score(values, "cafe") - expected) < 1e-9
    assert abs(sum(scoring.points(values, "cafe").values()) - expected) < 1e-9


def test_shown_score_is_rounded_sum_of_shown_points():
    values = {"shops": 80, "residents": 60, "magnets": 40, "transit": 20, "competition": 30, "local": None}
    shown = scoring.rounded_points(values, "cafe")
    assert all(v == round(v, 1) for v in shown.values())
    assert scoring.shown_score(values, "cafe") == round(sum(shown.values()))


def test_reference_scores_leopoldstrasse_50():
    for t, s in LEO_SCORES.items():
        r = client.get("/score", params={"address": LEO, "type": t})
        assert r.status_code == 200, r.text
        assert r.json()["score"] == s, t


def test_score_shape():
    body = client.get("/score", params={"address": "Leopoldstrasse 50", "type": "cafe"}).json()
    assert list(body["factors"]) == FACTORS
    assert body["factors"]["local"] is None
    assert set(body["points"]) == set(FACTORS) - {"local"}
    assert body["score"] == round(sum(body["points"].values()))      # the parts add up to the score
    assert 0 <= body["percentile"] <= 100
    assert body["counts"]["competitors"] == 9
    assert body["verdict"] in ("good", "average", "risky")
    assert all("walk_min" in p for p in body["places"])
    assert body["reasons"]["good"]
    assert body["note"] == "Map data as of Dec 17, 2026."


def test_reasons_name_the_factors_with_most_points():
    body = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    top = max(body["points"], key=body["points"].get)
    assert top == "shops"
    assert "stores and restaurants" in body["reasons"]["good"][0]


def test_business_types_endpoint():
    types = client.get("/business-types").json()
    assert [t["type"] for t in types] == list(BUSINESS_TYPES)
    assert all("reliability_note" in t for t in types)


def test_percentile_against_reference_squares():
    body = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    ev = ds.evaluate(body["lat"], body["lon"], "cafe")
    squares = ds.sorted_square_scores("cafe")
    assert len(squares) == 6108
    lower = sum(1 for s in squares if s < ev["score"]) + 0.5 * sum(1 for s in squares if s == ev["score"])
    assert body["percentile"] == round(100 * lower / 6108, 1)
    assert body["percentile"] == 99.0
    # a better score never has a lower percentile
    other = client.get("/score", params={"address": "Herzogstraße 61, München", "type": "cafe"}).json()
    assert other["score"] < body["score"] and other["percentile"] < body["percentile"]


def test_place_type_and_group():
    assert scoring.place_type({"amenity": "cafe"}, "shop") == "cafe"
    assert scoring.place_type({"shop": "hairdresser"}, "shop") == "hair_salon"
    assert scoring.place_type({"shop": "shoes"}, "shop") == "shoes"
    assert scoring.place_type({"amenity": "university", "office": "yes"}, "magnet") == "university"
    assert scoring.place_type({"shop": "supermarket"}, "magnet") == "supermarket"
    assert scoring.place_type({"office": "company"}, "magnet") == "office"
    assert scoring.place_type({"railway": "station", "station": "subway"}, "station") == "ubahn"
    assert scoring.place_type({"railway": "station", "subway": "yes"}, "station") == "ubahn"
    assert scoring.place_type({"railway": "station", "train": "yes"}, "station") == "sbahn"
    assert scoring.place_group("shop", "pub") == "food"
    assert scoring.place_group("shop", "bakery") == "shop"
    assert scoring.place_group("magnet", "school") == "magnet"


def test_places_have_name_type_and_group():
    places = client.get("/score", params={"address": LEO, "type": "cafe"}).json()["places"]
    assert all(set(p) >= {"name", "type", "group"} and p["type"] for p in places)
    assert {p["type"] for p in places if p["kind"] == "competitor"} == {"cafe"}
    transit = {(p["category"], p["type"]) for p in places if p["kind"] == "transit"}
    assert transit <= {("station", "ubahn"), ("station", "sbahn"), ("bus_stop", "bus_stop")}
    assert ("station", "ubahn") in transit        # Giselastraße
    assert {p["type"] for p in places if p["kind"] == "magnet"} <= {"school", "university", "supermarket", "office"}
    assert all(p["group"] == ("food" if p["type"] in scoring.GASTRO else "shop") for p in places if p["kind"] == "shop")
    assert any(p["name"] == "Papa Benz" and p["type"] == "restaurant" for p in places)


def test_area_places_are_the_score_places_without_competitors():
    """/match shows these on its map (runs without the model, so also in CI)."""
    cafe = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    places = ds.area_places(cafe["lat"], cafe["lon"])
    assert {p["kind"] for p in places} == {"shop", "magnet", "transit"}
    key = lambda p: (p["kind"], p["category"], round(p["lat"], 6), round(p["lon"], 6))
    without_competitors = {key(p) for p in cafe["places"] if p["kind"] != "competitor"}
    # every /score place except the competitors is here; the extra shops are the cafés themselves
    assert without_competitors <= {key(p) for p in places}
    extra = len(places) - len(without_competitors)
    assert 0 <= extra <= cafe["counts"]["competitors"]


def test_compare_picks_best():
    r = client.post("/compare", json={"addresses": [LEO, "Herzogstraße 61, München"], "type": "cafe"}).json()
    assert r["best"].startswith("Leopoldstraße 50")


def test_error_codes(monkeypatch):
    monkeypatch.setattr(main, "geocode", lambda a, city: None)
    r = client.get("/score", params={"address": "Nowhere 1", "type": "cafe"})
    assert r.status_code == 404
    assert r.json()["detail"]["code"] == "not_found" and r.json()["detail"]["address"] == "Nowhere 1"
    monkeypatch.setattr(main, "geocode", lambda a, city: {"address": a, "lat": 48.3705, "lon": 10.8978})   # Augsburg
    r = client.get("/score", params={"address": "Rathausplatz 1, Augsburg", "type": "cafe"})
    assert r.status_code == 404 and r.json()["detail"]["code"] == "outside"
    r = client.get("/score", params={"address": LEO, "type": "zoo"})
    assert r.json()["detail"]["code"] == "unknown_type"


def test_compare_names_the_failing_address(monkeypatch):
    real = main.geocode
    monkeypatch.setattr(main, "geocode", lambda a, city: None if a.startswith("Nowhere") else real(a, city))
    r = client.post("/compare", json={"addresses": [LEO, "Nowhere 1"], "type": "cafe"})
    assert r.status_code == 404
    assert r.json()["detail"] == {"code": "not_found", "address": "Nowhere 1",
                                  "message": r.json()["detail"]["message"]}


def test_heatmap_on_reference_squares():
    r = client.get("/heatmap", params={"address": LEO, "type": "cafe"}).json()
    assert r["score_here"] == LEO_SCORES["cafe"]
    assert all(isinstance(c["score"], int) for c in r["cells"])
    assert r["step_m"] == 200
    assert len(r["cells"]) > 20


def test_suggest():
    # Photon is unreachable in tests (conftest.py), so the demo addresses are suggested
    assert client.get("/suggest", params={"q": "herzog"}).json()[0]["label"].startswith("Herzogstraße")


def test_unknown_type_422():
    assert client.get("/score", params={"address": LEO, "type": "zoo"}).status_code == 422



# ---------- service 2 (needs the model and the building table; both are in git) ----------

needs_model = pytest.mark.skipif(not (ds.model_file("munich").exists() and ds.table("munich", "buildings").exists()),
                                 reason="service 2 model not built (scripts/train_landlord.py)")


@needs_model
def test_match_ranking():
    body = client.get("/match", params={"address": LEO}).json()
    ranking = body["ranking"]
    assert len(ranking) == 18                     # trained on case set (b): pub has enough openings
    chances = [x["chance"] for x in ranking]
    assert chances == sorted(chances, reverse=True)
    assert abs(sum(chances) - 1) < 0.01
    for x in ranking:
        assert x["fit"] == scoring.fit_label(x["vs_average"])
        assert len(x["reasons"]) <= 3
        assert not any("within 300 m" in r for r in x["reasons"])     # never the 22 single-type counts
        assert not any(r.startswith(("Few", "Little", "Small")) for r in x["reasons"])
        assert x["area_score"] == LEO_SCORES[x["type"]]
    assert [x["type"] for x in body["rare"]] == ["pharmacy", "butcher", "chemist", "books"]
    assert all(x["note"] == "too few openings to learn" for x in body["rare"])
    assert body["building"]["kind"] in scoring.BUILDING_KINDS
    # map places: no competitors; all shops within 200 m (a pharmacy subtracts nothing from the shop count)
    pharmacy = client.get("/score", params={"address": LEO, "type": "pharmacy"}).json()
    assert {p["kind"] for p in body["places"]} == {"shop", "magnet", "transit"}
    assert sum(p["kind"] == "shop" for p in body["places"]) == pharmacy["counts"]["shops"]


@needs_model
def test_match_previous_use():
    uses = [u["value"] for u in client.get("/previous-uses").json()]
    assert len(uses) == 25 and "vacant_shop" in uses and "none" in uses
    assert client.get("/match", params={"address": LEO, "previous_use": "vacant_shop"}).status_code == 200
    assert client.get("/match", params={"address": LEO, "previous_use": "zoo"}).status_code == 422


@needs_model
def test_previous_cafe_makes_cafe_more_likely():
    def cafe(previous_use):
        r = client.get("/match", params={"address": LEO, "previous_use": previous_use}).json()
        return next(x for x in r["ranking"] if x["type"] == "cafe")
    before, after = cafe("none"), cafe("cafe")
    assert after["chance"] > before["chance"]
    assert after["reasons"][0] == "Previous use: Café"


def test_service2_reasons_only_understandable_factors():
    assert scoring.factor_reason("n_cafe", 2.0) is None
    assert scoring.factor_reason("levels", 2.0) is None
    assert scoring.factor_reason("near_uni", 1.0) == "Many university buildings within 500 m"
    assert scoring.factor_reason("prev_cafe", 1.0) == "Previous use: Café"
    assert scoring.factor_reason("mix_cars", -1.0) is None        # no "Few ..." reasons
    assert scoring.factor_reason("T", -1.0) is None
    assert scoring.factor_reason("log_area", -1.0) is None
    names = ["n_cafe", "mix_cars", "P", "T", "R"]
    z = [3.0, -2.0, 1.0, -1.0, 1.0]
    contributions = [9.0, 4.0, 2.0, -0.5, 0.0]  # n_cafe never a reason; mix_cars pushes up only by being low
    assert scoring.main_reasons(names, contributions, z) == ["Many residents nearby"]


def test_reliability():
    car = client.get("/score", params={"address": LEO, "type": "car_repair"}).json()
    assert car["reliability"] == "low"
    assert car["reliability_note"] == "this type is hard to predict from location"
    cafe = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    assert cafe["reliability"] == "normal" and cafe["reliability_note"] is None
    low = [x["type"] for x in client.get("/business-types").json() if x["reliability"] == "low"]
    assert low == ["car_repair"]


def test_match_503_without_model(monkeypatch, tmp_path):
    monkeypatch.setattr(ds, "MODEL_DIR", tmp_path)
    ds.landlord_model.cache_clear()
    try:
        r = client.get("/match", params={"address": LEO})
        assert r.status_code == 503
        assert r.json()["detail"]["code"] == "model_not_built"
    finally:
        ds.landlord_model.cache_clear()


def test_load_once_waits_instead_of_loading_twice():
    calls = []

    @ds.load_once
    def slow(city):
        calls.append(city)
        time.sleep(0.2)
        return f"model {city}"

    results = []
    threads = [threading.Thread(target=lambda: results.append(slow())) for _ in range(4)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert results == ["model munich"] * 4 and calls == ["munich"]
    assert slow("berlin") == "model berlin" and calls == ["munich", "berlin"]


def test_app_answers_while_the_model_loads(monkeypatch):
    loading, go_on = threading.Event(), threading.Event()

    def slow_warm_up():
        loading.set()
        go_on.wait(10)
    monkeypatch.setattr(ds, "warm_up_match", slow_warm_up)
    try:
        with TestClient(app) as started:                    # "with" runs the startup code
            assert loading.wait(5)
            assert started.get("/health").json()["status"] == "ok"
    finally:
        go_on.set()


def test_start_without_model_does_not_fail(monkeypatch, tmp_path):
    monkeypatch.setattr(ds, "MODEL_DIR", tmp_path)
    ds.landlord_model.cache_clear()
    try:
        ds.warm_up_match()
    finally:
        ds.landlord_model.cache_clear()


def test_fit_label():
    assert scoring.fit_label(2.5) == "strong"
    assert scoring.fit_label(1.5) == "good"
    assert scoring.fit_label(0.75) == "medium"
    assert scoring.fit_label(0.74) == "weak"

# Examples of the app (current map): a middle score and a quiet area in Munich, and all five in Berlin.
# Saved demo addresses, so no look-up is needed.
EXAMPLE_SCORES = {
    "Maria-Nindl-Platz 2, München": {"cafe": 66, "bakery": 73, "hair_salon": 82},
    "Geißblattstraße 4, München": {"cafe": 47, "bakery": 46, "hair_salon": 49},
    "Oranienstraße 188, Berlin": {"cafe": 87, "bakery": 88, "hair_salon": 90},
    "Kastanienallee 84, Berlin": {"cafe": 78, "bakery": 84, "hair_salon": 84},
    "Akazienstraße 27, Berlin": {"cafe": 87, "bakery": 87, "hair_salon": 88},
    "Blumberger Damm 12, Berlin": {"cafe": 64, "bakery": 60, "hair_salon": 59},
    "Waldowallee 102, Berlin": {"cafe": 38, "bakery": 37, "hair_salon": 38},
}


@pytest.mark.parametrize("address", EXAMPLE_SCORES)
def test_example_addresses(address, monkeypatch):
    monkeypatch.setattr("app.geocode._nominatim", lambda a: pytest.fail("demo address looked up online"))
    for t, s in EXAMPLE_SCORES[address].items():
        r = client.get("/score", params={"address": address, "type": t})
        assert r.status_code == 200, r.text
        assert r.json()["score"] == s, t


# ---------- start page and result page ----------

def test_city_has_every_square():
    r = client.get("/city", params={"type": "cafe"})
    d = r.json()
    assert len(d["lat"]) == len(d["lon"]) == len(d["scores"]) == 6108
    assert all(0 <= s <= 100 for s in d["scores"])
    assert "max-age" in r.headers["cache-control"]
    assert client.get("/city", params={"type": "zoo"}).status_code == 422


def test_distribution_counts_the_city_scores():
    d = client.get("/score", params={"address": "Leopoldstraße 50, München", "type": "cafe"}).json()["distribution"]
    scores = client.get("/city", params={"type": "cafe"}).json()["scores"]
    assert len(d) == 50 and sum(d) == 6108
    assert d[43] == sum(1 for s in scores if s in (86, 87))


def test_business_types_have_weights_that_add_up_to_100():
    for t in client.get("/business-types").json():
        assert set(t["weights"]) == {"shops", "residents", "magnets", "transit", "competition"}
        assert sum(t["weights"].values()) == 100


@needs_model
def test_match_counts_fit_the_places():
    m = client.get("/match", params={"address": "Leopoldstraße 50, München"}).json()
    s = client.get("/score", params={"address": "Leopoldstraße 50, München", "type": "cafe"}).json()["counts"]
    c = m["counts"]
    assert sum(c[k] for k in ("shops", "magnets", "stations", "bus_stops")) == len(m["places"])
    assert (c["residents"], c["magnets"], c["stations"], c["bus_stops"]) == (s["residents"], s["magnets"], s["stations"], s["bus_stops"])
