# API contract (backend <-> frontend)

Base URL (local): `http://localhost:8000`. Interactive docs: `http://localhost:8000/docs`.
If the format changes, update the mock files in `frontend/public/mock/` in the same commit.

Data: OpenStreetMap (Geofabrik extracts, Munich as of Dec 17, 2026, Berlin as of Dec 23, 2026; `note` gives the date) and Zensus 2022. Addresses must be within 150 m of a reference square (200 m grid over the built-up city); others return 404 `outside`. The Berlin area leaves out the outer edge of the city.

## Cities: `city`
`city` is `munich` (default) or `berlin`; any other value gets a 422. `/city`, `/suggest`, `/score`, `/match` and `/heatmap` take it as an optional query parameter, `/compare` in the body.

- It says where an address **without a town** is looked up. A town in the address comes first: "Oranienstraße 188, Berlin" is found in Berlin with any `city`. With `lat` and `lon`, the point decides.
- Every answer has the field `city` with the city the address is in.
- Everything is compared within one city: `factors`, `score`, `percentile` and `distribution` use the squares of that city (Munich 6,108, Berlin 9,701), and `/match` uses its own model. A score of 87 in Munich and one of 87 in Berlin can't be compared.

## Language: `lang`
`/score`, `/match`, `/compare`, `/business-types` and `/previous-uses` take an optional query parameter `lang`: `en` (default) or `de`. It changes only the texts: `label`, `reasons`, `reliability_note`, the `note` of rare types, `disclaimer` and `note`. Codes (`type`, `fit`, `kind`, error codes) and all numbers are the same in both languages. Any other value gets a 422. Error messages stay English; the frontend has its own text for each code. The texts are in `backend/app/texts.py`; German mocks: `*_example.de.json`.

    GET /score?address=Leopoldstraße%2050,%20München&type=cafe&lang=de
```json
{
  "label": "Café",
  "reasons": {
    "good": ["67 Geschäfte und Restaurants im Umkreis von 200 m (+49 Punkte)", "..."],
    "risk": ["9 Cafés im Umkreis von 300 m, davon 3 näher als 100 m"],
    "tip": "Bieten Sie etwas an, das es in der Straße noch nicht gibt, zum Beispiel Frühstück oder einen schnellen Mittagstisch."
  },
  "disclaimer": "Schätzung auf Basis öffentlicher Daten, keine Garantie für geschäftlichen Erfolg.",
  "note": "Kartendaten vom 17. Dez. 2026."
}
```

## Errors
Every error from our code has the same shape, with a fixed `code` the frontend can rely on (the `message` text may change):
```json
{"detail": {"code": "not_found", "message": "We could not find this address. Check the spelling, or try one of the suggestions.", "address": "Marienplatz 1, Hamburg"}}
```

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | the address could not be found; `address` is the address that failed |
| 404 | `outside` | the address is outside the data areas of both cities; `address` is the address that failed |
| 422 | `different_cities` | `/compare` got addresses in different cities; `address` is the first one in another city |
| 422 | `unknown_type` | `type` is not one of the 22 business types |
| 422 | `unknown_previous_use` | `previous_use` is not one of `/previous-uses` |
| 422 | `invalid_point` | only one of `lat` and `lon` was sent |
| 429 | `too_many_ratings` | `/rating`: more than 10 answers an hour from one connection, or 200 a day from everyone |
| 503 | `rating_not_saved` | `/rating`: neither the database nor GitHub could take the answer |
| 503 | `model_not_built` | `/match` or `/previous-uses` without the trained service 2 model (see `README.md`) |

A request with a missing or malformed parameter gets FastAPI's own 422, where `detail` is a list.

## GET /health
`{"status": "ok", "db": "ok"}`

- `status`: always `"ok"` when the API answers.
- `db`: `"ok"` if the PostGIS database answers, else `"off"`. The database only caches geocoded addresses, so with `"off"` every endpoint still works; found addresses are then forgotten on a restart.

## GET /business-types
22 types, each with `reliability` and `reliability_note` (as in `/score`) and `weights`: the most points each factor can give this type; they add up to 100. Mock: `business_types_example.json`.
```json
[
  {"type": "cafe", "label": "Café", "reliability": "normal", "reliability_note": null, "weights": {"shops": 50, "residents": 7, "magnets": 18, "transit": 15, "competition": 10}},
  {"type": "bakery", "label": "Bakery", "reliability": "normal", "reliability_note": null, "weights": {"shops": 50, "residents": 20, "magnets": 7, "transit": 13, "competition": 10}},
  {"type": "car_repair", "label": "Auto repair", "reliability": "low", "reliability_note": "this type is hard to predict from location", "weights": {"shops": 50, "residents": 13, "magnets": 13, "transit": 14, "competition": 10}},
  "... 22 types: cafe, bakery, fast_food, hair_salon, restaurant, bar, pub, ice_cream, pharmacy, supermarket, kiosk, convenience, clothes, beauty, florist, optician, bicycle, car_repair, butcher, chemist, mobile_phone, books"
]
```

