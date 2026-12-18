# Data importers (next step)

Scripts that download open data once and load it into PostGIS. Run them again on a schedule.

| Script | Source | Update |
|---|---|---|
| `import_osm.py` | Geofabrik Oberbayern extract (OpenStreetMap) | weekly or monthly |
| `import_zensus.py` | Zensus 2022, 100 m grid (residents, age, rent) | once |
| `import_gtfs.py` | MVV / gtfs.de timetables (stops, departures per hour) | when timetables change |
| `import_city.py` | opendata.muenchen.de (pedestrian zones, construction) | monthly |

When these exist, `app/data_source.py` switches from the Munich tables in `app/data/` to database queries, with the same return format.
