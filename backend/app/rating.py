"""Answers from the page "Rate Lagecheck": from here into the Excel file in the repository.

An answer first waits in the database. Then this module starts the GitHub workflow usability.yml, which
adds it to docs/usability/Lagecheck_Usability_Results.xlsx, and deletes it here. If GitHub does not
answer, it stays and goes along with the next answer or the next start of the app.

RATING_GITHUB_KEY: a GitHub token that may only start workflows of this repository ("Actions": write).
Without it (dev, stage, tests) answers only wait in the database, so nobody writes test answers into the real file.
"""
from __future__ import annotations

import json
import logging
import os
import re
import time
from collections import deque
from datetime import datetime, timezone
from threading import Lock, Thread
from typing import Annotated, Literal
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field

from . import db

log = logging.getLogger(__name__)

URL = "https://api.github.com/repos/{repo}/actions/workflows/usability.yml/dispatches"
REPO = "azizi23507/lagecheck"
BATCH = 15                       # answers per workflow run; GitHub takes 65,535 characters
PER_HOUR = 10                    # answers from one connection; a class in one room can share it
PER_DAY = 200                    # answers from everyone

Text = Annotated[str, Field(max_length=500)]


class Rating(BaseModel):
    lang: Literal["en", "de"] = "en"
    role: Literal["founder", "broker", "landlord", "student", "other"]
    device: Literal["phone", "laptop", "tablet"]
    done: Literal["yes", "partly", "no"]
    sus: list[Annotated[int, Field(ge=1, le=5)]] = Field(..., min_length=10, max_length=10)
    hardest: Text = ""
    missing: Text = ""
    when: Text = ""
    worth: Text = ""
    website: Text = ""           # hidden on the page: only bots fill it in


class Full(Exception):
    """Too many answers from this connection, or from everyone today."""


_sending = Lock()
_counting = Lock()
_seen: deque[tuple[float, str]] = deque()      # time and connection of the answers of the last day; only in memory


def _count(connection: str) -> None:
    now = time.monotonic()
    with _counting:
        while _seen and _seen[0][0] < now - 86400:
            _seen.popleft()
        if len(_seen) >= PER_DAY or sum(1 for t, c in _seen if c == connection and t > now - 3600) >= PER_HOUR:
            raise Full
        _seen.append((now, connection))


def save(rating: Rating, connection: str) -> bool:
    """Takes one answer. False if it could neither be stored nor sent. Raises Full."""
    if rating.website:
        return True              # a bot: it gets the same answer, nothing is saved
    _count(connection)
    answer = {"id": uuid4().hex[:12], "date": datetime.now(timezone.utc).date().isoformat(), **rating.model_dump(exclude={"website"})}
    for key in ("hardest", "missing", "when", "worth"):
        answer[key] = re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f]", " ", answer[key])).strip()
    if db.add_rating(answer["id"], json.dumps(answer, ensure_ascii=False)):
        Thread(target=send_waiting, daemon=True).start()
        return True
    return _send([answer])       # no database: try it directly


def send_waiting() -> None:
    """Sends all answers that still wait in the database."""
    with _sending:
        while os.getenv("RATING_GITHUB_KEY"):
            rows = db.waiting_ratings(BATCH)
            if not rows or not _send([json.loads(answer) for _, answer in rows]):
                return
            if not db.delete_ratings([key for key, _ in rows]):
                return


def _send(answers: list[dict]) -> bool:
    key = os.getenv("RATING_GITHUB_KEY")
    if not key:
        return False
    try:
        res = httpx.post(URL.format(repo=REPO), timeout=10,
                         headers={"Authorization": f"Bearer {key}", "Accept": "application/vnd.github+json"},
                         json={"ref": "main", "inputs": {"answers": json.dumps(answers, ensure_ascii=False)}})
        if res.is_success:
            return True
        log.warning("Rating not sent: GitHub answered %s", res.status_code)
    except httpx.HTTPError as e:
        log.warning("Rating not sent: %s", type(e).__name__)
    return False
