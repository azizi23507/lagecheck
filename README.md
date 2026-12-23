# Lagecheck

[![CI](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml)

Lagecheck scores street addresses in Munich for small businesses such as cafés, bakeries or hair salons. It uses only free open data, covers 22 business types and shows the reasons behind every result.

**Live app: https://getlagecheck.duckdns.org**

> Estimate based on public data, no guarantee of business success.

University project, Digital Product Development, TH Deggendorf, winter semester 2026/27.
Team: Aziz (backend, frontend, data), Sammy and Isabel (business).

## Two services

- **Check my address**, for business owners: an address and a business type give a score from 0 to 100, the points of each factor, the reasons, a map and better spots nearby. Two or three addresses can be compared.
- **Match my empty shop**, for landlords and brokers: the address of an empty shop gives a ranking of the business types most likely to open there, with reasons.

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

**The empty-shop ranking** is a learned model: the average of a logistic regression and a random forest. It was trained on 4,449 shops that opened in Munich since 2020 and uses 73 factors about the location, the previous use and the building. In our test on Munich, the type that really opened was among the top 3 in 50.2 % of cases, against 37.1 % when always guessing the most common types. Four rare types have too few openings to learn from and only get their area score.

The tests behind both are in [analysis/](analysis/README.md).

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

- **Frontend:** React and MapLibre, in German and English, served by nginx.
- **Backend:** FastAPI. It loads the prepared map tables and the trained model from files, and looks up addresses with Nominatim. PostGIS stores found addresses, so none is looked up twice.
- **Environments:** everything runs in Docker Compose (`docker compose up --build`). Stage is a GitHub Codespace, live is a server on AWS Lightsail behind Caddy.
- **CI:** GitHub Actions runs the backend tests, builds the frontend and checks the whole app in a real browser.

## Data sources

- **OpenStreetMap:** shops, gastronomy, schools, offices, stations, bus stops and building outlines (map of 17 Dec 2026; tests and model training use the map of 1 Jan 2020). © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0
- **Zensus 2022:** residents per 100 m grid cell. © Statistisches Bundesamt (Destatis), Datenlizenz Deutschland – Namensnennung – Version 2.0

## Repository

| Folder | Content |
|---|---|
| `backend/` | FastAPI app, scoring, model, data scripts and tests |
| `frontend/` | React app |
| `analysis/` | the tests behind the score and the model |
| `data/` | what each data file is and where it comes from |
| `deploy/` | Caddy config of the live server |
| `docs/` | API and deployment |
| `.devcontainer/` | the stage environment (Codespaces) |
| `.github/` | CI and issue templates |

More: [API](docs/api.md) · [Deployment](docs/deploy.md) · [Data files](data/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## Credits

**Online services**

| Service | Used for | Terms |
|---|---|---|
| [OpenFreeMap](https://openfreemap.org/) | map tiles (Positron style) | free to use, credit required: OpenFreeMap © [OpenMapTiles](https://www.openmaptiles.org/), data from OpenStreetMap |
| [Nominatim](https://nominatim.org/) | address to point | [usage policy](https://operations.osmfoundation.org/policies/nominatim/): at most 1 request per second, no autocomplete, cache results |
| [Photon](https://photon.komoot.io/) | address suggestions | fair use, heavy use is throttled; for the demo only |

**Frontend**

| Library or asset | Licence |
|---|---|
| [MapLibre GL JS](https://maplibre.org/) | BSD-3-Clause |
| [React](https://react.dev/) | MIT |
| [Barlow and Barlow Semi Condensed](https://github.com/jpt/barlow) fonts (via Fontsource) | OFL-1.1 |
| [Maki](https://github.com/mapbox/maki) and [Temaki](https://github.com/rapideditor/temaki) icons | CC0-1.0 |
| [Vite](https://vite.dev/) (build) | MIT |
| [Playwright](https://playwright.dev/) (tests) | Apache-2.0 |

The U-Bahn and S-Bahn markers are our own drawings, not the official signs.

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
