# Lagecheck: project brief for Claude Code

Read this first in every session. Keep it short and up to date: when a decision changes, change it here.

## What Lagecheck is
A web tool that scores any German street address for a type of small business (café, bakery, ...), using free open data.
Two modes on one platform:
- **Check my address** (small business owners, pay once): address + business type -> score 0 to 100, reasons, map, PDF. Also compare 2 to 3 addresses and show better spots nearby.
- **Match my empty shop** (brokers and landlords, monthly): address of an empty shop -> all business types ranked.

University project, Digital Product Development, THD, winter semester 2026/27. Start with Munich.

## Team
- Aziz: backend, frontend, data, scoring, ML, Docker, AWS
- Sammy, Isabel: business (interviews, pricing, competition)

## The score (service 1, `/score`)
Five factors, each a percentile from 0 to 1 against the 6,108 Munich reference squares (200 m grid over the built-up city, as `landlord_test.load_city`; ties count half). They are calculated at the exact address.
- R: shops and gastronomy within 200 m, minus the same type if that type is in the shop count (pharmacy subtracts nothing)
- P: residents within 500 m (Zensus 2022, 100 m grid)
- M: schools, universities, supermarkets, offices within 500 m
- T: rail stations within 600 m, bus stops within 300 m
- D: same type within 300 m (a minus)

    Score = 100 × (wR·R + wP·P + wM·M + wT·T + wD·(1 − D))     weights per business type, sum = 1

The API shows each factor's points rounded to 0.1 and the score as the rounded sum of those points, so the parts add up to the score. `percentile`: share of the 6,108 reference squares with a lower (exact) score for this type, ties count half; the UI shows it as "Higher than 92% of Munich" ("Höher als in 92 % der Münchner Lagen").

| Type | R | P | M | T | D |
|---|---|---|---|---|---|
| cafe | 0.50 | 0.07 | 0.18 | 0.15 | 0.10 |
| bakery | 0.50 | 0.20 | 0.07 | 0.13 | 0.10 |
| fast_food | 0.49 | 0.07 | 0.17 | 0.17 | 0.10 |
| hair_salon | 0.49 | 0.27 | 0.07 | 0.07 | 0.10 |
| all 18 other types | 0.50 | 0.13 | 0.13 | 0.14 | 0.10 |

- Weights live in `backend/app/weights.py`, fixed from our Munich tests (`model_analysis.py`, `fit_all_types.py`). Local context (L) stays in the code with weight 0 until Munich open data is loaded and tested.
- An extra factor may be added per business type later if its Part A rating (1 to 5) averages 4 or more and its data is free and it passes a test.
- The UI shows no good/risky verdict (team decision); the API still sends `verdict`. Reasons name the factors with the most points.
- UI names: M is shown as "Schools and offices", D as "Low competition" (few points = many competitors). Compare calls scores up to 2 points apart "practically equal" and names the factor with the largest gap for the others.
- `reliability`: "low" for car_repair (AUC 0.60, "this type is hard to predict from location"), "normal" for all others.
- 22 business types (OSM tags as in `download_more.py`): cafe, bakery, fast_food, hair_salon, restaurant, bar, pub, ice_cream, pharmacy, supermarket, kiosk, convenience, clothes, beauty, florist, optician, bicycle, car_repair, butcher, chemist, mobile_phone, books.
- Reference result (tests depend on it), Leopoldstraße 50, München, current map: florist, car_repair 92; pharmacy, bicycle 88; cafe, fast_food, restaurant, bar, pub, ice_cream, supermarket, kiosk, convenience, clothes, beauty, optician, butcher, chemist, mobile_phone, books 87; bakery, hair_salon 86. Café percentile 99.0.

