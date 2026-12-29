"""The usability results: docs/usability/Lagecheck_Usability_Results.xlsx and the README.md next to it.

The file is the place where the answers are kept. New answers from the page "Rate Lagecheck" are added
as rows, everything people changed in the file stays. The README shows the same numbers on GitHub.

    python analysis/usability_results.py                 creates or refreshes both files
    python analysis/usability_results.py answers.json    adds the answers in the list first

Started by .github/workflows/usability.yml. Needs openpyxl.
SUS = System Usability Scale (Brooke 1996): 10 statements from 1 to 5, a score from 0 to 100.
"""
from __future__ import annotations

import json
import re
import sys
import zipfile
from datetime import date
from pathlib import Path
from xml.sax.saxutils import escape

from openpyxl import Workbook, load_workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.worksheet.datavalidation import DataValidation

FOLDER = Path(__file__).resolve().parent.parent / "docs" / "usability"
XLSX = FOLDER / "Lagecheck_Usability_Results.xlsx"
README = FOLDER / "README.md"
# GitHub shows no Excel files; Microsoft's viewer opens public ones in the browser
VIEWER = ("https://view.officeapps.live.com/op/view.aspx?src=https%3A%2F%2Fraw.githubusercontent.com%2Fazizi23507%2Flagecheck"
          f"%2Fmain%2Fdocs%2Fusability%2F{XLSX.name}")

ROLES = {"founder": "Founder or owner", "broker": "Broker", "landlord": "Landlord", "student": "Student", "other": "Other"}
DEVICES = {"phone": "Phone", "laptop": "Laptop", "tablet": "Tablet"}
DONE = {"yes": "Yes", "partly": "Partly", "no": "No"}
LANGS = {"en": "English", "de": "German"}
TASKS = ["1. Score", "2. For and against", "3. Compare", "4. Empty store", "5. Report"]
RESULTS = ["Alone", "With problems", "Not done"]
OWN = ["Hardest part", "What was missing", "Would use it when", "Report worth (euros)"]
STATEMENTS = [f"S{n}" for n in range(1, 11)]

ONLINE = ["Date", "Language", "Role", "Device", "Did all three", *STATEMENTS, "SUS score", *OWN, "ID"]
PAPER = ["Code", "Date", "Role", "Device", "Language", *TASKS, "Minutes", *STATEMENTS, "SUS score", *OWN, "Quote"]
O_FIRST, O_SCORE, O_ID = 6, 16, 21          # columns in Online: S1, SUS score, ID
P_FIRST, P_SCORE = 12, 22                   # columns in Face to face
LAST = 1000                                 # the formulas in Summary look at rows 2 to 1000

ARIAL = "Arial"
HEAD = {"font": Font(name=ARIAL, bold=True, color="FFFFFF"), "fill": PatternFill("solid", fgColor="0D2236"),
        "alignment": Alignment(wrap_text=True, vertical="center")}
FILL_IN = PatternFill("solid", fgColor="FFF2CC")


def col(n: int) -> str:
    return chr(64 + n) if n <= 26 else "A" + chr(64 + n - 26)


def sus(answers: list, allow_empty: int = 0) -> float | None:
    """The score, or None if statements are missing. One empty statement on paper counts as 3, the middle."""
    numbers = [a if isinstance(a, (int, float)) and 1 <= a <= 5 else None for a in answers]
    if numbers.count(None) > allow_empty:
        return None
    filled = [3 if a is None else a for a in numbers]
    return 2.5 * (sum(filled[0::2]) - 5 + 25 - sum(filled[1::2]))


def score_formula(row: int, first: int, least: int) -> str:
    c = [f"{col(first + i)}{row}" for i in range(10)]
    odd, even, block = ",".join(c[0::2]), ",".join(c[1::2]), f"{c[0]}:{c[-1]}"
    return (f'=IF(COUNT({block})<{least},"",2.5*(SUM({odd})-COUNT({odd})+5*COUNT({even})-SUM({even})'
            f'+2*(10-COUNT({block}))))')


# ---------- the empty file ----------

def head(ws, row: int, names: list[str]) -> None:
    for i, name in enumerate(names, 1):
        cell = ws.cell(row, i, name)
        cell.font, cell.fill, cell.alignment = HEAD["font"], HEAD["fill"], HEAD["alignment"]


def choice(ws, cells: str, values) -> None:
    rule = DataValidation(type="list", formula1='"' + ",".join(values) + '"', allow_blank=True, showErrorMessage=True)
    ws.add_data_validation(rule)
    rule.add(cells)


