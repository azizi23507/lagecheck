# Data

Downloaded raw data goes here (OpenStreetMap extracts, Zensus CSV, GTFS zip). It is ignored by git because the files are large. Run the importers in `backend/importers/` to fill this folder (next step, PostGIS).

## Munich tables for the API (now)

The API loads derived tables from `backend/app/data/` and the service 2 model from `backend/app/models/`. There are two maps:

- **Current map (the app):** a Geofabrik extract of Oberbayern (now 17 Dec 2026), in `backend/app/data/`.
- **Map of 1 Jan 2020 (our tests):** the OpenStreetMap snapshot of `download_more.py` and the building outlines of `download_buildings.py` in `Lagecheck_data`, in `backend/app/data/osm_2020/`. `tests/test_against_scripts.py` compares the backend with the test scripts on it, and the service 2 model is trained on it.

Both use the Zensus 2022 grid (`population_0.parquet`) and the same 6,108 reference squares (taken from the 2020 map, so they are the squares the weights were checked on; with the current map only their values are new). The weights and the trained model are not changed by a new map.

| File | Size | In git | Used by |
|---|---|---|---|
| `backend/app/data/munich_points.csv.gz` | 1.3 MB | yes | service 1 (shops, magnets, stations, bus stops, 22 types; name and type of each place for the map) |
| `backend/app/data/munich_population.csv.gz` | 0.1 MB | yes | service 1 (residents) |
| `backend/app/data/munich_grid.json.gz` | 0.4 MB | yes | both (6,108 reference squares) |
| `backend/app/data/osm_2020/` (the same 3 files) | 1.6 MB | yes | tests against the scripts |
| `backend/app/data/munich_buildings.csv.gz` | 12.0 MB | yes | service 2 (building at the address) |
| `backend/app/data/osm_2020/munich_buildings.csv.gz` | 11.8 MB | **no** | service 2 training and its test |
| `backend/app/models/landlord.joblib` | 13.1 MB | yes | service 2 (trained model) |

The API runs with the files in git. Only the 2020 building table is not in git: it is needed to train the model and for the tests that check the model against the test script, which are skipped without it (as in CI).

### Rebuild

From `backend/`, with the packages of `requirements.txt` and `scripts/requirements.txt`:

    pip install -r requirements.txt -r scripts/requirements.txt

1. Build the 2020 tables (about 20 s; writes the four files in `app/data/osm_2020/`):

       python scripts/build_munich_data.py C:/Users/<you>/Documents/Lagecheck_data 2020

2. Build the current tables for the app:

   a. Download the Oberbayern extract (about 260 MB) into `Lagecheck_data/osm_current/` and check it against its `.md5` file:

          https://download.geofabrik.de/europe/germany/bayern/oberbayern-latest.osm.pbf

   b. Convert it into the JSON files of our tests (same Munich box, same OSM tags; 10 to 45 min):

          python scripts/extract_osm_current.py C:/Users/<you>/Documents/Lagecheck_data/osm_current/oberbayern-latest.osm.pbf

   c. Build the tables (writes the four files in `app/data/`; the map date comes from the extract):

          python scripts/build_munich_data.py C:/Users/<you>/Documents/Lagecheck_data current

   d. Set `mapDate` in `frontend/src/strings.en.js` and `strings.de.js` to the new date, and update the Leopoldstraße 50 values in `tests/test_scoring.py` and `CLAUDE.md`.

   One difference to the 2020 download: bus stops count as `highway=bus_stop` on nodes **and** ways. In 2020 the tag was on nodes (64 ways); since then Munich mappers moved most stops onto platform ways (2,045), so nodes alone would lose more than half of them.

3. Train service 2 on all 4,449 Munich cases, including same-type takeovers (about 40 s; writes `app/models/landlord.joblib`):

       python scripts/train_landlord.py C:/Users/<you>/Documents/Lagecheck_data

All steps give the same files every time for the same input (fixed random seed, gzip without time stamp). The model only loads with the scikit-learn version in `requirements.txt` (1.10.0): train again after changing it.

To refresh the expected values of `tests/test_against_scripts.py` (they come from the original test scripts in `Lagecheck_data/tests`, not from the backend):

    python scripts/make_test_values.py C:/Users/<you>/Documents/Lagecheck_data

Sources: © OpenStreetMap contributors (ODbL); Zensus 2022, Statistisches Bundesamt (Destatis), Datenlizenz Deutschland. Licences of every file: [DATA_LICENSE.md](../DATA_LICENSE.md).