## Empty-shop ranking (service 2, `/match`)
Final model of `final_landlord_test_v2.py`: the average of a multinomial logistic regression (L2, C = 0.003) and a random forest (500 trees, min_samples_leaf 8, max_features 0.3).
- 73 factors: 39 location factors of the nearest reference square (max 150 m, else 404), 25 previous-use dummies, 9 building factors from the OSM building at the address.
- The app model is trained on all 4,449 Munich openings since 1 Jan 2020, including same-type takeovers (case set b), so a previous café makes a café more likely. The fair test stays case set (a) in the test scripts.
- Output: 18 learned types ranked by chance, with vs. average (chance ÷ 1/18), fit (strong ≥ 2.5×, good ≥ 1.5×, medium ≥ 0.75×, weak), the service 1 area score and up to 3 reasons, plus the map places (shops, magnets, transit; no competitors, as there is no single type). The 4 rare types (pharmacy, butcher, chemist, books) are listed with their area score only.
- Reasons: only factors that push the type up (weight × value in the logistic regression) and that people understand: residents, magnets, transit, shops within 200 m, the 9 shop-mix groups, university/school/office/station within 500 m, previous use, building kind and size. Only above-average values ("Many ...", previous use, building), never "Few ...". Never the single-type counts within 300 m.
- The API only loads the model; it never trains. Without it, `/match` and `/previous-uses` return 503 `model_not_built`.

## Data
- The app: Munich, OpenStreetMap from a Geofabrik extract as of 17 Dec 2026 (the API says "Map data as of 17 Dec 2026"), Zensus 2022 100 m grid, OSM building outlines. Bus stops count as `highway=bus_stop` on nodes and ways (mappers moved most stops onto platform ways since 2020).
- Our tests and the service 2 training: the map of 1 Jan 2020 (`Lagecheck_data`, files of our tests) in `backend/app/data/osm_2020/`. The 6,108 reference squares, the weights and the trained model come from it and do not change with a new map.
- Derived files in `backend/app/data/` (current) and `backend/app/data/osm_2020/` (2020): `munich_points.csv.gz` (1.3 / 1.0 MB), `munich_population.csv.gz` (0.1 MB), `munich_grid.json.gz` (0.4 MB), all in git. In git too, for service 2: the current `munich_buildings.csv.gz` (12.0 MB) and `backend/app/models/landlord.joblib` (13.1 MB). Not in git: `osm_2020/munich_buildings.csv.gz` (11.8 MB), only needed to train the model and for the tests that check it against the test script; these are skipped without it (as in CI). To rebuild, see How to run and `data/README.md`.
- scikit-learn is pinned to 1.10.0 in `backend/requirements.txt`: the saved model only loads with that version. Train again after changing it.
- `backend/app/demo_data/addresses.json`: saved demo addresses (Leopoldstraße 50, Siegfriedstraße 11, Herzogstraße 61; Maria-Nindl-Platz 2, a middle score; Geißblattstraße 4, a quiet area). Café on the current map: 87, 88, 83, 66, 47.
- Database: PostGIS (from `docker-compose.yml`) is the lasting cache of geocoded addresses, table `geocode_cache`. Order in `geocode()`: saved demo addresses, database, memory, Nominatim; only found addresses are saved. Without a database (`DATABASE_URL` missing or not reachable) the app works the same with the memory cache only; `/health` says `"db": "off"`.
- Next: the open data in PostGIS too: OpenStreetMap (Geofabrik Oberbayern), Zensus 2022, GTFS (MVV / gtfs.de), Munich open data, behind `data_source.py` with the same return format. Only geocoding (Nominatim, cached, max 1 request/s) and the address suggestions (Photon, public server for the demo only, cached, 3 s timeout) are live.
- Always show sources: "© OpenStreetMap contributors", Destatis. Always show the disclaimer.
- No personal data in the score.

