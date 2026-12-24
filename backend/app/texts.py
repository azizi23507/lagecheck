"""All texts the API sends, in English and German (the lang parameter, default "en").

Both languages have the same keys (tests/test_texts.py checks this).
Error messages stay English: the frontend shows its own text for each error code.
"""
from __future__ import annotations

LANGS = ("en", "de")

# type: (label, plural)
TYPE_LABELS = {
    "en": {
        "cafe": ("Café", "cafés"), "bakery": ("Bakery", "bakeries"), "fast_food": ("Fast food", "fast food places"),
        "hair_salon": ("Hair salon", "hair salons"), "restaurant": ("Restaurant", "restaurants"), "bar": ("Bar", "bars"),
        "pub": ("Pub", "pubs"), "ice_cream": ("Ice cream", "ice cream shops"), "pharmacy": ("Pharmacy", "pharmacies"),
        "supermarket": ("Supermarket", "supermarkets"), "kiosk": ("Kiosk", "kiosks"),
        "convenience": ("Convenience store", "convenience stores"), "clothes": ("Clothing store", "clothing stores"),
        "beauty": ("Beauty salon", "beauty salons"), "florist": ("Florist", "florists"), "optician": ("Optician", "opticians"),
        "bicycle": ("Bike shop", "bike shops"), "car_repair": ("Auto repair", "auto repair shops"),
        "butcher": ("Butcher", "butchers"), "chemist": ("Drugstore", "drugstores"),
        "mobile_phone": ("Cell phone store", "cell phone stores"), "books": ("Bookstore", "bookstores"),
    },
    "de": {
        "cafe": ("Café", "Cafés"), "bakery": ("Bäckerei", "Bäckereien"), "fast_food": ("Imbiss", "Imbisse"),
        "hair_salon": ("Friseursalon", "Friseursalons"), "restaurant": ("Restaurant", "Restaurants"), "bar": ("Bar", "Bars"),
        "pub": ("Kneipe", "Kneipen"), "ice_cream": ("Eisdiele", "Eisdielen"), "pharmacy": ("Apotheke", "Apotheken"),
        "supermarket": ("Supermarkt", "Supermärkte"), "kiosk": ("Kiosk", "Kioske"),
        "convenience": ("Minimarkt", "Minimärkte"), "clothes": ("Modegeschäft", "Modegeschäfte"),
        "beauty": ("Kosmetikstudio", "Kosmetikstudios"), "florist": ("Blumenladen", "Blumenläden"), "optician": ("Optiker", "Optiker"),
        "bicycle": ("Fahrradladen", "Fahrradläden"), "car_repair": ("Kfz-Werkstatt", "Kfz-Werkstätten"),
        "butcher": ("Metzgerei", "Metzgereien"), "chemist": ("Drogerie", "Drogerien"),
        "mobile_phone": ("Handyshop", "Handyshops"), "books": ("Buchhandlung", "Buchhandlungen"),
    },
}

# tip per type, "" = all other types
TIPS = {
    "en": {
        "": "Offer something the street does not have yet.",
        "cafe": "Offer something the street does not have yet, for example breakfast or a quick lunch.",
        "bakery": "Stand out with longer opening hours or a small seating corner.",
        "fast_food": "Late opening hours and a clear lunch offer for students work well here.",
        "hair_salon": "Focus on a niche, for example short appointments or a specific style.",
    },
    "de": {
        "": "Bieten Sie etwas an, das es in der Straße noch nicht gibt.",
        "cafe": "Bieten Sie etwas an, das es in der Straße noch nicht gibt, zum Beispiel Frühstück oder einen schnellen Mittagstisch.",
        "bakery": "Heben Sie sich mit längeren Öffnungszeiten oder einer kleinen Sitzecke ab.",
        "fast_food": "Lange Öffnungszeiten am Abend und ein klares Mittagsangebot für Studierende kommen hier gut an.",
        "hair_salon": "Setzen Sie auf eine Nische, zum Beispiel kurze Termine oder einen bestimmten Stil.",
    },
}

