// Our own drawing of the map, on the free vector tiles of OpenFreeMap (OpenStreetMap data, no API key):
// quiet ground, white streets and white 3D houses, so the score tower and the markers stand out.
import { LANG } from "../lang.js";

export const MAP_FONT = ["Noto Sans Regular"];
export const EMPTY = { type: "FeatureCollection", features: [] };

const tiles = { source: "tiles" };
const width = (at11, at18) => ["interpolate", ["exponential", 1.6], ["zoom"], 11, at11, 18, at18];
const classes = (...names) => ["match", ["get", "class"], names, true, false];
const above = ["!=", ["get", "brunnel"], "tunnel"];
const round = { "line-cap": "round", "line-join": "round" };
const label = { "text-color": "#41566b", "text-halo-color": "#ffffff", "text-halo-width": 1.5 };
const placeName = ["coalesce", ["get", LANG === "de" ? "name:de" : "name_en"], ["get", "name"]];
const geojson = () => ({ type: "geojson", data: EMPTY });

export function mapStyle() {
  return {
    version: 8,
    glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",
    light: { anchor: "map", color: "#ffffff", intensity: 0.22, position: [1.2, 215, 35] },
    sources: {
      tiles: { type: "vector", url: "https://tiles.openfreemap.org/planet" },
      squares: geojson(), rings: geojson(), own: geojson(), points: geojson(),
    },
    layers: [
      { id: "ground", type: "background", paint: { "background-color": "#e4ece6" } },
      { id: "green", type: "fill", ...tiles, "source-layer": "landcover", filter: classes("grass", "wood"), paint: { "fill-color": "#b9dda0" } },
      { id: "water", type: "fill", ...tiles, "source-layer": "water", paint: { "fill-color": "#83cbea" } },
      { id: "stream", type: "line", ...tiles, "source-layer": "waterway", filter: above, paint: { "line-color": "#83cbea", "line-width": width(0.5, 5) } },
      { id: "rail", type: "line", ...tiles, "source-layer": "transportation", filter: ["all", classes("rail"), above], paint: { "line-color": "#c3cec8", "line-width": width(0.5, 4) } },
      { id: "paths", type: "line", ...tiles, "source-layer": "transportation", minzoom: 15, filter: ["all", classes("path"), above], paint: { "line-color": "#f3f7f3", "line-width": width(0.2, 5) } },
      { id: "small-streets", type: "line", ...tiles, "source-layer": "transportation", filter: ["all", classes("minor", "service", "tertiary"), above], layout: round, paint: { "line-color": "#ffffff", "line-width": width(0.3, 26) } },
      { id: "big-streets", type: "line", ...tiles, "source-layer": "transportation", filter: ["all", classes("motorway", "trunk", "primary", "secondary"), above], layout: round, paint: { "line-color": "#ffffff", "line-width": width(1.4, 44) } },
      // better spots nearby
      { id: "squares", type: "fill", source: "squares", paint: { "fill-color": "#ffcf33", "fill-opacity": ["match", ["get", "level"], 3, 0.75, 2, 0.5, 0.3], "fill-outline-color": "#0d2236" } },
      { id: "ring-area", type: "fill", source: "rings", paint: { "fill-color": ["get", "colour"], "fill-opacity": ["get", "area"] } },
      { id: "rings", type: "line", source: "rings", paint: { "line-color": ["get", "colour"], "line-width": 2.5 } },
      { id: "street-names", type: "symbol", ...tiles, "source-layer": "transportation_name", minzoom: 14.5, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": MAP_FONT, "text-size": 12 }, paint: label },
      { id: "place-names", type: "symbol", ...tiles, "source-layer": "place", maxzoom: 14.5, filter: classes("city", "town", "suburb", "quarter"), layout: { "text-field": placeName, "text-font": MAP_FONT, "text-size": 13 }, paint: label },
      { id: "houses", type: "fill-extrusion", ...tiles, "source-layer": "building", minzoom: 13.5, filter: ["!=", ["get", "hide_3d"], true],
        paint: {
          "fill-extrusion-color": "#ffffff",
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13.5, 0, 15, ["coalesce", ["get", "render_height"], 8]],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        } },
      // the house at the address
      { id: "own", type: "fill-extrusion", source: "own", paint: { "fill-extrusion-color": ["get", "colour"], "fill-extrusion-height": ["get", "height"] } },
    ],
  };
}
