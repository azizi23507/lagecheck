"""Writes docs/usability/README.md: the usability results, read from our Google Sheet.

    python analysis/usability_results.py             reads the Sheet
    python analysis/usability_results.py file.xlsx   reads a downloaded copy instead

Started by .github/workflows/usability.yml. Needs openpyxl.
The Sheet must stay shared by link, or GitHub can't read it.
SUS = System Usability Scale (Brooke 1996): 10 statements from 1 to 5, a score from 0 to 100.
"""
from __future__ import annotations

import io
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

from openpyxl import load_workbook

README = Path(__file__).resolve().parent.parent / "docs" / "usability" / "README.md"
SHEET = "https://docs.google.com/spreadsheets/d/1npsT4h_m-uuWCs8b1oo2XED1JDnwjzNRGXIki5Z2Ako"
WRITTEN_ANSWERS = False    # only True when both forms tell people that their answers are public
FORMS = {"English": "https://docs.google.com/forms/d/e/1FAIpQLScknBedVVcGoA6v5H3I9UL99Dkz8hT3EvxRy4_KODFa7eWwqA/viewform",
         "German": "https://docs.google.com/forms/d/e/1FAIpQLScVNAjb2bjlA1JJjOWXQlLDtdtA88_e_dWO5JRXOZG-50vs3A/viewform"}

# answers of the German form -> the English word
WORDS = {"Gründung oder Inhaber/in": "Founder or owner", "Makler/in": "Broker", "Vermieter/in": "Landlord", "Student/in": "Student",
         "Andere": "Other", "Ja": "Yes", "Teilweise": "Partly", "Nein": "No"}
ROLES = ["Founder or owner", "Broker", "Landlord", "Student", "Other"]
DONE = ["Yes", "Partly", "No"]
TASKS = ["1. Score", "2. For and against", "3. Compare", "4. Empty store", "5. Report"]
RESULTS = ["Alone", "With problems", "Not done"]
OWN = ["Hardest part", "What was missing", "Would use it when", "Report worth (euros)"]


def sus(answers: list, allow_empty: int = 0) -> float | None:
    """The score, or None if statements are missing. One empty statement on paper counts as 3, the middle."""
    numbers = [a if isinstance(a, (int, float)) and 1 <= a <= 5 else None for a in answers]
    if numbers.count(None) > allow_empty:
        return None
    filled = [3 if a is None else a for a in numbers]
    return 2.5 * (sum(filled[0::2]) - 5 + 25 - sum(filled[1::2]))


def read_sheet() -> bytes:
    if len(sys.argv) > 1:
        return Path(sys.argv[1]).read_bytes()
    with urllib.request.urlopen(f"{SHEET}/export?format=xlsx", timeout=60) as res:
        data = res.read()
    if not data.startswith(b"PK"):
        raise ValueError("no Excel file")          # the login page: the Sheet is not shared
    return data


def people(data: bytes) -> tuple[list[dict], list[dict]]:
    """Everyone in the tabs "Online" and "Face to face". Empty rows are left out."""
    wb = load_workbook(io.BytesIO(data), data_only=True)

    def rows(tab: str, width: int) -> list[list]:
        return [[WORDS.get(v, v) for v in (*r, *[None] * width)[:width]] for r in wb[tab].iter_rows(min_row=2, values_only=True)]

    online = [{"date": r[0], "role": r[2], "done": r[4], "score": sus(r[5:15]), "own": r[16:20]}
              for r in rows("Online", 20) if any(r[5:15])]
    paper = [{"code": r[0], "role": r[2], "tasks": r[5:10], "score": sus(r[11:21], 1), "own": r[22:27]}
             for r in rows("Face to face", 27) if any(r[5:10]) or any(r[11:21])]
    return online, paper


def group(people: list[dict], role: str | None = None) -> dict:
    scores = [p["score"] for p in people if p["score"] is not None and role in (None, p["role"])]
    return {"n": len(scores), "avg": sum(scores) / len(scores) if scores else None,
            "min": min(scores, default=None), "max": max(scores, default=None)}


def md(value) -> str:
    """Text of strangers in a Markdown table: no links, pictures or HTML."""
    return re.sub(r"([\\`*_{}\[\]<>()#+\-.!|~:@/&])", r"\\\1", " ".join(str("" if value is None else value).split()))


