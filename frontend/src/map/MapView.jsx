import { useEffect, useRef, useState } from "react";
import { loadStyle, MAP_FONT } from "./mapStyle.js";
import { bounds, circle, square } from "./geo.js";
import Legend from "./Legend.jsx";
import { addIcons } from "./icons.js";
import { GROUPS, addMarkerLayers, markerAt, pointFeatures, popupContent, setGroupVisible } from "./markers.js";
import S, { PLURALS } from "../strings.js";

const MUNICH = [11.575, 48.137];
const EMPTY = { type: "FeatureCollection", features: [] };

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

// Room around the fitted area. On large screens the search form floats over the top of the map and
// the legend over the bottom left, so the address goes into the free part next to them.
function padding(container) {
  const room = { top: 40, bottom: 40, left: 40, right: 56 };
  const area = container.closest(".map-area");
  const floats = (el) => el && getComputedStyle(el).position === "absolute";
  const form = area?.querySelector(".search");
  const legend = area?.querySelector(".legend");
  if (floats(form)) room.top = form.offsetTop + form.offsetHeight + 24;
  if (floats(legend)) {
    const left = legend.offsetLeft + legend.offsetWidth + 24;
    if (!legend.open) room.bottom = container.clientHeight - legend.offsetTop + 16;
    else if (container.clientWidth - left - room.right >= 240) room.left = left;
  }
  return room;
}

// Runs start() when the browser has nothing more important to do, after 2 seconds at the latest.
// Safari has no requestIdleCallback: a short wait does the job there. Returns a function that cancels.
function whenIdle(start) {
  if (window.requestIdleCallback) {
    const id = requestIdleCallback(start, { timeout: 2000 });
    return () => cancelIdleCallback(id);
  }
  const id = setTimeout(start, 200);
  return () => clearTimeout(id);
}

// Phones: the same width as in base.css, where the map goes between the form and the result.
function useNarrow() {
  const [query] = useState(() => window.matchMedia("(max-width: 760px)"));
  const [narrow, setNarrow] = useState(query.matches);
  useEffect(() => {
    const update = () => setNarrow(query.matches);
    update();   // the size may have changed since the first render
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [query]);
  return narrow;
}

// Keyboard users jump from the form to the result, past the map controls and the legend.
function skipMap(e) {
  e.preventDefault();
  document.getElementById("result").focus();
}

function pinElement(label, title, dim) {
  // letters need 4.5:1: white on a slightly darker teal, or dark on white for the pins not shown in detail
  const fill = dim ? "#fff" : label ? "#178080" : "#1A8C8C";
  const el = document.createElement("div");
  el.className = "pin";
  el.setAttribute("role", "img");
  el.setAttribute("aria-label", title);
  el.innerHTML =
    '<svg viewBox="22 8 76 102" width="28" height="38" aria-hidden="true">' +
    '<path d="M60 8C38.5 8 22 24.3 22 45.2c0 27.6 31.8 59.6 35.4 63.1a3.7 3.7 0 0 0 5.2 0C66.2 104.8 98 72.8 98 45.2 98 24.3 81.5 8 60 8z" fill="' + fill + '" stroke="#0F4C5C" stroke-width="' + (dim ? 5 : 3) + '"/>' +
    (label
      ? `<text x="60" y="58" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="600" font-size="40" fill="${dim ? "#0F4C5C" : "#fff"}">${label}</text>`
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

  addMarkerLayers(map, MAP_FONT);
}

// pins:     [{ lat, lon, label?, title, dim? }] (dim: a pin whose places are not shown)
// places:   the places list of a /score or /match result (points on the map)
// type:     the chosen business type (competitor icon and legend line)
// competitors: false where there is no single business type (Match), so the legend leaves them out
// rings:    { lat, lon } to draw the 200 m and 500 m rings around
// squares:  [{ lat, lon, level }] better-spot squares (level 1 to 3)
// focus:    { lat, lon } to move the map to
// still:    report mode: no interaction, keeps the image for printing (onImage)
export default function MapView({ pins = [], places, type, competitors = true, rings, squares, focus, legend = true, still = false, onImage, label }) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const libRef = useRef(null);         // MapLibre, once its code has arrived
  const markers = useRef([]);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(() => Object.fromEntries(GROUPS.map((g) => [g.id, g.on])));
  const visibleRef = useRef(visible);
  visibleRef.current = visible;

  // Starting the map blocks a slow phone for about 2 seconds. So on phones it starts only once there
  // is a result, and after the result has been drawn. Wide screens show Munich until then.
  const [started, setStarted] = useState(false);
  const narrow = useNarrow();
  const later = narrow && pins.length === 0;
  useEffect(() => {
    if (started || later) return;
    return whenIdle(() => setStarted(true));
  }, [started, later]);

  // create the map once
  useEffect(() => {
    if (!started) return;
    let map;
    let cancelled = false;
    Promise.all([import("./maplibre.js"), loadStyle()]).then(([{ default: maplibregl }, style]) => {
      if (cancelled) return;
      libRef.current = maplibregl;
      map = new maplibregl.Map({
        container: box.current, style, center: MUNICH, zoom: 12,
        attributionControl: false, interactive: !still, canvasContextAttributes: { preserveDrawingBuffer: still },
        fadeDuration: 0, locale: S.mapControls,
      });
      map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-right");
      if (!still) map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
      box.current.map = map;   // lets scripts/screenshots.mjs set the zoom and open a popup
      map.on("load", async () => {
        await addIcons(map);
        if (cancelled) return;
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
        // click or tap a marker: name, type and walking distance
        const popup = new maplibregl.Popup({ closeButton: false, offset: 12, maxWidth: "240px", className: "map-popup" });
        map.on("click", (e) => {
          if (!mapRef.current) return;
          const f = markerAt(map, e.point, visibleRef.current);
          if (f) popup.setLngLat(f.geometry.coordinates).setDOMContent(popupContent(f.properties)).addTo(map);
          else popup.remove();
        });
        map.on("mousemove", (e) => {
          if (!mapRef.current) return;
          map.getCanvas().style.cursor = markerAt(map, e.point, visibleRef.current) ? "pointer" : "";
        });
      }
    }).catch((error) => {
      console.error("The map could not be loaded:", error);
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      if (map) map.remove();
      mapRef.current = null;
    };
  }, [still, started]);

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
      new libRef.current.Marker({ element: pinElement(p.label, p.title, p.dim), anchor: "bottom" }).setLngLat([p.lon, p.lat]).addTo(map));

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
    for (const [id, on] of Object.entries(visible)) setGroupVisible(map, id, on);
  }, [ready, visible]);

  return (
    <div className="map-wrap">
      {!still && <a className="skip-map" href="#result" onClick={skipMap}>{S.skipMap}</a>}
      {/* empty until MapLibre fills it; base.css shows data-note in the empty box */}
      <div ref={box} className="map" role="region" aria-label={label}
        data-start={!started && later ? "later" : undefined}
        data-note={failed ? S.states.mapFailed : !started && later ? S.states.mapLater : S.states.mapLoading} />
      {legend && (
        <Legend
          places={places}
          competitorType={type}
          competitorPlural={PLURALS[type]}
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
