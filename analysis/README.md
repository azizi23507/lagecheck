# Analysis: the tests behind the models

These scripts test the area score (service 1) and the empty-shop ranking (service 2) on real openings and closures: the OpenStreetMap map of 1 Jan 2020 against today, in Munich, with Berlin as a check. The backend uses their final settings, and `backend/tests/test_against_scripts.py` checks that it gives the same numbers.

Each `expected_output_*.txt` is the full output of one run. The raw data is not in git. AUC: 0.5 is guessing, 1 is perfect. Top 3: how often the type that really opened is among the first three.

## Service 1: area score

| Script | What it tests | Number it backs | Output |
|---|---|---|---|
| `s_vs_huff.py` | café survival: people per competitor against a Huff model | first try, no saved output | - |
| `survival_test.py` | café survival: every factor of the old score | repeated for 4 types in `location_test.py` | - |
| `location_test.py` | what the factors can predict for 4 types: survival, same type at the spot, or openings | survival stays near guessing (AUC 0.48 to 0.61), openings work (0.80 to 0.85), nearby shops are the strongest factor | `expected_output_service1_location_test.txt` |
| `weights_and_extras.py` | helper: learns weights per type, tries extra factors | used by `model_analysis.py` | - |
| `model_analysis.py` | final weights of the 4 main types | café openings AUC 0.765 against 0.714 for the old score | `expected_output_service1_model_analysis.txt` |
| `fit_all_types.py` | the score for all 22 types | AUC 0.74 to 0.90 for 21 types, car repair only 0.60 ("low reliability" in the app) | `expected_output_service1_all_types.txt` |

## Service 2: empty-shop ranking

| Script | What it tests | Number it backs | Output |
|---|---|---|---|
| `landlord_test.py` | first version: rank the types by one score each | top 3: 34.8 % against 33.0 % for guessing the most common types, so a learned model was needed | `expected_output_service2_landlord_test.txt` |
| `building_test.py` | helper: does the building help? | used by the v2 scripts | - |
| `final_landlord_test_v2.py` | the final model, with spatial cross-validation and without same-type takeovers | Munich top 3: 50.2 % against 37.1 % for the guess, old model 47.0 % | `expected_output_service2_v2.txt` |
| `final_landlord_test_v2_official.py` | the same with official Bavarian building data | top 3: 49.4 % against 50.2 % with OpenStreetMap, so the app keeps OpenStreetMap | `expected_output_service2_v2_official.txt` |
| `final_landlord_test_v2_city.py` | the same settings in Berlin, and a fairer guess from the city's own shares | Berlin top 3: 48.2 % against 39.9 %; trained on Munich only: 47.1 % against 41.4 % | `expected_output_service2_v2_city_berlin.txt`, `expected_output_service2_v2_city_munich.txt` |

`final_landlord_test.py`, the first version of the final test, was replaced by v2 and is not included.