def table(names: list[str], rows: list[list], right: int = 1) -> str:
    line = lambda cells: "| " + " | ".join(cells) + " |"
    return "\n".join([line(names), line(["---"] * right + ["---:"] * (len(names) - right)), *(line([str(c) for c in r]) for r in rows)])


def num(v) -> str:
    return "–" if v is None else f"{v + 1e-9:.1f}"


def readme(online: list[dict], paper: list[dict]) -> str:
    o, p = group(online), group(paper)
    own = OWN if WRITTEN_ANSWERS else []
    forms = " and ".join(f"[{name}]({url})" for name, url in FORMS.items())
    # answers with this word in a text show how it works; the note goes away with the last of them
    examples = sum(any("EXAMPLE" in str(text) for text in x["own"]) for x in online + paper)
    parts = [
        "# Usability results",
        *([f"> **Contains {examples} example answers to show how it works.** Real answers are being collected."] if examples else []),
        f"**[Open the results in Google Sheets]({SHEET}/edit)**: every answer and all calculations.",
        "This page updates itself from our Google Sheet, usually within an hour after a new answer.",
        f"**Online** are answers from our questionnaire in {forms}. **Face to face** are people we watched while they did five tasks. "
        "The two groups stay apart, because one was watched and the other was not. No names are asked or saved.",
        "## SUS score",
        table(["", "Online", "Face to face"], [["People", o["n"], p["n"]], ["**Average**", f"**{num(o['avg'])}**", f"**{num(p['avg'])}**"],
                                                 ["Lowest", num(o["min"]), num(p["min"])], ["Highest", num(o["max"]), num(p["max"])]]),
        "## How the score is calculated",
        "The score is the System Usability Scale (SUS). People rate 10 statements from 1 (strongly disagree) to 5 (strongly agree). "
        "The odd statements are positive (\"I thought Lagecheck was easy to use\"), the even ones negative (\"I found Lagecheck unnecessarily complex\").",
        "- Statements 1, 3, 5, 7, 9: rating minus 1\n- Statements 2, 4, 6, 8, 10: 5 minus rating\n- Add up all 10 and multiply by 2.5",
        "The result is between 0 and 100. It is not a percentage: the average across many products is about 68. "
        "On paper, one empty statement counts as 3; with more than one empty there is no score. The more people, the more reliable the average.",
    ]
    by_role = [[role, a["n"], num(a["avg"]), b["n"], num(b["avg"])] for role in ROLES
               for a, b in [(group(online, role), group(paper, role))] if a["n"] or b["n"]]
    if by_role:
        parts += ["## By role", table(["Role", "Online: people", "Average", "Face to face: people", "Average"], by_role)]
    if online:
        parts += ["## Online answers",
                  "Could they do all three things? " + ", ".join(f"{d}: {sum(x['done'] == d for x in online)}" for d in DONE),
                  table(["Date", "Role", "SUS score", *own],
                        [[f"{x['date']:%b} {x['date'].day}" if hasattr(x["date"], "day") else md(x["date"]), md(x["role"]), num(x["score"]),
                          *(map(md, x["own"]) if own else [])] for x in reversed(online)], right=3 + len(own))]
    if paper:
        quote = [*own, "Quote"] if own else []
        parts += ["## Face to face",
                  table(["Task", *RESULTS], [[t, *(sum(x["tasks"][i] == r for x in paper) for r in RESULTS)] for i, t in enumerate(TASKS)]),
                  table(["Code", "Role", "SUS score", *quote],
                        [[md(x["code"]), md(x["role"]), num(x["score"]), *(map(md, x["own"]) if own else [])] for x in paper], right=3 + len(quote))]
    return "\n\n".join(parts) + "\n"


def main() -> None:
    try:
        data = read_sheet()
    except (urllib.error.URLError, TimeoutError, ValueError) as e:      # keep the old page; the next run tries again
        print(f"::warning::The Google Sheet could not be read ({type(e).__name__}). Is it still shared with a link?")
        return
    online, paper = people(data)
    README.parent.mkdir(parents=True, exist_ok=True)
    README.write_text(readme(online, paper), encoding="utf-8", newline="\n")
    print(f"{group(online)['n']} online, {group(paper)['n']} face to face")


if __name__ == "__main__":
    main()
