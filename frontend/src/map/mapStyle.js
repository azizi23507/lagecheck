// OpenFreeMap "positron" (free, no API key), recoloured to the Lagecheck map paper:
// light paper, white streets with grey edges, grey-blue water, muted labels.

const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

const PAPER = "#f1f2ef";
const COLOURS = {
  background: { "background-color": PAPER },
  park: { "fill-color": "#e5e9e1" },
  water: { "fill-color": "#cfd6d9" },
  waterway: { "line-color": "#cfd6d9" },
  landuse_residential: { "fill-color": "#eceee9" },
  landcover_wood: { "fill-color": "#e1e6de" },
  building: { "fill-color": "#e3e5e0", "fill-outline-color": "#d8dbe0" },
  road_area_pier: { "fill-color": PAPER },
  road_pier: { "line-color": PAPER },
  highway_path: { "line-color": "#e6e8e4" },
  highway_minor: { "line-color": "#ffffff" },
  highway_major_casing: { "line-color": "#d8dbe0" },
  highway_major_inner: { "line-color": "#ffffff" },
  highway_motorway_casing: { "line-color": "#d8dbe0" },
  railway_transit: { "line-color": "#cfd3d8" },
  railway_service: { "line-color": "#cfd3d8" },
  railway: { "line-color": "#c6cbd1" },
};

const LABEL = { "text-color": "#5f6875", "text-halo-color": PAPER };

let cached = null;

export async function loadStyle() {
  if (cached) return structuredClone(cached);
  const style = await (await fetch(STYLE_URL)).json();
  for (const layer of style.layers) {
    const paint = COLOURS[layer.id];
    if (paint) layer.paint = { ...layer.paint, ...paint };
    if (layer.type === "symbol" && layer.paint && "text-color" in layer.paint) {
      layer.paint = { ...layer.paint, ...LABEL };
    }
  }
  cached = style;
  return structuredClone(style);
}

export const MAP_FONT = ["Noto Sans Regular"];
