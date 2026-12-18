"""final_landlord_test_v2.py with the official Bavarian buildings instead of OpenStreetMap.

Reads munich_hausumringe.csv: footprints from the Hausumringe; oi, gfk and floors
from the LoD2 building model (Bayerische Vermessungsverwaltung, CC BY 4.0).
Nothing else changes: same cases, models, folds and bootstrap.

Run in Lagecheck_data, with the tests folder on the import path:
    python tests/final_landlord_test_v2_official.py
"""
import numpy as np
import pandas as pd

import building_test as BT
import final_landlord_test_v2 as v2
import location_test as lt

GROUPS = ["residential", "mixed", "commercial", "office", "industrial", "public", "other"]


def group(gfk):
    """Official code such as '31001_1000' -> one of the seven groups."""
    kind, _, code = str(gfk).partition("_")
    if kind != "31001" or not code.isdigit():
        return "other"                              # no match, or a roof or wall (51009) and not a building
    c = int(code)
    if 1100 <= c < 1300 or 2310 <= c < 2330:
        return "mixed"
    if 1000 <= c < 1100:
        return "residential"
    if 2020 <= c < 2050:
        return "office"                             # offices, banks, insurance
    if 2000 <= c < 2100:
        return "commercial"                         # 2000 = any business or trade, not split further
    if 2100 <= c < 3000:
        return "industrial"                         # production, storage, garages, utilities, farming
    if 3000 <= c < 4000:
        return "public"
    return "other"                                  # 9998 = not specified


def load_official(_path):
    b = pd.read_csv("munich_hausumringe.csv", dtype={"gfk": str})
    p0 = lt.xy(b.min_lon.values, b.min_lat.values)
    p1 = lt.xy(b.max_lon.values, b.max_lat.values)
    return pd.DataFrame({"x0": p0[:, 0], "y0": p0[:, 1], "x1": p1[:, 0], "y1": p1[:, 1],
                         "area": np.maximum(b.area_m2.values, 1.0), "levels": b.floors.astype(float),
                         "kind": b.gfk.map(group)})


BT.load_buildings = load_official
BT.KIND = {g: set() for g in GROUPS if g != "other"}    # v2 adds "other" and "none" itself

if __name__ == "__main__":
    v2.main()
