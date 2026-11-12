# API contract (backend <-> frontend)

Base URL (local): `http://localhost:8000`. Interactive docs: `http://localhost:8000/docs`.
Change this file only together (Aziz and Derrick). If the format changes, update the mock files in `frontend/public/mock/` in the same pull request.

## GET /health
`{"status": "ok"}`

## GET /business-types
List for the dropdown.
```json
[{"type": "cafe", "label": "Café"}, {"type": "bakery", "label": "Bakery"}]
```

## GET /score?address=...&type=...
Score one address for one business type. `type` is one of the values from `/business-types`.

Example: `/score?address=Leopoldstraße 50, München&type=cafe` (places shortened here, full version in `frontend/public/mock/score_example.json`)
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "type": "cafe",
  "radius_m": 500,
  "score": 71,
  "verdict": "good",
  "factors": {
    "residents": 82,
    "magnets": 85,
    "transit": 84,
    "competition": 80,
    "local": 50
  },
  "reasons": {
    "good": [
      "U3/U6 Giselastraße is 168 m away",
      "4 bus stops within 300 m",
      "17 places that bring people within 500 m",
      "Many residents nearby"
    ],
    "risk": [
      "8 cafés within 300 m, 3 of them closer than 100 m"
    ],
    "tip": "Offer something the street does not have yet, for example breakfast or a quick lunch."
  },
  "places": [
    {
      "name": "Espressini",
      "kind": "competitor",
      "category": "cafe",
      "lat": 48.1580479,
      "lon": 11.5856357,
      "distance_m": 35
    },
    {
      "name": "BOU",
      "kind": "competitor",
      "category": "cafe",
      "lat": 48.158311,
      "lon": 11.5852684,
      "distance_m": 56
    },
    {
      "name": "Giselastraße",
      "kind": "transit",
      "category": "bus_stop",
      "lat": 48.1572161,
      "lon": 11.5848691,
      "distance_m": 74
    },
    {
      "name": "Mackbear Coffee CO",
      "kind": "competitor",
      "category": "cafe",
      "lat": 48.1570593,
      "lon": 11.5848953,
      "distance_m": 89
    },
    {
      "name": "Lidl",
      "kind": "magnet",
      "category": "supermarket",
      "lat": 48.1574288,
      "lon": 11.5842336,
      "distance_m": 91
    },
    {
      "name": "Hohenzollernstraße",
      "kind": "transit",
      "category": "bus_stop",
      "lat": 48.1590118,
      "lon": 11.5854056,
      "distance_m": 134
    }
  ],
  "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
  "disclaimer": "Estimate based on public data, no guarantee of business success."
}
```

| Field | Meaning |
|---|---|
| score | 0 to 100, whole number |
| verdict | `good` (70+), `average` (50 to 69), `risky` (below 50) |
| factors | five values 0 to 100. For `competition` a high value means many competitors (bad) |
| reasons | ready to show text: `good` and `risk` lists, one `tip` (can be null) |
| places | points for the map. `kind` is `competitor`, `magnet` or `transit`; `category` is the exact type |
| radius_m | search radius, can be drawn as a circle |
| sources, disclaimer | must be shown under the result |

## GET /match?address=...
Rank all business types for an empty shop.
```json
{
  "address": "Leopoldstraße 50, 80802 München",
  "lat": 48.1578048,
  "lon": 11.5853266,
  "ranking": [
    {
      "type": "bakery",
      "label": "Bakery",
      "score": 74,
      "verdict": "good",
      "main_reason": "U3/U6 Giselastraße is 168 m away"
    },
    {
      "type": "cafe",
      "label": "Café",
      "score": 71,
      "verdict": "good",
      "main_reason": "U3/U6 Giselastraße is 168 m away. 8 cafés within 300 m, 3 of them closer than 100 m"
    }
  ]
}
```

## Errors
| Status | Meaning | Show to the user |
|---|---|---|
| 404 | Address not found (prototype: only demo addresses) | "We could not find this address." |
| 422 | Missing or unknown parameter | Check the form |
| 500 | Server error | "Something went wrong. Please try again." |

## Coming later
- `POST /compare` 2 or 3 addresses side by side
- `GET /report/{id}/pdf` PDF report
