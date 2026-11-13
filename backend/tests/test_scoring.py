"""API and scoring tests on the demo area (Munich Schwabing)."""
from fastapi.testclient import TestClient

from app import scoring
from app.main import app
from app.weights import BUSINESS_TYPES

client = TestClient(app)
LEO = "Leopoldstraße 50, München"


def test_weights_add_up_to_one():
    for t in BUSINESS_TYPES.values():
        assert round(sum(t["weights"].values()), 6) == 1


def test_percentile():
    assert scoring.percentile([1, 2, 3, 4], 0) == 0
    assert scoring.percentile([1, 2, 3, 4], 5) == 100
    assert scoring.percentile([1, 2, 3, 4], 2) == 37.5


def test_reference_scores_leopoldstrasse_50():
    expected = {"cafe": 79, "bakery": 70, "fast_food": 75, "hair_salon": 78}
    for t, s in expected.items():
        r = client.get("/score", params={"address": LEO, "type": t})
        assert r.status_code == 200, r.text
        assert r.json()["score"] == s


def test_score_shape():
    body = client.get("/score", params={"address": "Leopoldstrasse 50", "type": "cafe"}).json()
    assert set(body["factors"]) == {"residents", "magnets", "transit", "competition", "local"}
    assert body["counts"]["competitors"] == 8
    assert all("walk_min" in p for p in body["places"])
    assert body["reasons"]["good"]


def test_match_ranked():
    ranking = client.get("/match", params={"address": LEO}).json()["ranking"]
    scores = [x["score"] for x in ranking]
    assert scores == sorted(scores, reverse=True)
    assert len(ranking) == len(BUSINESS_TYPES)


def test_compare_picks_best():
    r = client.post("/compare", json={"addresses": [LEO, "Herzogstraße 61, München"], "type": "cafe"}).json()
    assert r["best"].startswith("Leopoldstraße 50")


def test_heatmap():
    r = client.get("/heatmap", params={"address": LEO, "type": "cafe", "step_m": 100}).json()
    assert r["score_here"] == 79
    assert len(r["cells"]) > 30


def test_suggest():
    assert client.get("/suggest", params={"q": "herzog"}).json()[0]["address"].startswith("Herzogstraße")


def test_unknown_type_422():
    assert client.get("/score", params={"address": LEO, "type": "zoo"}).status_code == 422
