// Map markers: a coloured circle per place, with its white icon from zoom 15 and its name from zoom 17.
import S from "../strings.js";
import { iconOf, mapIcon } from "./icons.js";

// Marker colours (the same as in tokens.css; MapLibre needs them here as hex). Darker than the factor bar colours where needed, so the white
// icon has at least 3:1 contrast; checked for protan, deutan and tritan colour blindness.
export const COLOURS = {
  food: "#b8770f",        // food and drink: ochre
  shops: "#6b4708",       // other shops and services: darker ochre
  competitors: "#c0392b", // competitors of the chosen type: brick red, larger, white ring
  ubahn: "#1f5fad",       // U-Bahn: blue, white U
  sbahn: "#3a8a3e",       // S-Bahn: green, white S
  busStops: "#3a4a63",    // bus stops: slate (transit)
  magnets: "#7a6a8a",     // schools, universities, supermarkets, offices: grey-violet
};

// Legend lines and map layers, in legend order. "on": shown at the start (magnets are off until switched on).
// icon: the legend icon (competitors use the icon of the chosen type).
export const GROUPS = [
  { id: "food", on: true, icon: "restaurant" },
  { id: "shops", on: true, icon: "shop" },
  { id: "competitors", on: true, icon: null },
  { id: "ubahn", on: true, icon: "letter-U" },
  { id: "sbahn", on: true, icon: "letter-S" },
  { id: "busStops", on: true, icon: "bus" },
  { id: "magnets", on: false, icon: "school" },
];

// Drawing order, bottom to top: competitors always on top.
export const DRAW_ORDER = ["magnets", "busStops", "shops", "food", "sbahn", "ubahn", "competitors"];

export const ICON_ZOOM = 15;   // from here: icons in circles (below: small dots)
export const NAME_ZOOM = 17;   // from here: the place name under the icon

// circle radius below ICON_ZOOM and from ICON_ZOOM
const RADIUS = {
  food: [3, 9], shops: [3, 9], busStops: [3.5, 9], magnets: [3.5, 9], ubahn: [5, 9], sbahn: [5, 9], competitors: [6, 11],
};

export function groupOf(place) {
  if (place.kind === "competitor") return "competitors";
  if (place.kind === "magnet") return "magnets";
  if (place.kind === "transit") return place.type === "ubahn" || place.type === "sbahn" ? place.type : "busStops";
  return place.group === "food" ? "food" : "shops";
}

export function typeLabel(type) {
  if (S.placeTypes[type]) return S.placeTypes[type];
  const words = (type || "shop").replace(/_/g, " ");
  return words[0].toUpperCase() + words.slice(1);
}

export function pointFeatures(places) {
  return {
    type: "FeatureCollection",
    features: (places || []).map((p) => ({
      type: "Feature",
      properties: {
        layer: groupOf(p), icon: mapIcon(iconOf(p.type)), name: p.name || "", label: typeLabel(p.type),
        distance: p.distance_m, walk: p.walk_min,
      },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

// Per group: a circle layer, a name layer (from NAME_ZOOM) and an icon layer (from ICON_ZOOM).
// Layer order, bottom to top: all circles, all names, all icons; competitors last in each.
// Icons are placed first, so names never cover an icon. The names are their own layers with
// a plain text field: a zoom-dependent text field makes MapLibre lay out labels again while
// zooming, which halved the frame rate on a slow phone.
const SUFFIXES = ["", "-names", "-icons"];

export function addMarkerLayers(map, font) {
  const filter = (id) => ["==", ["get", "layer"], id];
  const visibility = (id) => (GROUPS.find((g) => g.id === id).on ? "visible" : "none");
  for (const id of DRAW_ORDER) {
    const [small, big] = RADIUS[id];
    const competitor = id === "competitors";
    map.addLayer({
      id, type: "circle", source: "points", filter: filter(id), layout: { visibility: visibility(id) },
      paint: {
        "circle-radius": ["step", ["zoom"], small, ICON_ZOOM, big],
        "circle-color": COLOURS[id],
        "circle-stroke-color": "#ffffff",
        "circle-stroke-width": ["step", ["zoom"], competitor ? 1.5 : 1, ICON_ZOOM, competitor ? 2.5 : 1.5],
      },
    });
  }
  for (const id of DRAW_ORDER) {
    map.addLayer({
      id: `${id}-names`, type: "symbol", source: "points", filter: filter(id), minzoom: NAME_ZOOM,
      layout: {
        visibility: visibility(id),
        "text-field": ["get", "name"],
        "text-font": font,
        "text-size": 12,
        "text-anchor": "top",
        "text-offset": [0, 1.0],
        "text-max-width": 9,
      },
      paint: { "text-color": "#1d2430", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
    });
  }
  for (const id of DRAW_ORDER) {
    map.addLayer({
      id: `${id}-icons`, type: "symbol", source: "points", filter: filter(id), minzoom: ICON_ZOOM,
      layout: {
        visibility: visibility(id),
        "icon-image": ["get", "icon"],
        "icon-size": id === "competitors" ? 1.1 : 0.9,
        "icon-allow-overlap": true,          // every circle keeps its icon
        "icon-ignore-placement": false,      // icons keep names from covering them
      },
      paint: { "icon-color": "#ffffff" },
    });
  }
}

export function setGroupVisible(map, id, on) {
  for (const s of SUFFIXES) map.setLayoutProperty(id + s, "visibility", on ? "visible" : "none");
}

// The marker under a click or tap: within 12 px, competitors first, else the nearest.
export function markerAt(map, point, visible) {
  const ids = DRAW_ORDER.filter((id) => visible[id]);
  const box = [[point.x - 12, point.y - 12], [point.x + 12, point.y + 12]];
  const found = map.queryRenderedFeatures(box, { layers: ids });
  if (!found.length) return null;
  const dist = (f) => {
    const p = map.project(f.geometry.coordinates);
    return Math.hypot(p.x - point.x, p.y - point.y);
  };
  const competitors = found.filter((f) => f.layer.id === "competitors");
  return (competitors.length ? competitors : found).sort((a, b) => dist(a) - dist(b))[0];
}

// Popup content: name (or the type if there is no name), type, walking distance.
export function popupContent(props) {
  const box = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = props.name || props.label;
  box.append(title);
  if (props.name) {
    const type = document.createElement("div");
    type.textContent = props.label;
    box.append(type);
  }
  const walk = document.createElement("div");
  walk.className = "popup-walk";
  walk.textContent = S.placePopup.walk(props.distance, props.walk);
  box.append(walk);
  return box;
}
