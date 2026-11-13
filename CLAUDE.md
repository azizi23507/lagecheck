# Lagecheck: project brief for Claude Code

Read this first in every session. Keep it short and up to date: when a decision changes, change it here.

## What Lagecheck is
A web tool that scores any German street address for a type of small business (café, bakery, ...), using free open data.
Two modes on one platform:
- **Check my address** (small business owners, pay once): address + business type -> score 0 to 100, reasons, map, PDF. Also compare 2 to 3 addresses and show better spots nearby.
- **Match my empty shop** (brokers and landlords, monthly): address of an empty shop -> all business types ranked.

University project, Digital Product Development, THD, winter semester 2026/27. Start with Munich.

## Team
- Aziz: backend, data, scoring, ML, Docker, AWS
- Derrick: frontend (React)
- Sammy, Isabel: business (interviews, pricing, competition)

## The score
Five factors, each 0 to 100: residents (P), magnets (M: offices, schools, shops), transit (T), competition (C, same type), local context (L).

    Score = w1*P + w2*M + w3*T + w4*(100 - C) + w5*L     weights per business type, sum = 1

Magnets, transit and competition are percentiles against about 260 reference points (100 m grid near buildings) in the demo area. Residents use a fixed scale (156 residents/ha until the Zensus grid is loaded). Local context is 50 (neutral) until Munich open data is loaded.
The UI shows no good/risky verdict (team decision); the API still sends `verdict`.
- Weights live in `backend/app/weights.py`. They are first estimates; they will come from the interview survey (Part B: owners split 100 points over the 5 factors, averaged per business type).
- An extra factor may be added per business type later if its Part A rating (1 to 5) averages 4 or more and its data is free. New weight: w_new = r_new / sum of ratings of all used factors; old weights are multiplied by (1 - w_new).
- Business types: cafe, bakery, fast_food, hair_salon.
- Reference result (tests depend on it): Leopoldstraße 50, München -> café 79, bakery 70, fast food 75, hair salon 78.

## Data
- Prototype: `backend/app/demo_data/schwabing.json` (all OpenStreetMap places and building centroids, Munich Schwabing, about 3 x 3 km) and `addresses.json` (3 demo addresses: Leopoldstraße 50, Siegfriedstraße 11, Herzogstraße 61).
- Next: PostGIS with OpenStreetMap (Geofabrik Oberbayern), Zensus 2022 100 m grid, GTFS (MVV / gtfs.de), Munich open data. Only geocoding (Nominatim, cached, max 1 request/s) is live.
- Always show sources: "© OpenStreetMap contributors", Destatis. Always show the disclaimer.
- No personal data in the score.

## Code layout
- `backend/app/main.py` FastAPI endpoints: `/health`, `/business-types`, `/suggest`, `/score`, `/match`, `/compare` (POST), `/heatmap`
- `backend/app/scoring.py` factors, score, verdict, reasons (pure functions, keep them testable)
- `backend/app/weights.py` business types and weights
- `backend/app/geocode.py` saved demo addresses first, then Nominatim
- `backend/app/data_source.py` where the data comes from (swap demo files for PostGIS here, same return format)
- `backend/tests/` pytest; run `cd backend && pytest -q`
- `frontend/` React (Vite), mock data in `frontend/public/mock/`
- `frontend/prototype/` clickable HTML prototype (single file, real API output for the 3 demo addresses). Design reference for the React app.
- `docs/api.md` the API contract between backend and frontend. Change it only together with Derrick.

## Rules
- No Claude or AI attribution lines (Co-Authored-By etc.) in commits or pull requests.
- `main` always works. Work on a branch, merge by pull request.
- Never commit `.env`, keys or large data files.
- If the API response format changes, update `docs/api.md` and the mock files in the same pull request.
- Plain, simple code; comments in English.

## How to run
    cp .env.example .env
    docker compose up --build        # backend on http://localhost:8000/docs
or without Docker:
    cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000
