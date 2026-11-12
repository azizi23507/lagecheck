"""Scoring must reproduce the sample report for Leopoldstraße 50."""
from fastapi.testclient import TestClient

from app.main import app
from app.weights import BUSINESS_TYPES

client = TestClient(app)


def test_weights_add_up_to_one():
    for t in BUSINESS_TYPES.values():
        assert round(sum(t["weights"].values()), 6) == 1


def test_cafe_score_leopoldstrasse_50():
    r = client.get("/score", params={"address": "Leopoldstraße 50, München", "type": "cafe"})
    assert r.status_code == 200
    body = r.json()
    assert body["score"] == 71
    assert body["verdict"] == "good"
    assert body["factors"]["competition"] == 80


def test_bakery_score_leopoldstrasse_50():
    r = client.get("/score", params={"address": "Leopoldstrasse 50", "type": "bakery"})
    assert r.json()["score"] == 74


def test_match_ranks_bakery_first():
    r = client.get("/match", params={"address": "Leopoldstraße 50"})
    assert [x["type"] for x in r.json()["ranking"]] == ["bakery", "cafe"]


def test_unknown_address_404():
    assert client.get("/score", params={"address": "Nowhere 1", "type": "cafe"}).status_code == 404


def test_unknown_type_422():
    assert client.get("/score", params={"address": "Leopoldstraße 50", "type": "zoo"}).status_code == 422