TEXTS = {
    "en": {
        "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
        "disclaimer": "Estimate based on public data, no guarantee of business success.",
        "map_date": "Map data as of {date}.",
        "low_reliability": "this type is hard to predict from location",
        "rare": "too few openings to learn",
        # reasons of service 1
        "shops": "{n} stores and restaurants within {r} m",
        "residents": "About {n} residents within {r} m",
        "magnets": "{n} schools, universities, supermarkets and offices within {r} m",
        "bus": "{n} bus stops within {r} m",
        "bus_one": "{n} bus stops within {r} m",
        "station": "Station {name} is a {min} min walk ({m} m), {bus}",
        "no_station": "No rail station within {r} m, {bus}",
        "competition": "{n} {type} within {r} m",
        "closer": ", {n} of them closer than 100 m",
        "points": " (+{n} points)",
        "points_one": " (+{n} points)",
        # reasons of service 2
        "many_residents": "Many residents nearby",
        "many_magnets": "Many schools, universities, supermarkets and offices nearby",
        "good_transit": "Good public transit",
        "many_shops": "Many stores and restaurants within 200 m",
        "many": "Many {what} within {r} m",
        "previous": "Previous use: {use}",
        "large_building": "Large building",
        "mix": {"fashion": "fashion stores", "daily food": "food stores", "beauty": "beauty and hair salons",
                "nightlife": "bars and pubs", "gastro": "cafés and restaurants", "services": "service businesses",
                "culture": "book and culture stores", "cars": "auto shops", "vacant": "vacant stores"},
        "near": {"uni": "university buildings", "school": "schools", "office": "offices", "station": "rail stations"},
        "kind": {"residential": "Residential building", "commercial": "Commercial building",
                 "industrial": "Industrial building", "public": "Public building"},
        "previous_use": {"none": "No known previous use", "vacant shop": "Vacant store", "other shop": "Other store",
                         "other gastro": "Other food and drink"},
    },
    "de": {
        "sources": "© OpenStreetMap contributors, Destatis (Zensus 2022)",
        "disclaimer": "Schätzung auf Basis öffentlicher Daten, keine Garantie für geschäftlichen Erfolg.",
        "map_date": "Kartendaten vom {date}.",
        "low_reliability": "diese Branche lässt sich aus der Lage nur schwer vorhersagen",
        "rare": "zu wenige Eröffnungen für eine Einordnung",
        "shops": "{n} Geschäfte und Restaurants im Umkreis von {r} m",
        "residents": "Rund {n} Einwohner im Umkreis von {r} m",
        "magnets": "{n} Schulen, Universitäten, Supermärkte und Büros im Umkreis von {r} m",
        "bus": "{n} Bushaltestellen im Umkreis von {r} m",
        "bus_one": "{n} Bushaltestelle im Umkreis von {r} m",
        "station": "Bahnstation {name}: {min} Min. zu Fuß ({m} m), {bus}",
        "no_station": "Keine Bahnstation im Umkreis von {r} m, {bus}",
        "competition": "{n} {type} im Umkreis von {r} m",
        "closer": ", davon {n} näher als 100 m",
        "points": " (+{n} Punkte)",
        "points_one": " (+{n} Punkt)",
        "many_residents": "Viele Einwohner in der Nähe",
        "many_magnets": "Viele Schulen, Universitäten, Supermärkte und Büros in der Nähe",
        "good_transit": "Gute ÖPNV-Anbindung",
        "many_shops": "Viele Geschäfte und Restaurants im Umkreis von 200 m",
        "many": "Viele {what} im Umkreis von {r} m",
        "previous": "Vorherige Nutzung: {use}",
        "large_building": "Großes Gebäude",
        "mix": {"fashion": "Modegeschäfte", "daily food": "Lebensmittelgeschäfte", "beauty": "Kosmetik- und Friseursalons",
                "nightlife": "Bars und Kneipen", "gastro": "Cafés und Restaurants", "services": "Dienstleister",
                "culture": "Buch- und Kulturgeschäfte", "cars": "Kfz-Betriebe", "vacant": "leer stehende Läden"},
        "near": {"uni": "Universitätsgebäude", "school": "Schulen", "office": "Büros", "station": "Bahnstationen"},
        "kind": {"residential": "Wohngebäude", "commercial": "Gewerbegebäude",
                 "industrial": "Industriegebäude", "public": "Öffentliches Gebäude"},
        "previous_use": {"none": "Nicht bekannt", "vacant shop": "Leer stehender Laden",
                         "other shop": "Anderes Geschäft", "other gastro": "Andere Gastronomie"},
    },
}

_MONTHS_DE = {"Jan": "Jan.", "Feb": "Feb.", "Mar": "März", "Apr": "Apr.", "May": "Mai", "Jun": "Juni", "Jul": "Juli",
              "Aug": "Aug.", "Sep": "Sept.", "Oct": "Okt.", "Nov": "Nov.", "Dec": "Dez."}


def label(business: str, lang: str = "en") -> str:
    return TYPE_LABELS[lang][business][0]


def counted_type(business: str, n: int, lang: str = "en") -> str:
    """The type name after a number: "9 Cafés", in German also "1 Café"."""
    one, many = TYPE_LABELS[lang][business]
    return one if lang == "de" and n == 1 else many


def tip(business: str, lang: str = "en") -> str:
    return TIPS[lang].get(business, TIPS[lang][""])


def number(n: float, lang: str = "en") -> str:
    """7710 -> "7,710" or "7.710"."""
    s = f"{n:,.0f}"
    return s.replace(",", ".") if lang == "de" else s


def date(d: str, lang: str = "en") -> str:
    """"17 Dec 2026" -> "Dec 17, 2026" or "17. Dez. 2026"."""
    day, month, year = d.split()
    return f"{day}. {_MONTHS_DE[month]} {year}" if lang == "de" else f"{month} {day}, {year}"
