"""API and scoring tests on the Munich data (map as of 1 Jan 2020)."""
from fastapi.testclient import TestClient

from app import scoring
from app.main import app
from app.weights import BUSINESS_TYPES, FACTORS

client = TestClient(app)
LEO = "Leopoldstraße 50, München"

# Leopoldstraße 50, area score per type (service 1). Change only together with CLAUDE.md.
LEO_SCORES = {
    "cafe": 88, "bakery": 87, "fast_food": 89, "hair_salon": 86, "restaurant": 87, "bar": 87, "pub": 88,
    "ice_cream": 87, "pharmacy": 89, "supermarket": 87, "kiosk": 88, "convenience": 93, "clothes": 87,
    "beauty": 87, "florist": 88, "optician": 87, "bicycle": 88, "car_repair": 93, "butcher": 87,
    "chemist": 88, "mobile_phone": 87, "books": 88,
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
    assert abs(sum(body["points"].values()) - body["score"]) < 1
    assert body["counts"]["competitors"] == 9
    assert body["verdict"] in ("good", "average", "risky")
    assert all("walk_min" in p for p in body["places"])
    assert body["reasons"]["good"]
    assert body["note"] == "Map data as of 1 Jan 2020."


def test_reasons_name_the_factors_with_most_points():
    body = client.get("/score", params={"address": LEO, "type": "cafe"}).json()
    top = max(body["points"], key=body["points"].get)
    assert top == "shops"
    assert "shops and restaurants" in body["reasons"]["good"][0]


def test_business_types_endpoint():
    types = client.get("/business-types").json()
    assert [t["type"] for t in types] == list(BUSINESS_TYPES)


def test_compare_picks_best():
    r = client.post("/compare", json={"addresses": [LEO, "Herzogstraße 61, München"], "type": "cafe"}).json()
    assert r["best"].startswith("Leopoldstraße 50")


def test_heatmap_on_reference_squares():
    r = client.get("/heatmap", params={"address": LEO, "type": "cafe"}).json()
    assert r["score_here"] == LEO_SCORES["cafe"]
    assert r["step_m"] == 200
    assert len(r["cells"]) > 20


def test_suggest():
    assert client.get("/suggest", params={"q": "herzog"}).json()[0]["address"].startswith("Herzogstraße")


def test_unknown_type_422():
    assert client.get("/score", params={"address": LEO, "type": "zoo"}).status_code == 422


def test_match_ranked():
    ranking = client.get("/match", params={"address": LEO}).json()["ranking"]
    scores = [x["score"] for x in ranking]
    assert scores == sorted(scores, reverse=True)
    assert len(ranking) == len(BUSINESS_TYPES)