## GET /city?type=...&city=...
The score of all reference squares of a city (200 m) for one type, for the city picture on the home page: `lat`, `lon` and `scores` are lists in the same order. Rounded the same way as `/score`. About 36 kB (Munich) or 57 kB (Berlin) compressed; browsers may keep it for an hour. Mock: `city_example.json`. Error: 422 `unknown_type`.
```json
{"type": "cafe", "city": "munich", "step_m": 200, "lat": [48.07497, "..."], "lon": [11.37832, "..."], "scores": [35, "..."]}
```

## GET /suggest?q=...&city=...
Address suggestions while typing, from Photon (photon.komoot.io, OpenStreetMap data) inside the box of the city (`lang=de`, at most 6). Mock: `suggest_example.json`.

- Only suggestions inside the city: an address with street and house number (`kind` `address`, also a named place at an address), or a named place without one (`kind` `place`). Both can be sent to the other endpoints with their `lat` and `lon`.
- `kind` `street`: a street without a house number (Photon returns only streets for "Leopoldstr"); one per street name. It only completes the street in the field: it has no `housenumber` and its point is not used.
- Queries shorter than 3 characters, and every query when Photon does not answer within 3 s, get the matching demo addresses of the city instead. Answers are cached in memory.
- **The public Photon server is for the demo only.** A real launch needs our own Photon server or a paid plan.
```json
[
  {
    "label": "Leopoldstraße, München",
    "kind": "street",
    "street": "Leopoldstraße",
    "housenumber": null,
    "postcode": null,
    "lat": 48.1812559,
    "lon": 11.5848675
  },
  {
    "label": "Leopoldstraße 50, 80802 München",
    "kind": "address",
    "street": "Leopoldstraße",
    "housenumber": "50",
    "postcode": "80802",
    "lat": 48.1578048,
    "lon": 11.5853266
  }
]
```

## A picked suggestion: `lat` and `lon`
`/score`, `/match` and `/heatmap` also take `lat` and `lon` (optional, both or neither) next to `address`, and `/compare` takes `{"address", "lat", "lon"}` in place of an address string. Then the address is not looked up again: `address` is only the label shown in the answer. The same point gives the same results. Points outside the data areas get 404 `outside`.

    GET /score?address=Leopoldstraße%2050,%2080802%20München&type=cafe&lat=48.1578048&lon=11.5853266

## GET /score?address=...&type=...&city=...&lat=...&lon=...
One address, one business type: the area score (service 1). Mock with all places: `score_example.json`.

    score = 100 × (wR·R + wP·P + wM·M + wT·T + wD·(1 − D))

- `factors`: each factor from 0 to 100, the percentile against all reference squares of the city (75 = higher than 75% of squares).
  `shops` (R): stores and gastronomy within 200 m, without the same type. `residents` (P): residents within 500 m (Zensus). `magnets` (M): schools, universities, supermarkets, offices within 500 m. `transit` (T): rail stations within 600 m, bus stops within 300 m. `competition` (D): same type within 300 m; high means many competitors (a minus).
  `local` is `null` for now (weight 0 until Munich open data is loaded).
- `points`: what each factor adds to the score, rounded to 0.1. `reasons.good` names the factors with the most points.
- `score`: the rounded sum of `points`, so the parts shown add up to the score.
- `percentile`: share of the reference squares of the city with a lower score for this type, from 0 to 100 (ties count half; compared with the exact, unrounded scores). 99.0 = higher than 99.0% of Munich.
- `counts`: raw numbers.
- `distribution`: how the squares of the city are spread over the scores for this type: 50 numbers, the squares with 0 to 1, 2 to 3, ... and 98 to 100 points. Only in `/score`, not in `/compare`.
- `verdict` is still sent but the UI does not show it.
- `reliability`: `"low"` for types whose area score is hard to trust, with `reliability_note` `"this type is hard to predict from location"`; for now only car repair (in our tests the score separates its locations from others only weakly, AUC 0.60 in Munich and 0.61 in Berlin). All other types: `"normal"`, `reliability_note` `null`.
- `places`: everything counted, with `kind` = `competitor`, `shop`, `magnet` or `transit`, and `distance_m` and `walk_min` (80 m per minute).
  - `name`: the OpenStreetMap name, `""` if the place has none.
  - `type`: what the place is, for its map icon: one of the 22 business types; `school`, `university`, `supermarket` or `office` for magnets; `ubahn` (U-Bahn station, tagged as subway in OpenStreetMap), `sbahn` (every other rail station: nearly all are S-Bahn stops) or `bus_stop`; for any other store the OpenStreetMap `shop` or `amenity` value (for example `shoes`).
  - `group`: its color group on the map: `food` (restaurant, café, fast food, bar, pub, ice cream), `shop` (all other stores and services), `magnet` or `transit`. Competitors also have a group; the map draws them in their own color.
