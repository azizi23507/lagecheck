"""Turn a current OpenStreetMap extract from Geofabrik into the JSON files our tests used.

The 2020 files came from the Overpass API (download_more.py, download_buildings.py in
Lagecheck_data). This script writes the same files from a .osm.pbf extract, with the same
city box and the same OSM tags, in the same format (here for Munich):

    munich_biz_current.json        the 22 business types               (Overpass "out center tags")
    munich_context_current.json    schools, universities, supermarkets,
                                   offices, rail stations, bus stops   (Overpass "out center tags")
    munich_places_current.json     all shops and gastronomy            (Overpass "out center tags")
    munich_buildings_current.json  building outlines as boxes          (Overpass "out tags bb")
    munich_map_date.txt            the date of the extract, e.g. "17 Dec 2026"

As in Overpass: a node keeps its point, a way or relation gets the center of its bounding
box; an element is kept if its box touches the city box.

Run from backend/ (needs osmium, see scripts/requirements.txt):
    python scripts/extract_osm_current.py munich <Lagecheck_data>/osm_current/oberbayern-latest.osm.pbf
    python scripts/extract_osm_current.py berlin <Lagecheck_data>/osm_current/berlin-latest.osm.pbf
The files are written next to the .pbf file.
"""
from __future__ import annotations

import json
import sys
from datetime import datetime
from pathlib import Path

import osmium

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.cities import CITIES  # noqa: E402
from app.weights import BUSINESS_TYPES  # noqa: E402

GASTRO = ("restaurant", "cafe", "fast_food", "bar", "pub", "ice_cream")
KEYS = ("shop", "amenity", "office", "railway", "highway", "building")


# ---------- the Overpass queries of download_more.py and download_buildings.py ----------

def is_biz(tags: dict) -> bool:
    """nwr["k"="v"] for the 22 business types."""
    return any(tags.get(k) == v for k, v in (t["osm"] for t in BUSINESS_TYPES.values()))


def is_context(tags: dict, kind: str) -> bool:
    """Schools, universities, supermarkets, offices, rail stations (nwr) and bus stops (nodes and ways).

    The 2020 download counted bus stops as node["highway"="bus_stop"]. Since then Munich mappers
    moved most bus stops onto platform ways (64 such ways on 1 Jan 2020, 2,045 in Dec 2026), so
    nodes alone would lose more than half of the stops. Ways count with their center, as above.
    """
    if tags.get("amenity") in ("school", "university") or tags.get("shop") == "supermarket":
        return True
    if "office" in tags or tags.get("railway") == "station":
        return True
    return kind in ("node", "way") and tags.get("highway") == "bus_stop"


def is_place(tags: dict) -> bool:
    """nwr["shop"] and the gastronomy amenities."""
    return "shop" in tags or tags.get("amenity") in GASTRO


def is_building(tags: dict, kind: str) -> bool:
    """way["building"]."""
    return kind == "way" and "building" in tags


# ---------- boxes ----------

def box_of(points) -> list[float] | None:
    """[minlat, minlon, maxlat, maxlon] of (lat, lon) points, or None if there are none."""
    points = list(points)
    if not points:
        return None
    lats = [p[0] for p in points]
    lons = [p[1] for p in points]
    return [min(lats), min(lons), max(lats), max(lons)]


def touches(box: list[float], area: tuple) -> bool:
    south, west, north, east = area
    return box[0] <= north and box[2] >= south and box[1] <= east and box[3] >= west


def center(box: list[float]) -> dict:
    return {"lat": round((box[0] + box[2]) / 2, 7), "lon": round((box[1] + box[3]) / 2, 7)}


def wanted(tags: dict, kind: str) -> bool:
    return is_biz(tags) or is_context(tags, kind) or is_place(tags) or is_building(tags, kind)


# ---------- reading the extract ----------

def read_relations(pbf: Path) -> dict:
    """Relations with wanted tags and the ids of their member nodes and ways."""
    rels = {}
    for r in osmium.FileProcessor(str(pbf), osmium.osm.RELATION).with_filter(osmium.filter.KeyFilter(*KEYS)):
        tags = {t.k: t.v for t in r.tags}
        if wanted(tags, "relation"):
            rels[r.id] = {"tags": tags,
                          "nodes": [m.ref for m in r.members if m.type == "n"],
                          "ways": [m.ref for m in r.members if m.type == "w"]}
    return rels