def new_file() -> Workbook:
    wb = Workbook()
    summary(wb.active)

    online = wb.create_sheet("Online")
    head(online, 1, ONLINE)
    online["A1"].comment = Comment("New answers from the page Rate Lagecheck are added here by themselves.", "Lagecheck")
    widths(online, {1: 12, 3: 18, 5: 12, **{O_FIRST + i: 5 for i in range(10)}, O_SCORE: 9, **{17 + i: 34 for i in range(4)}, O_ID: 11})
    online.freeze_panes = "A2"

    paper = wb.create_sheet("Face to face")
    head(paper, 1, PAPER)
    paper["A1"].comment = Comment("Fill in the yellow cells, one row per paper sheet. No names, only the code. The score fills itself.", "Lagecheck")
    for row in range(2, 17):
        paper.cell(row, 1, f"P{row - 1}")
        for c in range(2, len(PAPER) + 1):
            if c != P_SCORE:
                paper.cell(row, c).fill = FILL_IN
    choice(paper, "C2:C16", ROLES.values())
    choice(paper, "D2:D16", DEVICES.values())
    choice(paper, "E2:E16", LANGS.values())
    choice(paper, "F2:J16", RESULTS)
    numbers = DataValidation(type="whole", operator="between", formula1="1", formula2="5", allow_blank=True,
                             showErrorMessage=True, error="A number from 1 to 5")
    paper.add_data_validation(numbers)
    numbers.add("L2:U16")
    widths(paper, {1: 7, 2: 12, 3: 18, **{6 + i: 15 for i in range(5)}, **{P_FIRST + i: 5 for i in range(10)}, P_SCORE: 9,
                   **{23 + i: 34 for i in range(5)}})
    paper.freeze_panes = "B2"
    return wb


def widths(ws, by_column: dict[int, float]) -> None:
    for c, width in by_column.items():
        ws.column_dimensions[col(c)].width = width


def summary(ws) -> None:
    ws.title = "Summary"
    ws["A1"] = "Lagecheck: usability results"
    ws["A1"].font = Font(name=ARIAL, bold=True, size=18)
    ws["A2"] = ("SUS score from 0 to 100, not a percentage. The average of many products is about 68. "
                "The two groups stay apart: one was watched, the other was not.")
    o, p = f"Online!$P$2:$P${LAST}", f"'Face to face'!$V$2:$V${LAST}"
    for row, title in ((4, "SUS score"), (11, "By role"), (19, "Online: could they do all three things?"), (25, "Face to face: the five tasks")):
        ws.cell(row, 1, title).font = Font(name=ARIAL, bold=True, size=13)
    head(ws, 5, ["", "Online", "Face to face"])
    for row, (name, fn) in enumerate([("People", None), ("Average", "AVERAGE"), ("Lowest", "MIN"), ("Highest", "MAX")], 6):
        ws.cell(row, 1, name)
        for c, scores in ((2, o), (3, p)):
            ws.cell(row, c, f"=COUNT({scores})" if fn is None else f'=IF(COUNT({scores})=0,"",{fn}({scores}))')
            if fn:
                ws.cell(row, c).number_format = "0.0"
    head(ws, 12, ["Role", "Online: people", "Online: average", "Face to face: people", "Face to face: average"])
    for row, role in enumerate(ROLES.values(), 13):
        ws.cell(row, 1, role)
        for c, sheet, scores in ((2, "Online", o), (4, "'Face to face'", p)):
            roles = f"{sheet}!$C$2:$C${LAST}"
            ws.cell(row, c, f'=COUNTIFS({roles},$A{row},{scores},">=0")')
            ws.cell(row, c + 1, f'=IF({col(c)}{row}=0,"",SUMIF({roles},$A{row},{scores})/{col(c)}{row})').number_format = "0.0"
    head(ws, 20, ["Answer", "People"])
    for row, done in enumerate(DONE.values(), 21):
        ws.cell(row, 1, done)
        ws.cell(row, 2, f"=COUNTIF(Online!$E$2:$E${LAST},$A{row})")
    head(ws, 26, ["Task", *RESULTS])
    for i, task in enumerate(TASKS):
        ws.cell(27 + i, 1, task)
        for c in (2, 3, 4):
            ws.cell(27 + i, c, f"=COUNTIF('Face to face'!${col(6 + i)}$2:${col(6 + i)}${LAST},{col(c)}$26)")
    widths(ws, {1: 38, 2: 17, 3: 17, 4: 21, 5: 21})


# ---------- new answers ----------

def text_cell(ws, row: int, column: int, value: str) -> None:
    """Text of strangers: always text, also if it starts with "=" and looks like a formula."""
    cell = ws.cell(row, column, re.sub(r"[\x00-\x08\x0b-\x1f]", " ", str(value)))
    cell.data_type = "s"
    cell.quotePrefix = True
    cell.alignment = Alignment(wrap_text=True, vertical="top")


def last_row(ws) -> int:
    return max((r for r in range(2, ws.max_row + 1) if any(ws.cell(r, c).value not in (None, "") for c in range(1, 16))), default=1)


