# Data

The app loads prepared tables from `backend/app/data/` and the trained model from `backend/app/models/`. Raw downloads are large and stay out of git. Licences of every file: [DATA_LICENSE.md](../DATA_LICENSE.md).

## Two maps

- **Current map**, used by the app: a Geofabrik extract of Oberbayern from 17 Dec 2026.
- **Map of 1 Jan 2020**, used by our tests and to train the model: an OpenStreetMap snapshot from the Overpass API, in `osm_2020/`.

Both use the Zensus 2022 population grid and the same 6,108 reference squares. The squares, the weights and the model come from the 2020 map and do not change with a new map.

## Files

| File | Content | Source | Size | In git |
|---|---|---|---|---|
| `munich_points.csv.gz` | shops, gastronomy, schools, offices, stations and bus stops, with name and type | OpenStreetMap | 1.3 MB | yes |
| `munich_population.csv.gz` | residents per 100 m cell | Zensus 2022 | 0.1 MB | yes |
| `munich_grid.json.gz` | the 6,108 reference squares with their factor values | both | 0.4 MB | yes |
| `munich_buildings.csv.gz` | building outlines, floors and kind | OpenStreetMap | 12.0 MB | yes |
| `osm_2020/` (the first three tables) | the same for 1 Jan 2020 | both | 1.6 MB | yes |
| `osm_2020/munich_buildings.csv.gz` | the same for 1 Jan 2020, only for training and its tests | OpenStreetMap | 11.8 MB | **no** |
| `../models/landlord.joblib` | the trained empty-shop model | trained on both | 13.1 MB | yes |

Without the 2020 building table, the tests that compare the model with the test script are skipped, as in CI.

## Scripts

In `backend/scripts/`, in this order:

- `extract_osm_current.py` turns a Geofabrik extract into the same raw files as the 2020 download.
- `build_munich_data.py` builds the tables, for `current` or `2020`.
- `train_landlord.py` trains the model on the 4,449 openings since 2020.
- `make_test_values.py` writes the expected test values from the original scripts in `analysis/`.

The same input always gives the same files. The model only loads with the scikit-learn version pinned in `backend/requirements.txt`.

Bus stops are counted on nodes and ways: since 2020, Munich mappers moved most of them onto platform ways, so nodes alone would miss more than half.
