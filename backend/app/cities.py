"""The cities Lagecheck covers.

A city goes in here after its test: analysis/service1_city_test.py for the area score and
analysis/final_landlord_test_v2_city.py for the empty-store ranking. Scores are percentiles
within the city itself, so a score in Berlin and a score in Munich can't be compared.
"""

CITIES = {
    "munich": {
        "name": {"en": "Munich", "de": "München"},
        "words": ("munchen", "muenchen", "munich"),       # in an address, after geocode._plain()
        "osm_name": "München",                            # as OpenStreetMap, Photon and Nominatim write it
        "box": (48.06, 11.36, 48.25, 11.72),              # south, west, north, east: the area of our data
        "center": (48.137, 11.575),                       # Marienplatz
    },
    "berlin": {
        "name": {"en": "Berlin", "de": "Berlin"},
        "words": ("berlin",),
        "osm_name": "Berlin",
        "box": (52.40, 13.20, 52.62, 13.60),
        "center": (52.5219, 13.4132),                     # Alexanderplatz
    },
}
DEFAULT = "munich"
