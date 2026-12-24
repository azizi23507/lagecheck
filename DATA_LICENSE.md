# Data licenses

The code is under the [MIT License](LICENSE). The data and the trained model are not: they come from the open data sources below and keep their licenses.

## Which license applies to which file

`<city>` is `munich` or `berlin`.

| File | Made from | License |
|---|---|---|
| `backend/app/data/<city>_points.csv.gz` | OpenStreetMap | ODbL 1.0 |
| `backend/app/data/<city>_buildings.csv.gz` | OpenStreetMap | ODbL 1.0 |
| `backend/app/data/<city>_grid.json.gz` | OpenStreetMap and Zensus 2022 | ODbL 1.0; credit Destatis too |
| `backend/app/data/<city>_population.csv.gz` | Zensus 2022 | Datenlizenz Deutschland, Namensnennung, 2.0 |
| `backend/app/data/osm_2020/` | the same tables for the map of Jan 1, 2020 | as above |
| `backend/app/models/landlord_<city>.joblib` | trained on OpenStreetMap and Zensus 2022 | ODbL 1.0; credit Destatis too |

The saved demo addresses (`backend/app/demo_data/`), the example answers (`frontend/public/mock/`) and the test values (`backend/tests/fixtures/`) also contain OpenStreetMap data, under the ODbL 1.0.

## OpenStreetMap

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [Open Database License (ODbL) 1.0](https://opendatacommons.org/licenses/odbl/).

Used for stores, gastronomy, schools, universities, supermarkets, offices, stations, bus stops and building outlines. The current maps are Geofabrik extracts ([Oberbayern](https://download.geofabrik.de/europe/germany/bayern/oberbayern.html) for Munich, [Berlin](https://download.geofabrik.de/europe/germany/berlin.html)), the map of Jan 1, 2020 comes from the Overpass API.

**Our derived databases, meaning the tables made from OpenStreetMap and the models trained on them, are shared under the ODbL 1.0.** If you publish a changed version of them, credit OpenStreetMap and share it under the ODbL as well.

## Zensus 2022 (population)

© Statistisches Bundesamt (Destatis), [Zensus 2022](https://www.destatis.de/DE/Themen/Gesellschaft-Umwelt/Bevoelkerung/Zensus2022/_inhalt.html), [Datenlizenz Deutschland – Namensnennung – Version 2.0](https://www.govdata.de/dl-de/by-2-0).

Used for residents per 100 m grid cell. Changed by us: cut to the areas of the two cities and converted to our table format. We downloaded the grid as a parquet file from [z22data](https://github.com/JsLth/z22data), which repackages the official data.

## Official Bavarian buildings (one test only)

© [Bayerische Vermessungsverwaltung](https://geodaten.bayern.de/opengeodata/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): Hausumringe (building outlines) and 3D building models (LoD2).

Only used in one comparison test, `analysis/final_landlord_test_v2_official.py`. The app does not use this data and it is not in this repository, only the test result is.

## Survival of new businesses (one figure)

The home page quotes one figure of the Statistisches Bundesamt (Destatis), published in November 2025: of 100 new gastronomy companies in Germany, 36 still exist after five years. It is text only; no Destatis table is in this repository.

## Planned, not used yet

Timetables (GTFS from MVV or gtfs.de) and the open data of the city of Munich are mentioned in the documentation as next steps. No such data is in the app or in this repository. Their licenses must be checked and added here before they are used.
