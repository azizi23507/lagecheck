// Our own drawing of the map, on the free vector tiles of OpenFreeMap (OpenStreetMap data, no API key):
// quiet ground, white streets and white 3D houses, so the score tower and the markers stand out.
import { LANG } from "../lang.js";

export const MAP_FONT = ["Noto Sans Regular"];
export const EMPTY = { type: "FeatureCollection", features: [] };

const tiles = { source: "tiles" };
const width = (at11, at18) => ["interpolate", ["exponential", 1.6], ["zoom"], 11, at11, 18, at18];
const classes = (...names) => ["match", ["get", "class"], names, true, false];
const above = ["!=", ["get", "brunnel"], "tunnel"];
const BIG = ["motorway", "trunk", "primary", "secondary"];
const SMALL = ["minor", "service", "tertiary"];
const round = { "line-cap": "round", "line-join": "round" };
const label = { "text-color": "#41566b", "text-halo-color": "#ffffff", "text-halo-width": 1.5 };
const placeName = ["coalesce", ["get", LANG === "de" ? "name:de" : "name_en"], ["get", "name"]];
// maxzoom: our few points and shapes in a few large tiles (exact to 0.4 m) instead of one per map tile
const geojson = () => ({ type: "geojson", data: EMPTY, maxzoom: 13, tolerance: 0 });

export function mapStyle() {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    light: { anchor: "map", color: "#ffffff", intensity: 0.22, position: [1.2, 215, 35] },
    sources: {
      tiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
      squares: geojson(), picked: geojson(), rings: geojson(), own: geojson(), points: geojson(),
    },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": "#e4ece6" } },
      { id: "green", type: "fill", ...tiles, "source-layer": "landcover", filter: classes("grass", "wood"), paint: { "fill-color": "#b9dda0" } },
      { id: "water", type: "fill", ...tiles, "source-layer": "water", paint: { "fill-color": "#83cbea" } },
      { id: "stream", type: "line", ...tiles, "source-layer": "waterway", filter: above, paint: { "line-color": "#83cbea", "line-width": width(0.5, 5) } },
      { id: "rail", type: "line", ...tiles, "source-layer": "transportation", filter: ["all", classes("rail"), above], paint: { "line-color": "#c3cec8", "line-width": width(0.5, 4) } },
      // paths, small and big streets in one layer: every layer is drawn again for every map tile
      { id: "streets", type: "line", ...tiles, "source-layer": "transportation", filter: ["all", classes(...BIG, ...SMALL, "path"), above], layout: round,
        paint: { "line-color": "#ffffff", "line-width": width(["match", ["get", "class"], BIG, 1.4, SMALL, 0.3, 0.05], ["match", ["get", "class"], BIG, 44, SMALL, 26, 5]) } },
      // better spots nearby
      { id: "squares", type: "fill", source: "squares", paint: { "fill-color": "#ffcf33", "fill-opacity": ["match", ["get", "level"], 3, 0.75, 2, 0.5, 0.3], "fill-outline-color": "#0d2236" } },
      { id: "ring-area", type: "fill", source: "rings", paint: { "fill-color": ["get", "color"], "fill-opacity": ["get", "area"] } },
      { id: "rings", type: "line", source: "rings", paint: { "line-color": ["get", "color"], "line-width": 2.5 } },
      // not further out: bending the letters along the streets is the slowest part of a moving map
      { id: "street-names", type: "symbol", ...tiles, "source-layer": "transportation_name", minzoom: 15.5, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": MAP_FONT, "text-size": 12 }, paint: label },
      { id: "place-names", type: "symbol", ...tiles, "source-layer": "place", maxzoom: 14.5, filter: classes("city", "town", "suburb", "quarter"), layout: { "text-field": placeName, "text-font": MAP_FONT, "text-size": 13 }, paint: label },
      { id: "houses", type: "fill-extrusion", ...tiles, "source-layer": "building", minzoom: 13.5, filter: ["!=", ["get", "hide_3d"], true],
        paint: {
          "fill-extrusion-color": "#ffffff",
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, ["coalesce", ["get", "render_height"], 8]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        } },
      // the better spot someone chose: over the houses, so that they don't cover it
      { id: "picked", type: "fill", source: "picked", paint: { "fill-color": "#58b7e3", "fill-opacity": 0.5 } },
      { id: "picked-edge", type: "line", source: "picked", layout: round, paint: { "line-color": "#0d2236", "line-width": 5 } },
      // the house at the address
      { id: "own", type: "fill-extrusion", source: "own", paint: { "fill-extrusion-color": ["get", "color"], "fill-extrusion-height": ["get", "height"] } },
    ],
  };
}
