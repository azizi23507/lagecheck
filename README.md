# Lagecheck

[![CI](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml)

Lagecheck scores street addresses in Munich for small businesses such as cafés, bakeries or hair salons. It uses only free open data, covers 22 business types and shows the reasons behind every result.

**Live app: https://getlagecheck.duckdns.org**

> Estimate based on public data, no guarantee of business success.

University project, Digital Product Development, TH Deggendorf, winter semester 2026/27.

Team:

- Abdul Aziz Azizi: Co-Founder & Chief Technology Officer
- Derrick Emmanuel Otieno: Co-Founder & Head of Frontend Engineering
- Samuel Safari Onyango: Co-Founder & Head of Business Development
- Isabel Willy: Co-Founder & Head of Market Strategy

## Two services

- **Check my address**, for business owners: an address and a business type give a score from 0 to 100, the points of each factor, the reasons, a map and better spots nearby. Two or three addresses can be compared.
- **Match my empty shop**, for landlords and brokers: the address of an empty shop gives a ranking of the business types most likely to open there, with reasons and a text for the listing. Brokers can keep a list of shops, which stays in their browser.

Both results can be saved as a two-page PDF report. The score is drawn as a tower on the 3D map, one storey per factor; tapping a storey shows only what it counts. Everything is free: the prices in the app are planned, nothing is for sale.

## How it works

**The area score** combines five factors:

| Factor | What it counts |
|---|---|
| Shops | shops and gastronomy within 200 m |
| Residents | people living within 500 m |
| Schools and offices | schools, universities, supermarkets and offices within 500 m |
| Public transport | rail stations within 600 m and bus stops within 300 m |
| Competition | businesses of the same type within 300 m (fewer is better) |

Each factor is ranked against 6,108 reference squares across the city, so the score says how an address compares with the rest of Munich. It is a weighted sum. Nearby shops count for about half, because they were the strongest sign of new openings in our tests. The other weights depend on the business type.

**The empty-shop ranking** is a learned model: the average of a logistic regression and a random forest. It was trained on 4,449 shops that opened in Munich since 2020 and uses 73 factors about the location, the previous use and the building. In our test on Munich, the type that really opened was among the top 3 in 50.2 % of cases, against 39.4 % when always guessing the most common types of the city (37.1 % with the simpler guess in the table below). Four rare types have too few openings to learn from and only get their area score.

The tests behind both are under [Validation](#validation).

## Architecture

```mermaid
flowchart TD
    B["Browser<br/>React, MapLibre"] --> C["Caddy<br/>HTTPS"]
    subgraph D[Docker Compose]
        N["nginx<br/>app files"] -->|"/api/"| A["FastAPI<br/>score and model"]
        A --> P[("PostGIS<br/>geocoding cache")]
    end
    C --> N
```

- **Frontend:** React and MapLibre, in German and English, served by nginx. The 3D city on the home page and the score towers are drawn with our own small WebGL code (`frontend/src/gl/`).
- **Backend:** FastAPI. It loads the prepared map tables and the trained model from files, and looks up addresses with Nominatim. PostGIS stores found addresses, so none is looked up twice.
- **Environments:** everything runs in Docker Compose (`docker compose up --build`). Stage is a GitHub Codespace, live is a server on AWS Lightsail behind Caddy.
- **CI:** GitHub Actions runs the backend tests, builds the frontend and checks the whole app in a real browser.

## Data

- **OpenStreetMap:** shops, gastronomy, schools, offices, stations, bus stops and building outlines. © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0
- **Zensus 2022:** residents per 100 m grid cell. © Statistisches Bundesamt (Destatis), Datenlizenz Deutschland – Namensnennung – Version 2.0

The app uses the map of 17 Dec 2026 (Geofabrik extract). The tests and the model training use the map of 1 Jan 2020 (Overpass API), in `osm_2020/`. The reference squares, the weights and the model come from the 2020 map and do not change with a new one.

| File in `backend/app/` | Content | Source | In git |
|---|---|---|---|
| `data/munich_points.csv.gz` | shops, schools, offices, stations and bus stops | OpenStreetMap | yes |
| `data/munich_buildings.csv.gz` | building outlines, floors and kind | OpenStreetMap | yes |
| `data/munich_population.csv.gz` | residents per 100 m cell | Zensus 2022 | yes |
| `data/munich_grid.json.gz` | the 6,108 reference squares with their factor values | both | yes |
| `data/osm_2020/` | the same tables for 1 Jan 2020 | both | yes, except the buildings (12 MB, only for training and 8 tests) |
| `models/landlord.joblib` | the trained empty-shop model | both | yes |

The scripts in `backend/scripts/` rebuild them, in this order:

- `extract_osm_current.py` turns a Geofabrik extract into the same raw files as the 2020 download.
- `build_munich_data.py` builds the tables, for `current` or `2020`.
- `train_landlord.py` trains the model. It only loads with the scikit-learn version pinned in `requirements.txt`.
- `make_test_values.py` writes the expected values of the backend tests from the original test scripts.

## Validation

The scripts in `analysis/` test both services on real openings and closures in Munich between 1 Jan 2020 and today, with Berlin as a check. The backend tests check that the app gives the same numbers. The full output of each run is saved as `analysis/expected_output_*.txt`; the raw data is not in git.

**Area score** (AUC: 0.5 is guessing, 1 is perfect)

| Script | What it tests | Result |
|---|---|---|
| `s_vs_huff.py`, `survival_test.py` | first tests: does a café survive? | replaced by `location_test.py`, no saved output |
| `location_test.py` | what the factors can predict, for 4 types | survival is close to guessing (0.48 to 0.61), openings work (0.80 to 0.85), nearby shops are the strongest factor |
| `model_analysis.py` | final weights of the 4 main types (helper: `weights_and_extras.py`) | café openings 0.765, old score 0.714 |
| `fit_all_types.py` | the score for all 22 types | 0.74 to 0.90 for 21 types, car repair only 0.60 ("low reliability" in the app) |

**Empty-shop ranking** (top 3: how often the type that really opened is among the first three)

| Script | What it tests | Result |
|---|---|---|
| `landlord_test.py` | first version, one score per type | 34.8 %, guessing the most common types 33.0 %, so a learned model was needed |
| `final_landlord_test_v2.py` | the final model (helper: `building_test.py`) | 50.2 %, guess 37.1 %, old model 47.0 % |
| `final_landlord_test_v2_official.py` | the same with official Bavarian building data | 49.4 %, so the app keeps OpenStreetMap buildings |
| `final_landlord_test_v2_city.py` | the same settings in Berlin | trained in Berlin 49.9 %, guess 41.4 %; trained on Munich only 47.1 %, guess 41.4 % |

## How we work

We work in an agile way, in small steps that each end in a working app. The [backlog board](https://github.com/users/azizi23507/projects/4) holds all work with MoSCoW priorities (Must, Should, Could). It was set up on 24 Dec 2026; earlier work was added from the pull requests and commits.

New screens follow the same flow: requirement (from interviews, written as a user story) → wireframe (clickable HTML prototype) → design (colours, type and spacing in [`tokens.css`](frontend/src/styles/tokens.css)) → React code → tests and CI → automatic deploy after CI passes ([deployment](docs/deploy.md)) → measure ([metrics](docs/metrics.md)).

## Repository

| Folder | Content |
|---|---|
| `backend/` | FastAPI app, scoring, model, data scripts and tests |
| `frontend/` | React app |
| `analysis/` | the tests behind the score and the model |
| `deploy/` | deploy script and Caddy config of the live server |
| `docs/` | API, deployment and metrics |
| `.devcontainer/` | the stage environment (Codespaces) |
| `.github/` | CI and automatic deploy |

More: [API](docs/api.md) · [Deployment](docs/deploy.md) · [Metrics](docs/metrics.md)

## Credits

**Online services**

| Service | Used for | Terms |
|---|---|---|
| [OpenFreeMap](https://openfreemap.org/) | map tiles, with our own 3D style | free to use, credit required: OpenFreeMap © [OpenMapTiles](https://www.openmaptiles.org/), data from OpenStreetMap |
| [Nominatim](https://nominatim.org/) | address to point | [usage policy](https://operations.osmfoundation.org/policies/nominatim/): at most 1 request per second, no autocomplete, cache results |
| [Photon](https://photon.komoot.io/) | address suggestions | fair use, heavy use is throttled; for the demo only |

**Frontend**

| Library or asset | Licence |
|---|---|
| [MapLibre GL JS](https://maplibre.org/) | BSD-3-Clause |
| [React](https://react.dev/) | MIT |
| [Archivo](https://github.com/Omnibus-Type/Archivo) font (via Fontsource) | OFL-1.1 |
| [Maki](https://github.com/mapbox/maki) and [Temaki](https://github.com/rapideditor/temaki) icons | CC0-1.0 |
| [Vite](https://vite.dev/) (build) | MIT |
| [Playwright](https://playwright.dev/) (tests) | Apache-2.0 |

The U-Bahn and S-Bahn markers, the logo and the shop fronts are our own drawings. The two markers are not the official signs.

**Backend**

| Library | Licence |
|---|---|
| [FastAPI](https://fastapi.tiangolo.com/), [pyproj](https://pyproj4.github.io/pyproj/) | MIT |
| [Uvicorn](https://github.com/encode/uvicorn), [HTTPX](https://www.python-httpx.org/) | BSD-3-Clause |
| [scikit-learn](https://scikit-learn.org/), [SciPy](https://scipy.org/), [joblib](https://joblib.readthedocs.io/) | BSD-3-Clause |
| [NumPy](https://numpy.org/) | BSD-3-Clause (some parts 0BSD, MIT, Zlib and CC0-1.0) |
| [psycopg](https://www.psycopg.org/) | LGPL-3.0-only |
| [pytest](https://pytest.org/) (tests) | MIT |
| [pandas](https://pandas.pydata.org/) (data scripts) | BSD-3-Clause |
| [Apache Arrow](https://arrow.apache.org/) (data scripts) | Apache-2.0 |
| [pyosmium](https://osmcode.org/pyosmium/) (data scripts) | BSD-2-Clause |

## License

The code is under the [MIT License](LICENSE). The data and the trained model have their own licences, see [DATA_LICENSE.md](DATA_LICENSE.md).
