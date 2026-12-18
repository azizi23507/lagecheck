# API contract (backend <-> frontend)

Base URL (local): `http://localhost:8000`. Interactive docs: `http://localhost:8000/docs`.
If the format changes, update the mock files in `frontend/public/mock/` in the same pull request.

Data: Munich, OpenStreetMap map as of 1 Jan 2020 and Zensus 2022. Addresses must be within 150 m of a Munich reference square (200 m grid over the built-up city); others return 404 `outside`.

## Errors
Every error from our code has the same shape, with a fixed `code` the frontend can rely on (the `message` text may change):
```json
{"detail": {"code": "not_found", "message": "We could not find this address. Check the spelling, or try one of the suggestions.", "address": "Marienplatz 1, Hamburg"}}
```

| Status | `code` | When |
|---|---|---|
| 404 | `not_found` | the address could not be found; `address` is the address that failed |
| 404 | `outside` | the address is outside the Munich data area; `address` is the address that failed |
| 422 | `unknown_type` | `type` is not one of the 22 business types |
| 422 | `unknown_previous_use` | `previous_use` is not one of `/previous-uses` |
| 503 | `model_not_built` | `/match` or `/previous-uses` without the trained service 2 model (see `data/README.md`) |

A request with a missing or malformed parameter gets FastAPI's own 422, where `detail` is a list.

## GET /health
`{"status": "ok"}`

## GET /business-types
22 types, each with `reliability` and `reliability_note` (as in `/score`). Mock: `business_types_example.json`.
```json
[
  {"type": "cafe", "label": "Café", "reliability": "normal", "reliability_note": null},
  {"type": "bakery", "label": "Bakery", "reliability": "normal", "reliability_note": null},
  {"type": "car_repair", "label": "Car repair", "reliability": "low", "reliability_note": "this type is hard to predict from location"},
  "... 22 types: cafe, bakery, fast_food, hair_salon, restaurant, bar, pub, ice_cream, pharmacy, supermarket, kiosk, convenience, clothes, beauty, florist, optician, bicycle, car_repair, butcher, chemist, mobile_phone, books"
]
```

## GET /suggest?q=...
Address suggestions while typing (prototype: saved demo addresses). Mock: `suggest_example.json`.
```json
[
  {
    "address": "Herzogstraße 61, 80803 München",
    "lat": 48.162454,
    "lon": 11.5759519
  }
]
```

## GET /score?address=...&type=...
One address, one business type: the area score (service 1). Mock with all places: `score_example.json`.

    score = 100 × (wR·R + wP·P + wM·M + wT·T + wD·(1 − D))

- `factors`: each factor from 0 to 100, the percentile against all Munich reference squares (75 = higher than 75 % of squares).
  `shops` (R): shops and gastronomy within 200 m, without the same type. `residents` (P): residents within 500 m (Zensus). `magnets` (M): schools, universities, supermarkets, offices within 500 m. `transit` (T): rail stations within 600 m, bus stops within 300 m. `competition` (D): same type within 300 m; high means many competitors (a minus).
  `local` is `null` for now (weight 0 until Munich open data is loaded).