## Code layout
- `backend/app/main.py` FastAPI endpoints: `/health`, `/business-types`, `/suggest`, `/score`, `/match`, `/previous-uses`, `/compare` (POST), `/heatmap`
- `backend/app/scoring.py` factors, score, verdict, reasons, service 2 factor vector and reasons (pure functions, keep them testable)
- `backend/app/weights.py` business types, weights, reliability
- `backend/app/texts.py` all texts the API sends (type names, reasons, tips, notes) in English and German; `lang=de` picks German, English is the default
- `backend/app/db.py` the PostGIS database: creates and uses the table `geocode_cache`, or switches itself off if there is no database
- `backend/app/geocode.py` address to point (saved demo addresses, database cache, memory cache, then Nominatim) and suggestions (Photon; a picked suggestion's `lat`/`lon` go to `/score`, `/match`, `/heatmap`, `/compare`, so no second lookup)
- `backend/app/data_source.py` where the data comes from (Munich tables now, PostGIS later, same return format) and the service 2 model
- `backend/scripts/build_munich_data.py` builds the Munich tables; `train_landlord.py` trains service 2; `make_test_values.py` writes the expected values from the original test scripts
- `backend/tests/` pytest; run `cd backend && pytest -q`. `test_against_scripts.py` checks the backend against the test scripts. The database tests in `test_db.py` only run with a `DATABASE_URL` that answers (skipped in the CI pytest job; the Docker job checks `/health` instead).
- `frontend/` React (Vite) app: Check, Compare, Match and Report screens, map with MapLibre (OpenFreeMap tiles, place markers with Maki and Temaki icons, both CC0; U-Bahn blue with a white U, S-Bahn green with a white S; magnets grey-violet, as green is the S-Bahn; all layers are on at the start). UI in German ("Sie") and English: language from the link (`lang=`), the last choice or the browser. Design tokens in `src/styles/tokens.css`, mock data in `public/mock/`. A new UI text goes into both `src/strings.en.js` and `src/strings.de.js`; `npm run check:strings` fails otherwise. Settings, mock mode and checks: `README.md`.
- `docs/api.md` the API contract between backend and frontend, including the error codes (`not_found`, `outside`, `unknown_type`, `unknown_previous_use`, `invalid_point`, `model_not_built`).
- `.devcontainer/` the stage environment: a GitHub Codespace that starts the app from any branch
- `deploy/` config of the live server (`Caddyfile`)
- `docs/deploy.md` the three environments (dev, stage, live), server setup, update, rollback and checks
- `LICENSE` MIT, for the code; `DATA_LICENSE.md` the licences of the data and the model (ODbL, Datenlizenz Deutschland): add every new data source there
- `CONTRIBUTING.md` how to run, test and contribute; also `CODE_OF_CONDUCT.md`, `SECURITY.md` and the issue templates in `.github/ISSUE_TEMPLATE/`

## Rules
- No Claude or AI attribution lines (Co-Authored-By etc.) in commits or pull requests.
- `main` always works. Push directly to `main`; use a branch only when a change is big or risky. Run the backend tests and the frontend build before pushing, and fix CI right away if it fails after a push.
- Never commit `.env` or keys. Large data files stay out of git, except the two files service 2 needs to run (`munich_buildings.csv.gz`, `landlord.joblib`, about 25 MB). Retrain the model only when needed, because every new version stays in the git history.
- If the API response format changes, update `docs/api.md` and the mock files in the same pull request.
- Plain, simple code; comments in English.

## How to run
    cp .env.example .env
    docker compose up --build        # backend on http://localhost:8000/docs
Docker also serves the frontend on http://localhost:5173 (nginx, `/api/` forwarded to the backend).
or without Docker:
    cd backend && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000
    cd frontend && npm install && npm run dev       # http://localhost:5173

Rebuild the tables and the model (only for a new map or a new scikit-learn version), from `backend/` (current map: download and convert first, see `data/README.md`):
    pip install -r scripts/requirements.txt
    python scripts/build_munich_data.py <path to Lagecheck_data> 2020
    python scripts/build_munich_data.py <path to Lagecheck_data> current
    python scripts/train_landlord.py <path to Lagecheck_data>