def read_nodes_and_ways(pbf: Path, area: tuple, member_nodes: set, member_ways: set) -> tuple[dict, dict, dict, dict]:
    """Wanted nodes and ways (with their boxes), and the boxes of the relation members."""
    nodes, ways, node_pos, way_box = {}, {}, {}, {}
    fp = osmium.FileProcessor(str(pbf), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for o in fp:
        if o.is_node():
            if not o.location.valid():
                continue
            pos = (o.location.lat, o.location.lon)
            if o.id in member_nodes:
                node_pos[o.id] = pos
            if len(o.tags) == 0:
                continue
            tags = {t.k: t.v for t in o.tags}
            if wanted(tags, "node") and touches([*pos, *pos], area):
                nodes[o.id] = {"pos": pos, "tags": tags}
        else:
            if o.id not in member_ways and len(o.tags) == 0:
                continue
            box = box_of((n.location.lat, n.location.lon) for n in o.nodes if n.location.valid())
            if box is None:
                continue
            if o.id in member_ways:
                way_box[o.id] = box
            if len(o.tags) == 0:
                continue
            tags = {t.k: t.v for t in o.tags}
            if wanted(tags, "way") and touches(box, area):
                ways[o.id] = {"box": box, "tags": tags}
    return nodes, ways, node_pos, way_box


def map_date(pbf: Path) -> str:
    """Date of the extract from its header, e.g. '17 Dec 2026'."""
    stamp = osmium.io.Reader(str(pbf), osmium.osm.NOTHING).header().get("osmosis_replication_timestamp")
    when = datetime.strptime(stamp, "%Y-%m-%dT%H:%M:%SZ")
    return f"{when.day} {when:%b %Y}"


def main(city: str, pbf: Path) -> None:
    out_dir = pbf.parent
    area = CITIES[city]["box"]
    rels = read_relations(pbf)
    member_nodes = {n for r in rels.values() for n in r["nodes"]}
    member_ways = {w for r in rels.values() for w in r["ways"]}
    nodes, ways, node_pos, way_box = read_nodes_and_ways(pbf, area, member_nodes, member_ways)

    elements = []                                   # (kind, id, center or point, box, tags)
    for i, n in nodes.items():
        elements.append(("node", i, {"lat": round(n["pos"][0], 7), "lon": round(n["pos"][1], 7)}, None, n["tags"]))
    for i, w in ways.items():
        elements.append(("way", i, center(w["box"]), w["box"], w["tags"]))
    for i, r in rels.items():
        corners = [node_pos[n] for n in r["nodes"] if n in node_pos]
        for w in r["ways"]:
            if w in way_box:
                b = way_box[w]
                corners += [(b[0], b[1]), (b[2], b[3])]
        box = box_of(corners)
        if box is not None and touches(box, area):
            elements.append(("relation", i, center(box), box, r["tags"]))

    def point_file(name: str, keep) -> int:
        els = []
        for kind, i, pos, _, tags in elements:
            if keep(tags, kind):
                e = {"type": kind, "id": i}
                e.update(pos if kind == "node" else {"center": pos})
                e["tags"] = tags
                els.append(e)
        (out_dir / name).write_text(json.dumps({"version": 0.6, "generator": f"extract_osm_current.py from {pbf.name}",
                                                "elements": els}, ensure_ascii=False), encoding="utf-8")
        return len(els)

    counts = {
        f"{city}_biz_current.json": point_file(f"{city}_biz_current.json", lambda t, k: is_biz(t)),
        f"{city}_context_current.json": point_file(f"{city}_context_current.json", is_context),
        f"{city}_places_current.json": point_file(f"{city}_places_current.json", lambda t, k: is_place(t)),
    }
    buildings = [{"id": i, "bounds": {"minlat": round(b[0], 7), "minlon": round(b[1], 7),
                                      "maxlat": round(b[2], 7), "maxlon": round(b[3], 7)}, "tags": tags}
                 for kind, i, _, b, tags in elements if is_building(tags, kind)]
    (out_dir / f"{city}_buildings_current.json").write_text(json.dumps({"elements": buildings}, ensure_ascii=False),
                                                           encoding="utf-8")
    counts[f"{city}_buildings_current.json"] = len(buildings)
    date = map_date(pbf)
    (out_dir / f"{city}_map_date.txt").write_text(date + "\n", encoding="utf-8")

    print(f"map date {date}")
    for name, n in counts.items():
        print(f"  {name}: {n} elements, {(out_dir / name).stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    if len(sys.argv) != 3 or sys.argv[1] not in CITIES:
        sys.exit(f"usage: python scripts/extract_osm_current.py {'|'.join(CITIES)} <path to the .osm.pbf>")
    main(sys.argv[1], Path(sys.argv[2]))
