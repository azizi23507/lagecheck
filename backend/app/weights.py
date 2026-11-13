"""Business types and their weights.

The weights are FIRST ESTIMATES. They will be replaced by the averages of the
100-point split from our interviews (Part B of the survey), per business type.
Each set of weights must add up to 1.
"""

BUSINESS_TYPES = {
    "cafe": {
        "label": "Café",
        "label_plural": "cafés",
        "competitors": ["cafe"],
        "weights": {"residents": 0.15, "magnets": 0.35, "transit": 0.25, "competition": 0.15, "local": 0.10},
        "tip": "Offer something the street does not have yet, for example breakfast or a quick lunch.",
    },
    "bakery": {
        "label": "Bakery",
        "label_plural": "bakeries",
        "competitors": ["bakery"],
        "weights": {"residents": 0.40, "magnets": 0.10, "transit": 0.15, "competition": 0.25, "local": 0.10},
        "tip": "Stand out with longer opening hours or a small seating corner.",
    },
    "fast_food": {
        "label": "Fast food",
        "label_plural": "fast food places",
        "competitors": ["fast_food"],
        "weights": {"residents": 0.15, "magnets": 0.30, "transit": 0.30, "competition": 0.15, "local": 0.10},
        "tip": "Late opening hours and a clear lunch offer for students work well here.",
    },
    "hair_salon": {
        "label": "Hair salon",
        "label_plural": "hair salons",
        "competitors": ["hairdresser"],
        "weights": {"residents": 0.45, "magnets": 0.05, "transit": 0.10, "competition": 0.30, "local": 0.10},
        "tip": "Focus on a niche, for example short appointments or a specific style.",
    },
}


def check_weights() -> None:
    for key, t in BUSINESS_TYPES.items():
        total = round(sum(t["weights"].values()), 6)
        if total != 1:
            raise ValueError(f"Weights for {key} add up to {total}, not 1")


check_weights()
