// Map markers. Every place is a dot in the color of its group. Where there is room, a place gets a
// larger circle with its icon instead: the more someone zooms in, the more icons (from ALL_ZOOM all).
// Names come from NAME_ZOOM.
import S from "../strings.js";
import { addBadge, iconOf } from "./icons.js";

// Marker colors: the color of their factor (factors.js). The icon inside is white, or dark on the light
// circles, so it always has at least 3:1 contrast. U-Bahn, S-Bahn and bus have their own colors.
export const COLORS = {
  food: "#f29100",        // food and drink: orange
  shops: "#ffbf66",       // other shops and services: light orange
  competitors: "#d0402c", // competitors of the chosen type: red, larger
  ubahn: "#1f5fad",       // U-Bahn: blue, white U
  sbahn: "#2f8038",       // S-Bahn: green, white S
  busStops: "#3a4a63",    // bus stops: slate
  magnets: "#8b3fa0",     // schools, universities, supermarkets, offices: purple
};
const INK = "#0d2236";
const DOT_EDGE = { food: "#8f5400", shops: "#8f5400" };     // the light dots need a dark edge on white houses
export const ICON_COLORS = { food: INK, shops: INK };       // all others: white

// Legend lines and map layers, in legend order. "on": shown at the start (all are; the legend switches them).
// icon: the legend icon (competitors use the icon of the chosen type); radius: counted up to so many meters.
export const GROUPS = [
  { id: "food", on: true, icon: "restaurant", radius: 200 },
  { id: "shops", on: true, icon: "shop", radius: 200 },
  { id: "competitors", on: true, icon: null, radius: 300 },
  { id: "ubahn", on: true, icon: "letter-U", radius: 600 },
  { id: "sbahn", on: true, icon: "letter-S", radius: 600 },
  { id: "busStops", on: true, icon: "bus", radius: 300 },
  { id: "magnets", on: true, icon: "school", radius: 500 },
];

// Drawing order, bottom to top: competitors always on top.
export const DRAW_ORDER = ["magnets", "busStops", "shops", "food", "sbahn", "ubahn", "competitors"];

const ICON_ZOOM = 14;          // from here: icons where there is room (below: only dots)
const NAME_ZOOM = 17;          // from here: the place names
const ALL_ZOOM = 18;           // from here: every place has its icon

// Free space around an icon in pixels: a lot at first, less the closer someone zooms in. Schools and
// offices are spread over a large area, so they need more while other places are shown, or they would get most icons.
const room = (alone) => ["step", ["zoom"], ["match", ["get", "layer"], "magnets", alone ? 12 : 45, 12], 16.6, 5, NAME_ZOOM, 2];

// Who gets the free space first: stations, then competitors, then the places next to the address.
const RANK = { ubahn: 0, sbahn: 0, competitors: 1 };
const rank = (group, distance) => (RANK[group] ?? 2) * 10000 + distance;

export function groupOf(place) {
  if (place.kind === "competitor") return "competitors";
  if (place.kind === "magnet") return "magnets";
  if (place.kind === "transit") return place.type === "ubahn" || place.type === "sbahn" ? place.type : "busStops";
  return place.group === "food" ? "food" : "shops";
}

export function typeLabel(type) {
  return S.placeTypes[type] || S.otherPlaceTypes[type] || S.unknownPlaceType(type);
}

function pointFeatures(places) {
  return {
    type: "FeatureCollection",
    features: (places || []).map((p) => {
      const group = groupOf(p);
      return {
        type: "Feature",
        properties: {
          layer: group, icon: iconOf(p.type), badge: `${group}-${iconOf(p.type)}`, rank: rank(group, p.distance_m),
          name: p.name || "", label: typeLabel(p.type), distance: p.distance_m, walk: p.walk_min,
        },
        geometry: { type: "Point", coordinates: [p.lon, p.lat] },
      };
    }),
  };
}

// Puts the places on the map, after the circles with their icons that are not there yet.
export function setPlaces(map, places) {
  const data = pointFeatures(places);
  for (const { properties: { badge, icon, layer } } of data.features) {
    addBadge(map, badge, icon, { color: COLORS[layer], iconColor: ICON_COLORS[layer] || "#ffffff", large: layer === "competitors" });
  }
  map.getSource("points").setData(data);
}

// Per group a layer of dots and a layer of names, then one layer with the icons of all groups, so that
// they share the free space. Icons are placed first, so names never cover an icon. The names are their
// own layers with a plain text field: a zoom-dependent text field makes MapLibre lay out labels again
// while zooming, which halved the frame rate on a slow phone.
export function addMarkerLayers(map, font) {
  const filter = (id) => ["==", ["get", "layer"], id];
  for (const id of DRAW_ORDER) {
    const extra = id === "competitors" || id === "ubahn" || id === "sbahn" ? 1.5 : 0;
    map.addLayer({
      id, type: "circle", source: "points", filter: filter(id),
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 14, 2.5 + extra, 16, 4 + extra, 18, 6 + extra],
        "circle-color": COLORS[id],
        "circle-pitch-scale": "viewport",
        "circle-stroke-color": DOT_EDGE[id] || "#ffffff",
        "circle-stroke-width": 1,
      },
    });
  }
  for (const id of DRAW_ORDER) {
    map.addLayer({
      id: `${id}-names`, type: "symbol", source: "points", filter: filter(id), minzoom: NAME_ZOOM,
      layout: {
        "text-field": ["get", "name"],
        "text-font": font,
        "text-size": 12,
        "text-anchor": "top",
        "text-offset": [0, id === "competitors" ? 1.6 : 1.35],      // below the circle, or it would hide the name
        "text-max-width": 9,
      },
      paint: { "text-color": INK, "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
    });
  }
  map.addLayer({
    id: "icons", type: "symbol", source: "points", minzoom: ICON_ZOOM,
    layout: {
      "icon-image": ["get", "badge"],
      "icon-padding": room(false),
      "icon-allow-overlap": ["step", ["zoom"], false, ALL_ZOOM, true],
      "symbol-sort-key": ["get", "rank"],
    },
  });
}

// on: { food: true, ... } the groups to show
export function showGroups(map, on) {
  for (const id of DRAW_ORDER) {
    for (const layer of [id, `${id}-names`]) map.setLayoutProperty(layer, "visibility", on[id] ? "visible" : "none");
  }
  const shown = DRAW_ORDER.filter((id) => on[id]);
  map.setFilter("icons", ["in", ["get", "layer"], ["literal", shown]]);
  map.setLayoutProperty("icons", "icon-padding", room(shown.length === 1));
}

// The marker under a click or tap: an icon, else a dot within 12 px, competitors first, else the nearest.
export function markerAt(map, point, visible) {
  const icon = map.queryRenderedFeatures(point, { layers: ["icons"] })[0];
  if (icon) return icon;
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
