import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { loadStyle, MAP_FONT } from "./mapStyle.js";
import { bounds, circle, square } from "./geo.js";
import Legend, { LAYERS } from "./Legend.jsx";

// MapLibre finds its worker next to its own file, which a bundler moves, so say where it is.
maplibregl.setWorkerUrl(workerUrl);

const MUNICH = [11.575, 48.137];
const EMPTY = { type: "FeatureCollection", features: [] };

// Which map layer each place from the API belongs to.
function layerOf(place) {
  if (place.kind === "shop") return "shops";
  if (place.kind === "competitor") return "competitors";
  if (place.kind === "magnet") return "magnets";
  return place.category === "station" ? "stations" : "busStops";
}

function pointFeatures(places) {
  return {
    type: "FeatureCollection",
    features: (places || []).map((p) => ({
      type: "Feature",
      properties: { layer: layerOf(p), name: p.name || "", distance: p.distance_m },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

function ringFeatures(centre) {
  if (!centre) return EMPTY;
  return {
    type: "FeatureCollection",
    features: [200, 500].map((r) => ({
      type: "Feature",
      properties: { radius: r, label: `${r} m` },
      geometry: { type: "LineString", coordinates: circle(centre.lat, centre.lon, r) },
    })),
  };
}

function squareFeatures(squares) {
  return {
    type: "FeatureCollection",
    features: (squares || []).map((s) => ({
      type: "Feature",
      properties: { level: s.level },
      geometry: { type: "Polygon", coordinates: [square(s.lat, s.lon, 200)] },
    })),
  };
}

// Room around the fitted area; on large screens the search form floats over the top of the map.
function padding(container) {
  const form = container.closest(".map-area")?.querySelector(".search");
  const floating = form && getComputedStyle(form).position === "absolute";
  return { top: floating ? form.offsetTop + form.offsetHeight + 24 : 40, bottom: 40, left: 40, right: 56 };
}

function pinElement(label, title, dim) {
  const el = document.createElement("div");
  el.className = dim ? "pin dim" : "pin";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", title);
  el.innerHTML =
    '<svg viewBox="22 8 76 102" width="28" height="38" aria-hidden="true">' +
    '<path d="M60 8C38.5 8 22 24.3 22 45.2c0 27.6 31.8 59.6 35.4 63.1a3.7 3.7 0 0 0 5.2 0C66.2 104.8 98 72.8 98 45.2 98 24.3 81.5 8 60 8z" fill="#1A8C8C" stroke="#0F4C5C" stroke-width="3"/>' +
    (label
      ? `<text x="60" y="58" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="600" font-size="40" fill="#fff">${label}</text>`
      : '<circle cx="60" cy="45" r="12" fill="#fff"/>') +
    "</svg>";
  return el;
}

function addLayers(map) {
  map.addSource("squares", { type: "geojson", data: EMPTY });
  map.addSource("rings", { type: "geojson", data: EMPTY });
  map.addSource("points", { type: "geojson", data: EMPTY });

  map.addLayer({
    id: "squares", type: "fill", source: "squares",
    paint: {
      "fill-color": "#1a8c8c",
      "fill-opacity": ["match", ["get", "level"], 3, 0.42, 2, 0.26, 0.13],
      "fill-outline-color": "#0f4c5c",
    },
  });
  map.addLayer({
    id: "rings", type: "line", source: "rings",
    paint: {
      "line-color": "#5f6875",
      "line-width": ["match", ["get", "radius"], 200, 1.5, 1],
      "line-dasharray": ["match", ["get", "radius"], 200, ["literal", [1, 0]], ["literal", [4, 3]]],
    },
  });
  map.addLayer({
    id: "ring-labels", type: "symbol", source: "rings",
    layout: {
      "symbol-placement": "line", "text-field": ["get", "label"], "text-font": MAP_FONT,
      "text-size": 12, "symbol-spacing": 400,
    },
    paint: { "text-color": "#5f6875", "text-halo-color": "#f1f2ef", "text-halo-width": 2 },
  });

  const filter = (layer) => ["==", ["get", "layer"], layer];
  const white = "#ffffff";
  map.addLayer({ id: "magnets", type: "circle", source: "points", filter: filter("magnets"), layout: { visibility: "none" },
    paint: { "circle-radius": 3.5, "circle-color": "#8a9a5b", "circle-stroke-color": white, "circle-stroke-width": 1 } });
  map.addLayer({ id: "busStops", type: "circle", source: "points", filter: filter("busStops"),
    paint: { "circle-radius": 3.5, "circle-color": "#3a4a63", "circle-stroke-color": white, "circle-stroke-width": 1 } });
  map.addLayer({ id: "shops", type: "circle", source: "points", filter: filter("shops"),
    paint: { "circle-radius": 3, "circle-color": "#d9921c", "circle-stroke-color": "#8a5a0b", "circle-stroke-width": 1 } });
  map.addLayer({ id: "competitors", type: "circle", source: "points", filter: filter("competitors"),
    paint: { "circle-radius": 6, "circle-color": "#c0392b", "circle-stroke-color": white, "circle-stroke-width": 1.5 } });
  map.addLayer({ id: "stations", type: "circle", source: "points", filter: filter("stations"),
    paint: { "circle-radius": 6, "circle-color": "#3a4a63", "circle-stroke-color": white, "circle-stroke-width": 2 } });
}

// pins:     [{ lat, lon, label?, title, dim? }] (dim: a pin whose places are not shown)
// places:   the places list of a /score or /match result (points on the map)
// competitors: false where there is no single business type (Match), so the legend leaves them out
// rings:    { lat, lon } to draw the 200 m and 500 m rings around
// squares:  [{ lat, lon, level }] better-spot squares (level 1 to 3)
// focus:    { lat, lon } to move the map to
// still:    report mode: no interaction, keeps the image for printing (onImage)
export default function MapView({ pins = [], places, competitorPlural, competitors = true, rings, squares, focus, legend = true, still = false, onImage, label }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const markers = useRef([]);
  const [ready, setReady] = useState(false);
  const [visible, setVisible] = useState(() => Object.fromEntries(LAYERS.map((l) => [l.id, l.on])));

  // create the map once
  useEffect(() => {
    let map;
    let cancelled = false;
    loadStyle().then((style) => {
      if (cancelled) return;
      map = new maplibregl.Map({
        container: box.current, style, center: MUNICH, zoom: 12,
        attributionControl: false, interactive: !still, canvasContextAttributes: { preserveDrawingBuffer: still },
        fadeDuration: 0,
      });
      map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-right");
      if (!still) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      map.on("load", () => {
        addLayers(map);
        mapRef.current = map;
        setReady(true);
      });
      // data-map-idle="yes" once the map has drawn everything (used by scripts/check-map.mjs)
      const mark = (done) => { if (box.current) box.current.dataset.mapIdle = done ? "yes" : "no"; };
      map.on("dataloading", () => mark(false));
      map.on("movestart", () => mark(false));
      map.on("idle", () => mark(map.areTilesLoaded()));
      if (!still) {
        const popup = new maplibregl.Popup({ closeButton: false, offset: 8, className: "map-popup" });
        for (const id of LAYERS.map((l) => l.id)) {
          map.on("click", id, (e) => {
            const f = e.features[0].properties;
            const text = `${f.name || LAYERS.find((l) => l.id === id).short} (${f.distance} m)`;
            popup.setLngLat(e.lngLat).setText(text).addTo(map);
          });
          map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
        }
      }
    });
    return () => {
      cancelled = true;
      if (map) map.remove();
      mapRef.current = null;
    };
  }, [still]);

  // data -> sources, pins and view
  const key = JSON.stringify([pins, places?.length, rings, squares]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    map.getSource("points").setData(pointFeatures(places));
    map.getSource("rings").setData(ringFeatures(rings));
    map.getSource("squares").setData(squareFeatures(squares));

    markers.current.forEach((m) => m.remove());
    markers.current = pins.map((p) =>
      new maplibregl.Marker({ element: pinElement(p.label, p.title, p.dim), anchor: "bottom" }).setLngLat([p.lon, p.lat]).addTo(map));

    const coords = pins.map((p) => [p.lon, p.lat]);
    if (rings) coords.push(...circle(rings.lat, rings.lon, 520, 8));
    for (const s of squares || []) coords.push([s.lon, s.lat]);
    if (coords.length === 1) map.jumpTo({ center: coords[0], zoom: 15, padding: padding(box.current) });
    else if (coords.length > 1) map.fitBounds(bounds(coords, 60), { padding: padding(box.current), maxZoom: 15.5, duration: 0 });

    if (still && onImage) {
      map.once("idle", () => onImage(map.getCanvas().toDataURL("image/png")));
    }
  }, [ready, key]); // key covers pins, places, rings and squares

  // focus on a point (better spot)
  useEffect(() => {
    if (ready && focus) mapRef.current.jumpTo({ center: [focus.lon, focus.lat], zoom: 16 });
  }, [ready, focus]);

  // legend toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    for (const [id, on] of Object.entries(visible)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
  }, [ready, visible]);

  return (
    <div className="map-wrap">
      <div ref={box} className="map" role="region" aria-label={label} />
      {legend && (
        <Legend
          places={places}
          competitorPlural={competitorPlural}
          competitors={competitors}
          rings={!!rings}
          squares={squares && squares.length > 0}
          visible={visible}
          onToggle={(id) => setVisible((v) => ({ ...v, [id]: !v[id] }))}
        />
      )}
    </div>
  );
}
