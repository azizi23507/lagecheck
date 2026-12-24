"""The backend must give the same numbers as the original test scripts.

tests/fixtures/script_values.json is written by scripts/make_test_values.py with
the scripts in Lagecheck_data/tests (location_test.py, landlord_test.py,
model_analysis.py, final_landlord_test_v2.py), not with the backend code.
"""
import json
from pathlib import Path

import numpy as np
import pytest

from app import data_source as ds
from app.weights import BUSINESS_TYPES


@pytest.fixture(autouse=True, scope="module")
def map_2020():
    """The test scripts ran on the map of 1 Jan 2020: compare on the 2020 tables, then switch back."""
    ds.use_data_dir(ds.DATA_2020_DIR)
    yield
    ds.use_data_dir(ds.APP_DATA_DIR)


VALUES = json.loads((Path(__file__).parent / "fixtures" / "script_values.json").read_text(encoding="utf-8"))
S1, S2 = VALUES["service1"], VALUES["service2"]


def test_same_reference_squares():
    g = ds.grid()
    assert len(g["xy"]) == S1["grid_squares"] == 6108
    for t in BUSINESS_TYPES:
        mine = {"shops": sum(g["R"][t]), "residents": sum(g["P"]), "magnets": sum(g["M"]),
                "transit": sum(g["T"]), "competition": sum(g["D"][t])}
        for k, v in S1["grid_sums"][t].items():
            assert mine[k] == pytest.approx(v, rel=1e-9), (t, k)


@pytest.mark.parametrize("point", S1["points"], ids=[p["name"] for p in S1["points"]])
def test_factors_and_scores_at_points(point):
    assert ds.city_at(point["lat"], point["lon"]) == "munich"
    for t, expected in point["types"].items():
        ev = ds.evaluate(point["lat"], point["lon"], t)
        for k, v in expected["raw"].items():
            assert ev["raw"][k] == pytest.approx(v, abs=1e-6), (t, k)
        for k, v in expected["factors"].items():
            assert ev["values"][k] == pytest.approx(v, abs=1e-9), (t, k)
        assert ev["score"] == pytest.approx(expected["score"], abs=1e-9), t


def test_same_service2_location_factors():
    values = np.array(ds.grid()["landlord_factors"]["values"])
    assert values.shape == (6108, 39)
    assert values.sum(0) == pytest.approx(S2["location_factor_sums"], abs=1e-6)


@pytest.mark.skipif(not (ds.model_file("munich").exists() and (ds.DATA_2020_DIR / "munich_buildings.csv.gz").exists()),
                    reason="service 2 model not built (scripts/train_landlord.py)")
@pytest.mark.parametrize("shop", S2["shops"], ids=[s["key"] for s in S2["shops"]])
def test_saved_model_gives_script_top3(shop):
    m = ds.landlord_model()
    assert m["types"] == S2["types"] and m["n_cases"] == S2["n_cases"]
    res = ds.match(shop["lat"], shop["lon"], shop["previous_use"])
    chance = dict(zip(res["types"], res["chance"]))
    assert sorted(chance, key=lambda t: -chance[t])[:3] == shop["top3"]
    for t, v in shop["chance"].items():
        assert chance[t] == pytest.approx(v, abs=1e-5), t
