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
GENERIC_TIP = "Offer something the street does not have yet."

# type: (label, plural label, OSM key, OSM value), same tags as download_more.py
_TYPES = [
    ("cafe", "Café", "cafés", "amenity", "cafe"),
    ("bakery", "Bakery", "bakeries", "shop", "bakery"),
    ("fast_food", "Fast food", "fast food places", "amenity", "fast_food"),
    ("hair_salon", "Hair salon", "hair salons", "shop", "hairdresser"),
    ("restaurant", "Restaurant", "restaurants", "amenity", "restaurant"),
    ("bar", "Bar", "bars", "amenity", "bar"),
    ("pub", "Pub", "pubs", "amenity", "pub"),
    ("ice_cream", "Ice cream", "ice cream shops", "amenity", "ice_cream"),
    ("pharmacy", "Pharmacy", "pharmacies", "amenity", "pharmacy"),
    ("supermarket", "Supermarket", "supermarkets", "shop", "supermarket"),
    ("kiosk", "Kiosk", "kiosks", "shop", "kiosk"),
    ("convenience", "Convenience store", "convenience stores", "shop", "convenience"),
    ("clothes", "Clothes shop", "clothes shops", "shop", "clothes"),
    ("beauty", "Beauty salon", "beauty salons", "shop", "beauty"),
    ("florist", "Florist", "florists", "shop", "florist"),
    ("optician", "Optician", "opticians", "shop", "optician"),
    ("bicycle", "Bicycle shop", "bicycle shops", "shop", "bicycle"),
    ("car_repair", "Car repair", "car repair shops", "shop", "car_repair"),
    ("butcher", "Butcher", "butchers", "shop", "butcher"),
    ("chemist", "Drugstore", "drugstores", "shop", "chemist"),
    ("mobile_phone", "Mobile phone shop", "mobile phone shops", "shop", "mobile_phone"),
    ("books", "Bookshop", "bookshops", "shop", "books"),
]

# learned in model_analysis.py (R, P, M, T, D); all other types use GENERIC_WEIGHTS
_OWN_WEIGHTS = {
    "cafe": {"shops": 0.50, "residents": 0.07, "magnets": 0.18, "transit": 0.15, "competition": 0.10, "local": 0.0},
    "bakery": {"shops": 0.50, "residents": 0.20, "magnets": 0.07, "transit": 0.13, "competition": 0.10, "local": 0.0},
    "fast_food": {"shops": 0.49, "residents": 0.07, "magnets": 0.17, "transit": 0.17, "competition": 0.10, "local": 0.0},
    "hair_salon": {"shops": 0.49, "residents": 0.27, "magnets": 0.07, "transit": 0.07, "competition": 0.10, "local": 0.0},
}

_TIPS = {
    "cafe": "Offer something the street does not have yet, for example breakfast or a quick lunch.",
    "bakery": "Stand out with longer opening hours or a small seating corner.",
    "fast_food": "Late opening hours and a clear lunch offer for students work well here.",
    "hair_salon": "Focus on a niche, for example short appointments or a specific style.",
}

# Types whose area score is hard to trust: in fit_all_types.py the score separates
# their locations from other squares only weakly (car repair: AUC 0.60, all others 0.73 or more).
_LOW_RELIABILITY = {"car_repair": "this type is hard to predict from location"}

BUSINESS_TYPES = {
    key: {
        "label": label,
        "label_plural": plural,
        "osm": (osm_key, osm_value),
        "weights": _OWN_WEIGHTS.get(key, GENERIC_WEIGHTS),
        "tip": _TIPS.get(key, GENERIC_TIP),
        "reliability": "low" if key in _LOW_RELIABILITY else "normal",
        "reliability_note": _LOW_RELIABILITY.get(key),
    }
    for key, label, plural, osm_key, osm_value in _TYPES
}


def check_weights() -> None:
    for key, t in BUSINESS_TYPES.items():
        if list(t["weights"]) != FACTORS:
            raise ValueError(f"Weights for {key} must use the keys {FACTORS}")
        total = round(sum(t["weights"].values()), 6)
        if total != 1:
            raise ValueError(f"Weights for {key} add up to {total}, not 1")


check_weights()
