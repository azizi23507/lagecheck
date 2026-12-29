"""POST /rating: checks, limits, and the way to GitHub. No test calls the real GitHub."""
import json

import httpx
import pytest
from fastapi.testclient import TestClient

from app import db, rating
from app.main import app

client = TestClient(app)
ANSWER = {"lang": "en", "role": "founder", "device": "phone", "done": "yes", "sus": [4, 2, 5, 1, 4, 2, 5, 2, 4, 2],
          "hardest": " Finding\n\x00 Compare "}


@pytest.fixture(autouse=True)
def github(monkeypatch):
    """A fake GitHub and a fake database table; returns the answers GitHub got."""
    got, table = [], {}
    state = {"db": True, "github": 204}

    def post(url, headers, json, timeout):
        assert url.endswith("/azizi23507/lagecheck/actions/workflows/usability.yml/dispatches")
        assert headers["Authorization"] == "Bearer test-key" and json["ref"] == "main"
        if state["github"] == 204:
            got.append(json["inputs"]["answers"])
        return httpx.Response(state["github"])

    class Now:                                       # the thread of save(), but at once
        def __init__(self, target, daemon):
            self.start = target

    monkeypatch.setattr(rating.httpx, "post", post)
    monkeypatch.setattr(rating, "Thread", Now)
    monkeypatch.setattr(db, "add_rating", lambda k, a: state["db"] and not table.update({k: a}))
    monkeypatch.setattr(db, "waiting_ratings", lambda n: list(table.items())[:n])
    monkeypatch.setattr(db, "delete_ratings", lambda keys: [table.pop(k) for k in keys] != [])
    monkeypatch.setenv("RATING_GITHUB_KEY", "test-key")
    rating._seen.clear()
    yield type("Fake", (), {"got": got, "table": table, "state": state})
    rating._seen.clear()


def test_an_answer_goes_to_github(github):
    assert client.post("/rating", json=ANSWER).json() == {"status": "ok"}
    [answer] = json.loads(github.got[0])
    assert answer["sus"] == ANSWER["sus"] and answer["hardest"] == "Finding Compare"
    assert set(answer) == {"id", "date", "lang", "role", "device", "done", "sus", "hardest", "missing", "when", "worth"}
    assert not github.table


def test_waits_until_github_answers_again(github):
    github.state["github"] = 500
    assert client.post("/rating", json=ANSWER).status_code == 200
    assert len(github.table) == 1
    github.state["github"] = 204
    client.post("/rating", json=ANSWER)
    assert len(json.loads(github.got[0])) == 2 and not github.table


def test_without_a_key_nothing_leaves(github, monkeypatch):
    monkeypatch.delenv("RATING_GITHUB_KEY")
    assert client.post("/rating", json=ANSWER).status_code == 200
    assert len(github.table) == 1 and not github.got


def test_without_a_database(github):
    github.state["db"] = False
    assert client.post("/rating", json=ANSWER).status_code == 200
    assert len(github.got) == 1
    github.state["github"] = 401
    res = client.post("/rating", json=ANSWER)
    assert res.status_code == 503 and res.json()["detail"]["code"] == "rating_not_saved"


@pytest.mark.parametrize("change", [{"sus": [3] * 9}, {"sus": [3] * 9 + [6]}, {"role": "x"}, {"hardest": "a" * 501}, {"done": None}])
def test_wrong_answers(change):
    assert client.post("/rating", json={**ANSWER, **change}).status_code == 422


def test_bots_and_too_many(github):
    assert client.post("/rating", json={**ANSWER, "website": "http://spam"}).status_code == 200
    assert not github.got
    here, other = {"X-Forwarded-For": "1.1.1.1, 172.18.0.1"}, {"X-Forwarded-For": "2.2.2.2, 172.18.0.1"}
    codes = [client.post("/rating", json=ANSWER, headers=here).status_code for _ in range(rating.PER_HOUR + 1)]
    assert codes == [200] * rating.PER_HOUR + [429]
    assert client.post("/rating", json=ANSWER, headers=other).status_code == 200


def test_the_largest_batch_fits(github):
    full = {**ANSWER, **{k: "ä\"" * 250 for k in ("hardest", "missing", "when", "worth")}}
    github.state["github"] = 500
    for i in range(rating.BATCH + 1):
        client.post("/rating", json=full, headers={"X-Forwarded-For": str(i)})
    github.state["github"] = 204
    rating.send_waiting()
    assert [len(json.loads(g)) for g in github.got] == [rating.BATCH, 1]
    assert max(map(len, github.got)) < 65_000
