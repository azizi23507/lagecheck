# Lagecheck

[![CI](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/azizi23507/lagecheck/actions/workflows/ci.yml)

Lagecheck scores street addresses in Munich for small businesses such as cafés, bakeries or hair salons. It uses free open data about shops, residents, schools, offices, public transport and competitors, and it explains every score.

**Live app: https://getlagecheck.duckdns.org**

- **Check an address:** enter an address and a business type, get a score from 0 to 100, the reasons and a map. You can also compare 2 to 3 addresses.
- **Match an empty shop:** enter the address of an empty shop, get the business types ranked by how well they fit.

> Estimate based on public data, no guarantee of business success.

[Contributing](CONTRIBUTING.md) · [Deployment](docs/deploy.md) · [API](docs/api.md) · [Code license (MIT)](LICENSE) · [Data licences](DATA_LICENSE.md) · [Security](SECURITY.md)

University project, Digital Product Development, TH Deggendorf, winter semester 2026/27.
Team: Aziz (backend, frontend, data), Sammy and Isabel (business).

## How the score works

Five factors are compared with 6,108 places all over Munich: shops nearby, residents, magnets (schools, universities, supermarkets, offices), public transport and competition. Each business type has its own weights:

    Score = 100 × (w1 × shops + w2 × residents + w3 × magnets + w4 × transit + w5 × (1 − competition))

The app shows the points of each factor, and they add up to the score. The empty-shop ranking uses a model trained on 4,449 shop openings in Munich since 2020.

## Run it

    cp .env.example .env
    docker compose up --build

App: http://localhost:5173, API docs: http://localhost:8000/docs (both only reachable from the same computer)

Docker also starts a PostGIS database. It keeps the addresses found with Nominatim, so they are not looked up again after a restart. http://localhost:8000/health shows `"db": "ok"` when it is connected.

Without Docker (works without a database too):

    cd backend
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 8000

Try: http://localhost:8000/score?address=Leopoldstraße%2050&type=cafe

Tests: `cd backend && pytest -q`

## Frontend

With the backend running on port 8000 (Node 24):

    cd frontend
    npm install
    npm run dev

| Setting | Default | Meaning |
|---|---|---|
| `VITE_API_URL` | `/api` | where the API is (a path on the same server, or a full URL) |
| `VITE_USE_MOCKS` | `false` | `true`: use the example files in `public/mock/` instead of the API |

Both are read when the app is built or started, see `frontend/.env.example`.

- Mock mode (`VITE_USE_MOCKS=true npm run dev`) needs no backend, but only knows the saved examples: Leopoldstraße 50 as a café, and compared with Herzogstraße 61.
- `npm run check:map` checks in a real browser that the running app draws the map without errors.
- `npm run check:strings` checks that every text exists in English and German.
- `npm run screenshots` saves every screen, for desktop and phone, to `frontend/screenshots/` (not in git; `UI_LANG=de` for German).

`check:map` and `screenshots` need a browser once: `npx playwright install chromium`.

## Deployment

Live: https://getlagecheck.duckdns.org (AWS Lightsail, Frankfurt). To try a pull request before merging, start a GitHub Codespace on its branch. Setup, updates, rollback and checks: [docs/deploy.md](docs/deploy.md).

## Status

- Now: area score for 22 business types (service 1) and empty-shop ranking (service 2) on Munich data (OpenStreetMap as of 17 Dec 2026, Zensus 2022; our tests and the service 2 training use the map of 1 Jan 2020). Rebuilding the data and the model: `data/README.md`.
- The PostGIS database is used as the lasting cache of geocoded addresses.
- Next: OpenStreetMap, Zensus 2022 and GTFS in PostGIS too, weights from interviews.
- Later: opportunity model (ML), PDF report, automatic deployment after a merge.

## Repository

    backend/     FastAPI, scoring, data scripts
    frontend/    React app
    docs/        API contract, deployment, interviews
    deploy/      Caddy config of the live server
    analysis/    the tests behind the score and the model
    data/        downloaded raw data (not in git)

## Address suggestions

While typing, the app suggests Munich addresses from Photon (photon.komoot.io, OpenStreetMap data); a picked suggestion sends its point, so the address is not looked up again. **The public Photon server is for the demo only:** a real launch needs our own Photon server or a paid plan. Without Photon the demo addresses are suggested.

## Credits

**Data**

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0
- Zensus 2022: © Statistisches Bundesamt (Destatis), Datenlizenz Deutschland – Namensnennung – Version 2.0

Details for every file: [DATA_LICENSE.md](DATA_LICENSE.md).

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

The full lists are in `frontend/package-lock.json`, `backend/requirements.txt` and `backend/scripts/requirements.txt`.

## License

The code is under the [MIT License](LICENSE). The data and the trained model have their own licences, see [DATA_LICENSE.md](DATA_LICENSE.md).