def add(wb: Workbook, answers: list[dict]) -> int:
    ws = wb["Online"]
    known = {ws.cell(r, O_ID).value for r in range(2, ws.max_row + 1)}
    added = 0
    for a in answers:
        if a["id"] in known:
            continue
        known.add(a["id"])
        row = last_row(ws) + 1
        ws.cell(row, 1, date.fromisoformat(a["date"])).number_format = "mmm d, yyyy"
        for c, value in ((2, LANGS[a["lang"]]), (3, ROLES[a["role"]]), (4, DEVICES[a["device"]]), (5, DONE[a["done"]]), (O_ID, a["id"])):
            ws.cell(row, c, value)
        for i, n in enumerate(a["sus"]):
            ws.cell(row, O_FIRST + i, int(n))
        for i, key in enumerate(("hardest", "missing", "when", "worth")):
            if a.get(key):
                text_cell(ws, row, O_SCORE + 1 + i, a[key])
        added += 1
    return added


# ---------- numbers ----------

def read(wb: Workbook) -> tuple[list[dict], list[dict]]:
    """All people of both groups, and a score formula in every row that has answers."""
    online, paper = [], []
    ws = wb["Online"]
    for r in range(2, last_row(ws) + 1):
        ws.cell(r, O_SCORE, score_formula(r, O_FIRST, 10)).number_format = "0.0"
        numbers = [ws.cell(r, O_FIRST + i).value for i in range(10)]
        online.append({"row": r, "date": ws.cell(r, 1).value, "role": ws.cell(r, 3).value, "done": ws.cell(r, 5).value, "sus": numbers,
                       "score": sus(numbers), "own": [ws.cell(r, O_SCORE + 1 + i).value or "" for i in range(4)]})
    ws = wb["Face to face"]
    for r in range(2, ws.max_row + 1):
        ws.cell(r, P_SCORE, score_formula(r, P_FIRST, 9)).number_format = "0.0"
        numbers = [ws.cell(r, P_FIRST + i).value for i in range(10)]
        paper.append({"row": r, "code": ws.cell(r, 1).value, "role": ws.cell(r, 3).value, "tasks": [ws.cell(r, 6 + i).value for i in range(5)],
                      "sus": numbers, "score": sus(numbers, 1), "own": [ws.cell(r, P_SCORE + 1 + i).value or "" for i in range(5)]})
    for sheet in wb:
        for row in sheet.iter_rows():
            for cell in row:
                if cell.value is not None and cell.font.name != ARIAL:
                    cell.font = Font(name=ARIAL, bold=cell.font.bold, color=cell.font.color, size=cell.font.size)
    return online, paper


def group(people: list[dict], role: str | None = None) -> dict:
    scores = [p["score"] for p in people if p["score"] is not None and role in (None, p["role"])]
    return {"n": len(scores), "avg": sum(scores) / len(scores) if scores else None,
            "min": min(scores, default=None), "max": max(scores, default=None)}


def results(online: list[dict], paper: list[dict]) -> dict:
    """What the formulas in the file give, for the README and for programs that show a file without calculating it."""
    values = {}
    o, p = group(online), group(paper)
    for row, key in ((6, "n"), (7, "avg"), (8, "min"), (9, "max")):
        values["Summary", f"B{row}"], values["Summary", f"C{row}"] = o[key], p[key]
    for row, role in enumerate(ROLES.values(), 13):
        a, b = group(online, role), group(paper, role)
        values.update({("Summary", f"B{row}"): a["n"], ("Summary", f"C{row}"): a["avg"],
                       ("Summary", f"D{row}"): b["n"], ("Summary", f"E{row}"): b["avg"]})
    for row, done in enumerate(DONE.values(), 21):
        values["Summary", f"B{row}"] = sum(x["done"] == done for x in online)
    for i in range(5):
        for c, result in zip("BCD", RESULTS):
            values["Summary", f"{c}{27 + i}"] = sum(x["tasks"][i] == result for x in paper)
    for x in online:
        values["Online", f"{col(O_SCORE)}{x['row']}"] = x["score"]
    for x in paper:
        values["Face to face", f"{col(P_SCORE)}{x['row']}"] = x["score"]
    return values


