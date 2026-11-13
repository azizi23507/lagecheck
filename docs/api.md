# API contract (backend <-> frontend)

Base URL (local): `http://localhost:8000`. Interactive docs: `http://localhost:8000/docs`.
Change this file only together (Aziz and Derrick). If the format changes, update the mock files in `frontend/public/mock/` in the same pull request.

Prototype limits: data only for the demo area Munich Schwabing. Addresses outside it return 404 with a plain message.

## GET /health
`{"status": "ok"}`

## GET /business-types
```json
[
  {
    "type": "cafe",
    "label": "Café"
  },
  {
    "type": "bakery",
    "label": "Bakery"
  },
  {
    "type": "fast_food",
    "label": "Fast food"
  },
  {
    "type": "hair_salon",
    "label": "Hair salon"
  }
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
One address, one business type. Mock with all places: `score_example.json`.
Factors are 0 to 100. Magnets, transit and competition are percentiles against about 260 reference points in the demo area (75 = better than 75 % of places). For competition, high means many competitors (a risk). `verdict` is still sent but the UI does not show it.
Every place has `distance_m` and `walk_min` (80 m per minute).
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "type": "cafe",
  "label": "Café",
  "radius_m": 500,
  "score": 79,
  "verdict": "good",
  "factors": {
    "residents": 82,
    "magnets": 88,
    "transit": 93,
    "competition": 52,
    "local": 50
  },
  "counts": {
    "magnets": 21,
    "competitors": 8,
    "bus_stops": 4,
    "stations": 2
  },
  "reasons": {
    "good": [
      "U-Bahn Giselastraße is a 2 min walk (168 m)",
      "4 bus stops within 300 m",
      "21 schools, universities and supermarkets within 500 m",
      "Many residents nearby"
    ],
    "risk": [],
    "tip": null
  },
  "places": [
    {
      "name": "Espressini",
      "kind": "competitor",
      "category": "cafe",
      "lat": 48.1580479,
      "lon": 11.5856357,
      "distance_m": 35,
      "walk_min": 1
    },
    {
      "name": "BOU",
      "kind": "competitor",
      "category": "cafe",
      "lat": 48.158311,
      "lon": 11.5852684,
      "distance_m": 56,
      "walk_min": 1
    }
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success.",
  "note": "Prototype: demo area Munich Schwabing. Residents are an estimate until the Zensus grid is loaded."
}
```

Errors: 404 address not found or outside the demo area, 422 unknown type.

## GET /match?address=...
All business types ranked for an empty shop. Mock: `match_example.json`.
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "ranking": [
    {
      "type": "cafe",
      "label": "Café",
      "score": 79,
      "verdict": "good",
      "main_reason": "U-Bahn Giselastraße is a 2 min walk (168 m)"
    },
    {
      "type": "hair_salon",
      "label": "Hair salon",
      "score": 78,
      "verdict": "good",
      "main_reason": "U-Bahn Giselastraße is a 2 min walk (168 m)"
    },
    {
      "type": "fast_food",
      "label": "Fast food",
      "score": 75,
      "verdict": "good",
      "main_reason": "U-Bahn Giselastraße is a 2 min walk (168 m). 8 fast food places within 300 m, 1 of them closer than 100 m"
    },
    {
      "type": "bakery",
      "label": "Bakery",
      "score": 70,
      "verdict": "good",
      "main_reason": "U-Bahn Giselastraße is a 2 min walk (168 m). 4 bakeries within 300 m, 1 of them closer than 100 m"
    }
  ]
}
```

## POST /compare
Body: `{"addresses": ["...", "..."], "type": "cafe"}`, 2 or 3 addresses. Mock: `compare_example.json`.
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

## GET /heatmap?address=...&type=...&radius_m=400&step_m=50
Scores on a grid around the address (only cells near buildings). `better` is set if a spot scores at least 3 points higher, else `null`. Mock: `heatmap_example.json`.
```json
{
  "address": "Herzogstraße 61, 80803 München",
  "type": "cafe",
  "score_here": 33,
  "step_m": 50,
  "cells": [
    {
      "lat": 48.15886075530003,
      "lon": 11.5759519,
      "dx": 0,
      "dy": -400,
      "score": 40
    },
    {
      "lat": 48.15930991088753,
      "lon": 11.573933057469716,
      "dx": -150,
      "dy": -350,
      "score": 42
    }
  ],
  "better": {
    "score": 67,
    "distance_m": 400,
    "direction": "east",
    "lat": 48.162454,
    "lon": 11.581335480080753
  }
}
```
