# Lagecheck

Score any German street address for a small business, from free open data.

- **Check my address:** enter an address and a business type, get a score from 0 to 100, a verdict, the reasons and a map.
- **Match my empty shop:** enter the address of an empty shop, get all business types ranked.

University project, Digital Product Development, TH Deggendorf, winter semester 2026/27.
Team: Aziz (backend, frontend, data), Sammy and Isabel (business).

## How the score works

Five factors, each from 0 to 100: residents, magnets (offices, schools, shops), transit, competition and local context. Each business type has its own weights:

    Score = w1 × residents + w2 × magnets + w3 × transit + w4 × (100 − competition) + w5 × local

70 or more is good, 50 to 69 average, below 50 risky.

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

## Deployment

Live: https://getlagecheck.duckdns.org (AWS Lightsail, Frankfurt). To try a pull request before merging, start a GitHub Codespace on its branch. Setup, updates, rollback and checks: [docs/deploy.md](docs/deploy.md).

## Status

- Now: area score for 22 business types (service 1) and empty-shop ranking (service 2) on Munich data (OpenStreetMap as of 17 Dec 2026, Zensus 2022; our tests and the service 2 training use the map of 1 Jan 2020). Rebuilding the data and the model: `data/README.md`.
- The PostGIS database is used as the lasting cache of geocoded addresses.
- Next: OpenStreetMap, Zensus 2022 and GTFS in PostGIS too, weights from interviews.
- Later: opportunity model (ML), PDF report, automatic deployment after a merge.

## Repository

    backend/     FastAPI, scoring, data import
    frontend/    React app
    ml/          opportunity model (later)
    docs/        API contract, deployment, interviews
    deploy/      Caddy config of the live server
    data/        downloaded raw data (not in git)

## Address suggestions

While typing, the app suggests Munich addresses from Photon (photon.komoot.io, OpenStreetMap data); a picked suggestion sends its point, so the address is not looked up again. **The public Photon server is for the demo only:** a real launch needs our own Photon server or a paid plan. Without Photon the demo addresses are suggested.

## Data and licences

© OpenStreetMap contributors (ODbL). Zensus 2022: Statistisches Bundesamt (Destatis), Datenlizenz Deutschland. Results are estimates based on public data, with no guarantee of business success.
