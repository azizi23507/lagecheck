// The cities of the app (as in backend/app/cities.py) and everything that differs between them.
// The texts get a city as `c`; the screens read the chosen one with useCity().
import { createContext, useContext } from "react";
import { LANG, LOCALE } from "./lang.js";

export const DEFAULT_CITY = "munich";

const DATA = {
  munich: {
    name: { en: "Munich", de: "München" },
    adjective: "Münchner",                    // only for German texts
    words: /\b(münchen|muenchen|munich)\b/i,  // the city in an address
    squares: 6108, openings: 4449, mapDate: "2026-12-17",
    // how often the type that really opened was in the top 3, in percent: our model, always naming the
    // three most common types, pure chance (analysis/final_landlord_test_v2.py)
    test: { us: 50, guess: 39, chance: 18 },
    // saved in the backend (demo_data/addresses.json): three strong ones, a middle score, a quiet area
    examples: ["Leopoldstraße 50, München", "Herzogstraße 61, München", "Siegfriedstraße 11, München",
      "Maria-Nindl-Platz 2, München", "Geißblattstraße 4, München"],
    fits: ["restaurant", "hair_salon", "cafe"],    // the top 3 for an empty store at the first example
    // the 3D picture: the middle of the city, the radius around it in meters, places people know (the first three also on phones);
    // the last number makes the pole of a name longer, in pixels, so that it is free from most sides
    view: { lat: 48.1528, lon: 11.5406, radius: 14900 },
    landmarks: [["Marienplatz", 48.1374, 11.5755], ["Pasing", 48.1497, 11.4614], ["Olympiapark", 48.1755, 11.5518, 30],
      ["Schwabing", 48.1647, 11.5867, 30], ["Giesing", 48.1109, 11.5961], ["Sendling", 48.1181, 11.5447], ["Riem", 48.1325, 11.694]],
  },
  berlin: {
    name: { en: "Berlin", de: "Berlin" },
    adjective: "Berliner",
    words: /\bberlin\b/i,
    squares: 9701, openings: 10808, mapDate: "2026-12-23",
    test: { us: 48, guess: 40, chance: 14 },      // analysis/final_landlord_test_v2_city.py berlin
    examples: ["Oranienstraße 188, Berlin", "Akazienstraße 27, Berlin", "Kastanienallee 84, Berlin",
      "Blumberger Damm 12, Berlin", "Waldowallee 102, Berlin"],
    fits: ["cafe", "restaurant", "clothes"],
    view: { lat: 52.5062, lon: 13.4002, radius: 16600 },
    landmarks: [["Alexanderplatz", 52.5219, 13.4132, 16], ["Zoo", 52.507, 13.332, 16], ["Neukölln", 52.4811, 13.4354],
      ["Pankow", 52.5693, 13.401, 16], ["Schöneberg", 52.4826, 13.3535, 16], ["Köpenick", 52.4455, 13.574], ["Tegel", 52.5826, 13.2887, -18]],
  },
};

const day = (iso) => new Date(`${iso}T12:00`).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" });

export const CITIES = Object.fromEntries(Object.entries(DATA).map(([id, c]) =>
  [id, { ...c, id, name: c.name[LANG], mapDate: day(c.mapDate) }]));

// "Leopoldstraße 50, München" -> "Leopoldstraße 50"
export const short = (address) => address.split(",")[0];

// the city an address names, or undefined ("Berliner Straße 4" names none)
export const cityIn = (address) => Object.keys(CITIES).find((id) => CITIES[id].words.test(address));

// The last choice, for the next visit. The browser can block storage; then every visit starts in Munich.
const KEY = "lagecheck-city";
export function lastCity() {
  try {
    return CITIES[localStorage.getItem(KEY)] ? localStorage.getItem(KEY) : DEFAULT_CITY;
  } catch {
    return DEFAULT_CITY;
  }
}
export function saveCity(id) {
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // not remembered: the links still carry the city
  }
}

export const CityContext = createContext(DEFAULT_CITY);
export const useCity = () => CITIES[useContext(CityContext)];
