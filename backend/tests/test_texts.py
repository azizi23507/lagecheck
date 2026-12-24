"""The German version of the API texts (lang=de): complete, and the numbers stay the same."""
import string

import pytest
from fastapi.testclient import TestClient

from app import data_source as ds
from app import scoring, texts
from app.main import app
from app.weights import BUSINESS_TYPES

client = TestClient(app)
LEO = "Leopoldstraße 50, München"
needs_model = pytest.mark.skipif(not (ds.model_file("munich").exists() and ds.table("munich", "buildings").exists()),
                                 reason="service 2 model or building table not built")


def _keys(d, path=""):
    """Every key with its placeholders, so a missing text or placeholder shows up."""
    for k, v in d.items():
        if isinstance(v, dict):
            yield from _keys(v, f"{path}{k}.")
        else:
            fields = sorted(f for _, f, _, _ in string.Formatter().parse(v) if f) if isinstance(v, str) else []
            yield f"{path}{k} {fields}"


def test_both_languages_have_the_same_texts():
    for table in (texts.TEXTS, texts.TIPS, texts.TYPE_LABELS):
        assert set(table) == set(texts.LANGS)
        assert sorted(_keys(table["en"])) == sorted(_keys(table["de"]))
    assert set(texts.TYPE_LABELS["en"]) == set(BUSINESS_TYPES)


def test_german_score_has_the_same_numbers():
    q = {"address": LEO, "type": "cafe"}
    en, de = client.get("/score", params=q).json(), client.get("/score", params={**q, "lang": "de"}).json()
    translated = {"reasons", "disclaimer", "note"}
    assert {k: v for k, v in en.items() if k not in translated} == {k: v for k, v in de.items() if k not in translated}
    assert client.get("/score", params={**q, "lang": "en"}).json() == en            # English is the default
    assert de["reasons"]["good"][0] == "67 Geschäfte und Restaurants im Umkreis von 200 m (+49 Punkte)"
    assert de["reasons"]["good"][2] == ("Bahnstation Giselastraße: 2 Min. zu Fuß (168 m), "
                                        "8 Bushaltestellen im Umkreis von 300 m (+15 Punkte)")
    assert de["reasons"]["risk"] == ["9 Cafés im Umkreis von 300 m, davon 3 näher als 100 m"]
    assert de["note"] == "Kartendaten vom 17. Dez. 2026."


def test_german_grammar_and_numbers():
    assert texts.number(7710, "de") == "7.710" and texts.number(7710) == "7,710"
    assert texts.counted_type("cafe", 1, "de") == "Café" and texts.counted_type("cafe", 2, "de") == "Cafés"
    raw = {"shops": 1, "bus_stops": 1, "nearest_station": None, "competition": 1, "competitors_within_100m": 0}
    assert scoring._factor_text("transit", raw, "cafe", "de") == (
        "Keine Bahnstation im Umkreis von 600 m, 1 Bushaltestelle im Umkreis von 300 m")
    assert scoring._factor_text("competition", raw, "pub", "de") == "1 Kneipe im Umkreis von 300 m"


def test_german_types_compare_and_unknown_language():
    types = {t["type"]: t for t in client.get("/business-types", params={"lang": "de"}).json()}
    assert types["butcher"]["label"] == "Metzgerei"
    assert types["car_repair"]["reliability_note"].startswith("diese Branche")
    r = client.post("/compare", params={"lang": "de"}, json={"addresses": [LEO, "Herzogstraße 61, München"], "type": "bakery"})
    assert all(x["label"] == "Bäckerei" for x in r.json()["results"])
    assert client.get("/business-types", params={"lang": "fr"}).status_code == 422


@needs_model
def test_german_match_has_the_same_ranking():
    q = {"address": LEO, "previous_use": "cafe"}
    en, de = client.get("/match", params=q).json(), client.get("/match", params={**q, "lang": "de"}).json()
    numbers = ("type", "chance", "vs_average", "fit", "area_score")
    assert [[r[k] for k in numbers] for r in en["ranking"]] == [[r[k] for k in numbers] for r in de["ranking"]]
    assert [len(r["reasons"]) for r in en["ranking"]] == [len(r["reasons"]) for r in de["ranking"]]
    assert next(r for r in de["ranking"] if r["type"] == "cafe")["reasons"][0] == "Vorherige Nutzung: Café"
    uses = {u["value"]: u["label"] for u in client.get("/previous-uses", params={"lang": "de"}).json()}
    assert uses["none"] == "Nicht bekannt"