def save(wb: Workbook, values: dict) -> None:
    """openpyxl saves formulas without their results. A preview or Excel's protected view would
    show empty cells, so the results are written into the file too. Excel calculates them again."""
    raw = XLSX.with_suffix(".tmp")
    wb.save(raw)
    files = {f"xl/worksheets/sheet{i}.xml": name for i, name in enumerate(wb.sheetnames, 1)}
    with zipfile.ZipFile(raw) as old, zipfile.ZipFile(XLSX, "w", zipfile.ZIP_DEFLATED) as new:
        for item in old.namelist():
            data = old.read(item)
            if item in files:
                def with_value(m: re.Match) -> str:
                    v = values.get((files[item], m[1]))
                    kind, text = ("", repr(v)) if isinstance(v, (int, float)) else (' t="str"', escape(v or ""))
                    return f'<c r="{m[1]}"{m[2]}{kind}><f>{m[3]}</f><v>{text}</v></c>'
                data = re.sub(r'<c r="([A-Z]+\d+)"((?: s="\d+")?)><f>(.*?)</f><v ?(?:/>|></v>)</c>', with_value, data.decode()).encode()
            new.writestr(item, data)
    raw.unlink()


# ---------- the page on GitHub ----------

def md(value) -> str:
    """Text of strangers in a Markdown table: no links, pictures or HTML."""
    return re.sub(r"([\\`*_{}\[\]<>()#+\-.!|~:@/&])", r"\\\1", " ".join(str(value).split()))


def table(names: list[str], rows: list[list], right: int = 1) -> str:
    line = lambda cells: "| " + " | ".join(cells) + " |"
    return "\n".join([line(names), line(["---"] * right + ["---:"] * (len(names) - right)), *(line([str(c) for c in r]) for r in rows)])


def num(v) -> str:
    return "–" if v is None else f"{v + 1e-9:.1f}"


def readme(online: list[dict], paper: list[dict]) -> str:
    o, p = group(online), group(paper)
    parts = [
        "# Usability results",
        "This page is written by a script; change the Excel file, not this page.",
        f"**[Open the Excel file in the browser]({VIEWER})** (Microsoft's viewer, up to a few minutes behind) or "
        f"**[download it]({XLSX.name}?raw=true)**: all answers, all ratings and the formulas.",
        "The score is the System Usability Scale (SUS): 10 statements, rated from 1 to 5, give a score from 0 to 100. It is not a percentage; "
        "the average across many products is about 68. **Online** are answers from the page [Rate Lagecheck](https://getlagecheck.duckdns.org/rate). "
        "**Face to face** are people we watched while they did five tasks. The more people, the more reliable the score.",
        "## SUS score",
        table(["", "Online", "Face to face"], [["People", o["n"], p["n"]], ["**Average**", f"**{num(o['avg'])}**", f"**{num(p['avg'])}**"],
                                                 ["Lowest", num(o["min"]), num(p["min"])], ["Highest", num(o["max"]), num(p["max"])]]),
    ]
    by_role = [[role, a["n"], num(a["avg"]), b["n"], num(b["avg"])] for role in ROLES.values()
               for a, b in [(group(online, role), group(paper, role))] if a["n"] or b["n"]]
    if by_role:
        parts += ["## By role", table(["Role", "Online: people", "Average", "Face to face: people", "Average"], by_role)]
    if online:
        parts += ["## Online answers",
                  "Could they do all three things? " + ", ".join(f"{d}: {sum(x['done'] == d for x in online)}" for d in DONE.values()),
                  table(["Date", "Role", "SUS score", *OWN],
                        [[f"{x['date']:%b} {x['date'].day}" if hasattr(x["date"], "day") else md(x["date"] or ""), md(x["role"] or ""), num(x["score"]),
                          *map(md, x["own"])] for x in reversed(online)], right=7)]
    watched = [x for x in paper if x["score"] is not None or any(x["tasks"])]
    if watched:
        parts += ["## Face to face",
                  table(["Task", *RESULTS], [[t, *(sum(x["tasks"][i] == r for x in paper) for r in RESULTS)] for i, t in enumerate(TASKS)]),
                  table(["Code", "Role", "SUS score", *OWN, "Quote"],
                        [[md(x["code"] or ""), md(x["role"] or ""), num(x["score"]), *map(md, x["own"])] for x in watched], right=8)]
    parts += ["## Changing the file",
              "Download the newest Excel file, change it, and upload it to this folder with the same name (**Add file → Upload files**). "
              "This page then updates by itself. Upload soon after the download: an answer that arrived in between is not in your copy."]
    return "\n\n".join(parts) + "\n"


def main() -> None:
    answers = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8")) if len(sys.argv) > 1 else []
    FOLDER.mkdir(parents=True, exist_ok=True)
    wb = load_workbook(XLSX) if XLSX.exists() else new_file()
    added = add(wb, answers)
    online, paper = read(wb)
    for row, height in ((1, 27), (12, 30)):          # some programs do not fit these rows by themselves
        wb["Summary"].row_dimensions[row].height = height
    save(wb, results(online, paper))
    README.write_text(readme(online, paper), encoding="utf-8", newline="\n")
    print(f"{added} new, {group(online)['n']} online, {group(paper)['n']} face to face")


if __name__ == "__main__":
    main()
