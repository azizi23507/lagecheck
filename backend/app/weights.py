"""Business types, their OpenStreetMap tags and their weights.

Score = 100 * (wR*R + wP*P + wM*M + wT*T + wD*(1 - D) + wL*L)

R shops and gastronomy nearby, P residents, M magnets, T transit,
D same type nearby (a minus), L local context.

Weights come from the Munich tests (model_analysis.py for the four main types,
fit_all_types.py for the other 18). L stays at 0 until Munich open data is
loaded and tested. Each set of weights must add up to 1.
"""

# weight keys, in the order the API shows them
FACTORS = ["shops", "residents", "magnets", "transit", "competition", "local"]

GENERIC_WEIGHTS = {"shops": 0.50, "residents": 0.13, "magnets": 0.13, "transit": 0.14, "competition": 0.10, "local": 0.0}

# type, OSM key, OSM value: same tags as download_more.py. The names are in texts.py.
_TYPES = [
    ("cafe", "amenity", "cafe"),
    ("bakery", "shop", "bakery"),
    ("fast_food", "amenity", "fast_food"),
    ("hair_salon", "shop", "hairdresser"),
    ("restaurant", "amenity", "restaurant"),
    ("bar", "amenity", "bar"),
    ("pub", "amenity", "pub"),
    ("ice_cream", "amenity", "ice_cream"),
    ("pharmacy", "amenity", "pharmacy"),
    ("supermarket", "shop", "supermarket"),
    ("kiosk", "shop", "kiosk"),
    ("convenience", "shop", "convenience"),
    ("clothes", "shop", "clothes"),
    ("beauty", "shop", "beauty"),
    ("florist", "shop", "florist"),
    ("optician", "shop", "optician"),
    ("bicycle", "shop", "bicycle"),
    ("car_repair", "shop", "car_repair"),
    ("butcher", "shop", "butcher"),
    ("chemist", "shop", "chemist"),
    ("mobile_phone", "shop", "mobile_phone"),
    ("books", "shop", "books"),
]

# learned in model_analysis.py (R, P, M, T, D); all other types use GENERIC_WEIGHTS
_OWN_WEIGHTS = {
    "cafe": {"shops": 0.50, "residents": 0.07, "magnets": 0.18, "transit": 0.15, "competition": 0.10, "local": 0.0},
    "bakery": {"shops": 0.50, "residents": 0.20, "magnets": 0.07, "transit": 0.13, "competition": 0.10, "local": 0.0},
    "fast_food": {"shops": 0.49, "residents": 0.07, "magnets": 0.17, "transit": 0.17, "competition": 0.10, "local": 0.0},
    "hair_salon": {"shops": 0.49, "residents": 0.27, "magnets": 0.07, "transit": 0.07, "competition": 0.10, "local": 0.0},
}

# Types whose area score is hard to trust: in fit_all_types.py the score separates
# their locations from other squares only weakly (car repair: AUC 0.60, all others 0.73 or more).
_LOW_RELIABILITY = {"car_repair"}

BUSINESS_TYPES = {
    key: {
        "osm": (osm_key, osm_value),
        "weights": _OWN_WEIGHTS.get(key, GENERIC_WEIGHTS),
        "reliability": "low" if key in _LOW_RELIABILITY else "normal",
    }
    for key, osm_key, osm_value in _TYPES
}


def check_weights() -> None:
    for key, t in BUSINESS_TYPES.items():
        if list(t["weights"]) != FACTORS:
            raise ValueError(f"Weights for {key} must use the keys {FACTORS}")
        total = round(sum(t["weights"].values()), 6)
        if total != 1:
            raise ValueError(f"Weights for {key} add up to {total}, not 1")


check_weights()