- `note`: the date of the map data.
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "city": "munich",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "type": "cafe",
  "label": "Café",
  "radius_m": 500,
  "score": 87,
  "percentile": 99.0,
  "verdict": "good",
  "reliability": "normal",
  "reliability_note": null,
  "factors": {
    "shops": 98,
    "residents": 86,
    "magnets": 97,
    "transit": 98,
    "competition": 98,
    "local": null
  },
  "points": {
    "shops": 49.1,
    "residents": 6.0,
    "magnets": 17.4,
    "transit": 14.6,
    "competition": 0.2
  },
  "counts": {
    "shops": 67,
    "residents": 7710,
    "magnets": 65,
    "bus_stops": 8,
    "stations": 2,
    "competitors": 9
  },
  "reasons": {
    "good": [
      "67 stores and restaurants within 200 m (+49 points)",
      "65 schools, universities, supermarkets and offices within 500 m (+17 points)",
      "Station Giselastraße is a 2 min walk (168 m), 8 bus stops within 300 m (+15 points)"
    ],
    "risk": [
      "9 cafés within 300 m, 3 of them closer than 100 m"
    ],
    "tip": "Offer something the street does not have yet, for example breakfast or a quick lunch."
  },
  "places": [
    {
      "name": "Papa Benz",
      "kind": "shop",
      "category": "shop",
      "type": "restaurant",
      "group": "food",
      "lat": 48.1579472,
      "lon": 11.5851421,
      "distance_m": 21,
      "walk_min": 1
    }
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success.",
  "note": "Map data as of Dec 17, 2026.",
  "distribution": [0, 0, "... 50 numbers"]
}
```

Errors: 404 `not_found` or `outside`, 422 `unknown_type` (see Errors).

## GET /match?address=...&previous_use=...&city=...&lat=...&lon=...
Empty-store ranking (service 2). `previous_use` is optional (default `none`); allowed values come from `/previous-uses`. Mock: `match_example.json`.

- `ranking`: the learned types, 18 in Munich and 21 in Berlin, sorted by `chance` (the chances add up to 1). Each city has its own model, trained on all its openings since 2020, including same-type takeovers, so a previous café makes a café more likely.
  - `chance`: average of the two trained models (logistic regression and random forest).
  - `vs_average`: chance ÷ (1 / number of learned types), so 1.0 = an average type.
  - `fit`: `strong` (vs_average ≥ 2.5), `good` (≥ 1.5), `medium` (≥ 0.75) or `weak`.
  - `area_score`: the `/score` `score` for that type at this address.
  - `reasons`: up to 3 factors that raise this type's chance the most here, only from: residents, magnets, transit, stores within 200 m, the store mix within 200 m, university, school, office or station within 500 m, previous use, building kind and size. Only above-average values are reasons ("Many ...", previous use, building), never "Few ..."; a type can have fewer than 3.
- `rare`: the types with too few openings in the city to learn from (Munich: pharmacy, butcher, chemist, books; Berlin: butcher), with their `area_score` only.
- `building`: the OpenStreetMap building at the address (`area_m2` of its outline box, `levels`, `kind` = residential, commercial, industrial, public, other, or none if no building was found).
- `counts`: `shops`, `magnets`, `stations` and `bus_stops` as in `places`, and `residents` within 500 m. `shops` counts every type, so it can be higher than in `/score`, which leaves out the chosen type.
- `places`: for the map, in the `/score` format: stores and gastronomy within 200 m (`kind` `shop`), schools, universities, supermarkets and offices within 500 m (`magnet`), rail stations within 600 m and bus stops within 300 m (`transit`). No `competitor`: the ranking covers every type, so there is no single type to count as competition.
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "city": "munich",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "previous_use": "none",
  "building": {
    "area_m2": 898,
    "levels": 4,
    "kind": "residential"
  },
  "ranking": [
    {
      "type": "restaurant",
      "label": "Restaurant",
      "chance": 0.189,
      "vs_average": 3.41,
      "fit": "strong",
      "area_score": 87,
      "reasons": [
        "Many university buildings within 500 m",
        "Many bars and pubs within 200 m",
        "Many vacant stores within 200 m"
      ]
    },
    {
      "type": "hair_salon",
      "label": "Hair salon",
      "chance": 0.121,
      "vs_average": 2.19,
      "fit": "good",
      "area_score": 86,
      "reasons": [
        "Residential building",
        "Many residents nearby",
        "Many schools within 500 m"
      ]
    }
  ],
  "rare": [
    {
      "type": "pharmacy",
      "label": "Pharmacy",
      "area_score": 88,
      "note": "too few openings to learn"
    }
  ],
  "places": [
    {
      "name": "Papa Benz",
      "kind": "shop",
      "category": "shop",
      "type": "restaurant",
      "group": "food",
      "lat": 48.1579472,
      "lon": 11.5851421,
      "distance_m": 21,
      "walk_min": 1
    },
    "... magnets and transit as in /score, no competitors"
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success.",
  "note": "Map data as of Dec 17, 2026."
}
```

