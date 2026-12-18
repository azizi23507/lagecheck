# Analysis: the tests behind the Lagecheck models

These scripts test the area score (service 1) and the empty-shop ranking (service 2) on real openings and closures in Munich (and Berlin as a check), with the OpenStreetMap map of 1 Jan 2020 against today. The backend uses their final settings; `backend/tests/test_against_scripts.py` checks that it gives the same numbers.

## Data (not in git)

The scripts read their data from the **current folder** and write result files there. Run them inside the `Lagecheck_data` folder, with this folder on the import path, for example:

    cd C:\Users\<you>\Documents\Lagecheck_data
    python <path to repo>\analysis\model_analysis.py

`Lagecheck_data` holds the OpenStreetMap downloads (`munich_*.json`, `berlin_*.json`, `context_2020.json`, `types_*.json`, ...), the Zensus 2022 grid `population_0.parquet` and the building outlines. They are large and not in git. Most scripts download missing files themselves (Overpass, Zensus); the city files come from `download_more.py` and the buildings from `download_buildings.py`. Result files the scripts write (`*_results.json`, `*.csv`) are ignored by git.

Packages: `pip install numpy pandas pyarrow pyproj scipy scikit-learn`.

## Scripts and results

Each `expected_output_*.txt` is the full printed output of one run. A rerun on the same data gives the same output (fixed random seeds).

### Service 1: area score

| Script | What it tests | Result | Expected output |
|---|---|---|---|
| `s_vs_huff.py` | Café survival (open on 1 Jan 2020 and still open today): people per competitor (S) against a distance-only Huff model (H). | First survival test; no saved output. | - |
| `survival_test.py` | Café survival for every factor of the old score and the full score. Reuses the downloads of `s_vs_huff.py`. | No saved output. `location_test.py` repeats the survival test for all 4 types. | - |
| `location_test.py` | For café, bakery, fast food, hair salon: how well each factor, the old score and the best mix predict survival, the same type at the spot today, and openings (200 m cells). Adds the new factors R (shops within 200 m), W, A, K, U. | Survival and same-type-at-the-spot stay near guessing (AUC 0.48 to 0.61); openings work well (best mix 0.80 to 0.85, R is the strongest factor). So the score is tested on openings. | `expected_output_service1_location_test.txt` |
| `weights_and_extras.py` | Helper for `model_analysis.py`: learns weights per type and tries the extra factors W, A, K, U. | Used by `model_analysis.py`. | - |
| `model_analysis.py` | Final weights for the 4 main types: effect of each factor, the common R weight, and the final model against the old score, R alone and equal weights (6,028 squares). | Final weights, e.g. café P 0.07, M 0.18, T 0.15, R 0.50, competition 0.10; openings in shop squares 0.765 against 0.714 for the old score. | `expected_output_service1_model_analysis.txt` |
| `fit_all_types.py` | The score for all 22 types on the 6,108 reference squares: generic weights against each type's own weights. | Generic score AUC 0.74 to 0.90 for 21 types, car repair only 0.60 (marked "low reliability" in the API). | `expected_output_service1_all_types.txt` |

### Service 2: empty-shop ranking

| Script | What it tests | Result | Expected output |
|---|---|---|---|
| `landlord_test.py` | First version: for each square with an opening, rank all 22 types with one score per type (P, M, T, R, competition) and check the real type is in the top 3. Runs on every city with data in the folder (now Munich and Berlin; it ran on Munich only before the Berlin download). Also provides the 200 m reference grid (`load_city`) for the other scripts. | Barely better than guessing the most common types (top 3: 34.8 % against 33.0 %). This led to the model in v2. | `expected_output_service2_landlord_test.txt` |
| `building_test.py` | Helper for v2: loads the OSM building outlines and tests whether the building (size, floors, kind) helps. | Used by the v2 scripts; no saved output. | - |
| `final_landlord_test_v2.py` | The final model: multinomial logistic regression (C = 0.003) plus random forest, 73 factors (location, previous use, building), spatial cross-validation. Main result on case set (a), without same-type takeovers. | Munich top 3: 50.2 % against 37.1 % for the guess (+13.1 points); the old model 47.0 %. | `expected_output_service2_v2.txt` |
| `final_landlord_test_v2_official.py` | v2 with the official Bavarian buildings (Hausumringe and LoD2) instead of OSM. | Top 3: 49.4 % against 50.2 % with OSM, so the backend keeps OSM buildings. | `expected_output_service2_v2_official.txt` |
| `final_landlord_test_v2_city.py` | v2 for another city with the settings fixed on Munich: test 1 within the city, test 2 trained on Munich and tested on Berlin. Includes a fairer guess from the test city's own shares. | Berlin within the city: 48.2 % against 39.9 % (+8.3). Trained on Munich: 47.1 % against 41.4 % (+5.7); trained in Berlin on the same number of cases: 49.2 %. Munich run: same results as v2 plus the fairer guess. | `expected_output_service2_v2_city_berlin.txt` (run `berlin --train munich`), `expected_output_service2_v2_city_munich.txt` (run `munich`) |

Not included: `final_landlord_test.py`, the first version of the final landlord test, replaced by `final_landlord_test_v2.py`.

## How the scripts depend on each other

`location_test.py` holds the shared loading functions; most scripts import it. Keep all scripts in one folder.

    weights_and_extras.py       imports location_test
    model_analysis.py           imports location_test, weights_and_extras
    landlord_test.py            imports location_test, model_analysis
    fit_all_types.py            imports location_test, landlord_test, model_analysis
    building_test.py            imports location_test, landlord_test, model_analysis
    final_landlord_test_v2.py   imports location_test, landlord_test, model_analysis, building_test
    final_landlord_test_v2_city.py       imports the same plus final_landlord_test_v2
    final_landlord_test_v2_official.py   imports location_test, building_test, final_landlord_test_v2
    s_vs_huff.py, survival_test.py       stand alone