- `points`: what each factor adds to the score, rounded to 0.1. `reasons.good` names the factors with the most points.
- `score`: the rounded sum of `points`, so the parts shown add up to the score.
- `percentile`: share of the 6,108 Munich reference squares with a lower score for this type, from 0 to 100 (ties count half; compared with the exact, unrounded scores). 99.6 = higher than 99.6 % of Munich.
- `counts`: raw numbers.
- `verdict` is still sent but the UI does not show it.
- `reliability`: `"low"` for types whose area score is hard to trust, with `reliability_note` `"this type is hard to predict from location"`; for now only car repair (in our Munich test the score separates its locations from others only weakly, AUC 0.60). All other types: `"normal"`, `reliability_note` `null`.
- `places`: everything counted, with `kind` = `competitor`, `shop`, `magnet` or `transit`, and `distance_m` and `walk_min` (80 m per minute).
- `note`: the date of the map data.
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "type": "cafe",
  "label": "Café",
  "radius_m": 500,
  "score": 88,
  "percentile": 99.6,
  "verdict": "good",
  "reliability": "normal",
  "reliability_note": null,
  "factors": {
    "shops": 99,
    "residents": 86,
    "magnets": 99,
    "transit": 98,
    "competition": 98,
    "local": null
  },
  "points": {
    "shops": 49.4,
    "residents": 6.0,
    "magnets": 17.8,
    "transit": 14.7,
    "competition": 0.2
  },
  "counts": {
    "shops": 74,
    "residents": 7710,
    "magnets": 53,
    "bus_stops": 8,
    "stations": 2,
    "competitors": 9
  },
  "reasons": {
    "good": [
      "74 shops and restaurants within 200 m (+49 points)",
      "53 schools, universities, supermarkets and offices within 500 m (+18 points)",
      "Station Giselastraße is a 2 min walk (168 m), 8 bus stops within 300 m (+15 points)"
    ],
    "risk": [
      "9 cafés within 300 m, 1 of them closer than 100 m"
    ],
    "tip": "Offer something the street does not have yet, for example breakfast or a quick lunch."
  },
  "places": [
    {
      "name": "Bachmaier Hofbräu",
      "kind": "shop",
      "category": "shop",
      "lat": 48.1579472,
      "lon": 11.5851421,
      "distance_m": 21,
      "walk_min": 1
    }
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success.",
  "note": "Map data as of 1 Jan 2020."
}
```

Errors: 404 `not_found` or `outside`, 422 `unknown_type` (see Errors).

## GET /match?address=...&previous_use=...
Empty-shop ranking (service 2). `previous_use` is optional (default `none`); allowed values come from `/previous-uses`. Mock: `match_example.json`.

- `ranking`: the 18 learned types, sorted by `chance` (the chances add up to 1). The model is trained on all Munich openings since 2020, including same-type takeovers, so a previous café makes a café more likely.
  - `chance`: average of the two trained models (logistic regression and random forest).
  - `vs_average`: chance ÷ (1/18), so 1.0 = an average type.
  - `fit`: `strong` (vs_average ≥ 2.5), `good` (≥ 1.5), `medium` (≥ 0.75) or `weak`.
  - `area_score`: the `/score` `score` for that type at this address.
  - `reasons`: up to 3 factors that raise this type's chance the most here, only from: residents, magnets, transit, shops within 200 m, the shop mix within 200 m, university, school, office or station within 500 m, previous use, building kind and size. Only above-average values are reasons ("Many ...", previous use, building), never "Few ..."; a type can have fewer than 3.
- `rare`: the 4 types with too few openings in Munich to learn (pharmacy, butcher, chemist, books), with their `area_score` only.
- `building`: the OpenStreetMap building at the address (`area_m2` of its outline box, `levels`, `kind` = residential, commercial, industrial, public, other, or none if no building was found).
```json
{
  "address": "Leopoldstraße 50, 80802 München",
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
      "chance": 0.209,
      "vs_average": 3.77,
      "fit": "strong",
      "area_score": 87,
      "reasons": [
        "Many university buildings within 500 m",
        "Many bars and pubs within 200 m",
        "Many cafés and restaurants within 200 m"
      ]
    },
    {
      "type": "beauty",
      "label": "Beauty salon",
      "chance": 0.111,
      "vs_average": 2.01,
      "fit": "good",
      "area_score": 87,
      "reasons": [
        "Residential building",
        "Many university buildings within 500 m",
        "Many beauty and hair shops within 200 m"
      ]
    }
  ],
  "rare": [
    {
      "type": "pharmacy",
      "label": "Pharmacy",
      "area_score": 89,
      "note": "too few openings to learn"
    }
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success.",
  "note": "Map data as of 1 Jan 2020."
}
```

Errors: 404 `not_found` or `outside`, 422 `unknown_previous_use`, 503 `model_not_built` (the server has no trained model; see `data/README.md`).

## GET /previous-uses
The 25 allowed values for `previous_use` in `/match`, for a dropdown. Mock: `previous_uses_example.json`. 503 if the model is not built.
```json
[
  {"value": "bakery", "label": "Bakery"},
  {"value": "none", "label": "No known previous use"},
  {"value": "other_shop", "label": "Other shop"},
  {"value": "vacant_shop", "label": "Vacant shop"},
  "... the 22 business types that occur as previous use, plus none, other_shop, vacant_shop"
]
```

## POST /compare
Body: `{"addresses": ["...", "..."], "type": "cafe"}`, 2 or 3 addresses. Mock: `compare_example.json`. Each result has the `/score` format.
If an address fails, the 404 `not_found` or `outside` names it in `address`, exactly as it was sent, so the frontend can say which one (A, B or C).
```json
{
  "type": "cafe",
  "best": "Leopoldstraße 50, 80802 München",
  "results": [
    "<same format as /score>",
    "..."
  ]
}
```

## GET /heatmap?address=...&type=...&radius_m=600
Area scores of the Munich reference squares (200 m) around the address, to show better spots nearby, rounded the same way as `/score`. `step_m` is always 200; `radius_m` from 200 to 1000, default 600. `dx` and `dy` are metres from the address. `better` is set if a square scores at least 3 points higher than the address, else `null`. Mock: `heatmap_example.json`.
```json
{
  "address": "Herzogstraße 61, 80803 München",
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
