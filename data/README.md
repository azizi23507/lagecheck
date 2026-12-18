# Data

Downloaded raw data goes here (OpenStreetMap extracts, Zensus CSV, GTFS zip). It is ignored by git because the files are large. Run the importers in `backend/importers/` to fill this folder (next step, PostGIS).

## Munich tables for the API (now)

The API loads derived tables from `backend/app/data/` and the service 2 model from `backend/app/models/`. They are built from the `Lagecheck_data` folder (the files of our tests: OpenStreetMap snapshot of 1 Jan 2020 from `download_more.py`, building outlines from `download_buildings.py`, and the Zensus 2022 grid `population_0.parquet`).

| File | Size | In git | Used by |
|---|---|---|---|
| `backend/app/data/munich_points.csv.gz` | 1.0 MB | yes | service 1 (shops, magnets, stations, bus stops, 22 types) |
| `backend/app/data/munich_population.csv.gz` | 0.1 MB | yes | service 1 (residents) |
| `backend/app/data/munich_grid.json.gz` | 0.4 MB | yes | both (6,108 reference squares) |
| `backend/app/data/munich_buildings.csv.gz` | 11.8 MB | **no** | service 2 (building at the address) |
| `backend/app/models/landlord.joblib` | 13.1 MB | **no** | service 2 (trained model) |

Without the last two files the API still runs: `/score`, `/compare` and `/heatmap` work, `/match` and `/previous-uses` return 503 "model not built yet", and the service 2 tests are skipped (as in CI).

### Rebuild

From `backend/`, with the packages of `requirements.txt` and `scripts/requirements.txt`:

    pip install -r requirements.txt -r scripts/requirements.txt

1. Build the tables (about 20 s; writes all four files in `app/data/`):

       python scripts/build_munich_data.py C:/Users/<you>/Documents/Lagecheck_data

2. Train service 2 on all 4,449 Munich cases, including same-type takeovers (about 40 s; writes `app/models/landlord.joblib`):

       python scripts/train_landlord.py C:/Users/<you>/Documents/Lagecheck_data

Both steps give the same files every time (fixed random seed, gzip without time stamp). The model only loads with the scikit-learn version in `requirements.txt` (1.10.0): train again after changing it.

To refresh the expected values of `tests/test_against_scripts.py` (they come from the original test scripts in `Lagecheck_data/tests`, not from the backend):

    python scripts/make_test_values.py C:/Users/<you>/Documents/Lagecheck_data

Sources: © OpenStreetMap contributors (ODbL); Zensus 2022, Statistisches Bundesamt (Destatis), Datenlizenz Deutschland.