Errors: 404 `not_found` or `outside`, 422 `unknown_previous_use`, 503 `model_not_built` (the server has no trained model; see `README.md`).

## GET /previous-uses
The 25 allowed values for `previous_use` in `/match`, the same for every city, for a dropdown. Mock: `previous_uses_example.json`. 503 if the model is not built.
```json
[
  {"value": "bakery", "label": "Bakery"},
  {"value": "none", "label": "No known previous use"},
  {"value": "other_shop", "label": "Other store"},
  {"value": "vacant_shop", "label": "Vacant store"},
  "... the 22 business types that occur as previous use, plus none, other_shop, vacant_shop"
]
```

## POST /compare
Body: `{"addresses": ["...", {"address": "...", "lat": 48.16, "lon": 11.58}], "type": "cafe", "city": "munich"}`, 2 or 3 addresses in the same city, each a string or an address with the point of a picked suggestion. Mock: `compare_example.json`. Each result has the `/score` format, without `distribution`.
If an address fails, the 404 `not_found` or `outside` names it in `address`, exactly as it was sent, so the frontend can say which one (A, B or C).
```json
{
  "type": "cafe",
  "city": "munich",
  "best": "Leopoldstraße 50, 80802 München",
  "results": [
    "<same format as /score>",
    "..."
  ]
}
```

## POST /rating
An answer from the page "Rate Lagecheck": the System Usability Scale and a few questions. `sus` has the 10 statements in order, each 1 to 5. The four texts are optional, up to 500 characters each. The answer becomes public in [`docs/usability/`](usability/) (see [deployment](deploy.md#usability-answers)). No mock file: the demo without a server always answers `ok`.
```json
{"lang": "en", "role": "founder", "device": "phone", "done": "yes", "sus": [4, 2, 5, 1, 4, 2, 5, 2, 4, 2],
 "hardest": "Finding Compare", "missing": "", "when": "", "worth": "20"}
```
`role`: `founder`, `broker`, `landlord`, `student` or `other`. `device`: `phone`, `laptop` or `tablet`. `done`: `yes`, `partly` or `no`. Answer: `{"status": "ok"}`. Errors: 429 `too_many_ratings`, 503 `rating_not_saved`, 422 for anything else.

## GET /heatmap?address=...&type=...&radius_m=600&city=...&lat=...&lon=...
Area scores of the reference squares (200 m) around the address, to show better spots nearby, rounded the same way as `/score`. `step_m` is always 200; `radius_m` from 200 to 1000, default 600. `dx` and `dy` are meters from the address. `better` is set if a square scores at least 3 points higher than the address, else `null`. Mock: `heatmap_example.json`.
```json
{
  "address": "Herzogstraße 61, 80803 München",
  "city": "munich",
  "type": "cafe",
  "score_here": 82,
  "step_m": 200,
  "cells": [
    {
      "lat": 48.1587758,
      "lon": 11.5714213,
      "dx": -329,
      "dy": -416,
      "score": 80
    }
  ],
  "better": {
    "score": 87,
    "distance_m": 571,
    "direction": "west",
    "lat": 48.1606131,
    "lon": 11.5687904
  }
}
```
