import { useEffect, useRef, useState } from "react";
import { EMPTY, MAP_FONT, mapStyle } from "./mapStyle.js";
import { circle, square } from "./geo.js";
import Legend from "./Legend.jsx";
import { loadIcons } from "./icons.js";
import { GROUPS, addMarkerLayers, markerAt, popupContent, setPlaces, showGroups } from "./markers.js";
import { createTower, houseAt } from "./tower.js";
import { calm } from "../gl/boxes.js";
import { FACTORS } from "../factors.js";
import { GROW_MS } from "../grow.js";
import S, { PLURALS } from "../strings.js";
import { number } from "../format.js";
import StreetLink from "../components/StreetLink.jsx";

const INK = "#0d2236";
const PHONE = "(max-width: 860px)";    // as in the styles

function useNarrow() {
  const [query] = useState(() => window.matchMedia(PHONE));
  const [narrow, setNarrow] = useState(query.matches);
  useEffect(() => {
    const update = () => setNarrow(query.matches);
    update();   // the size may have changed since the first render
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [query]);
  return narrow;
}

// Loads the code of the map while the result is still on its way, on screens that show the map at once.
// Otherwise it arrives while the score counts up, and the counting hangs.
export function preloadMap() {
  if (!window.matchMedia(PHONE).matches) import("./maplibre.js").catch(() => {});     // MapView tries again
}

// For every button that shows something on the map: on phones the map is further down the page.
let tappedAt = null;        // where the page was, for the way back
export function scrollToMap() {
  if (window.matchMedia(PHONE).matches) {
    const area = document.querySelector(".map-area");
    if (area.getBoundingClientRect().top > window.innerHeight / 2) tappedAt = window.scrollY;     // not from the map itself
    area.scrollIntoView({ behavior: calm() ? "auto" : "smooth" });
  }
}

function scrollBack() {
  const result = document.getElementById("result");
  const top = tappedAt ?? result.getBoundingClientRect().top + window.scrollY - 110;     // below the top bar
  tappedAt = null;
  window.scrollTo({ top, behavior: calm() ? "auto" : "smooth" });
}

const collection = (features) => ({ type: "FeatureCollection", features });

// The circle around the address: 200 m, or the one of the chosen factor in its color.
function ringFeatures(center, factor) {
  const f = FACTORS.find((x) => x.id === factor);
  const ring = circle(center.lat, center.lon, f ? f.radius : 200);
  return collection([{
    type: "Feature",
    properties: { color: f ? f.color : INK, area: f ? 0.16 : 0.05 },
    geometry: { type: "Polygon", coordinates: [ring] },
  }]);
}

function squareFeatures(squares) {
  return collection((squares || []).map((s) => ({
    type: "Feature",
    properties: { level: s.level },
    geometry: { type: "Polygon", coordinates: [square(s.lat, s.lon, 200)] },
  })));
}

// The score above the chosen better spot. The list next to the map says the same in words.
function signElement(score) {
  const el = document.createElement("span");
  el.className = "spot-sign";
  el.textContent = score;
  el.setAttribute("aria-hidden", "true");
  return el;
}

// How the camera looks at the address: from the side, with room above it for the tower.
function camera(box, center, { factor, above, still, tower }) {
  const f = FACTORS.find((x) => x.id === factor);
  const [w, h] = [box.clientWidth, box.clientHeight];
  // legend.open: the legend covers the left side of a large map
  const legend = box.parentElement.querySelector(".legend");
  const covered = legend?.open && getComputedStyle(legend).position === "absolute" ? legend.offsetLeft + legend.offsetWidth : 0;
  const base = Math.max(13.8, Math.min(16.4, 16.35 + Math.log2(Math.min(w - covered / 2, h * 1.35) / 900)));
  const wider = !f || f.radius <= 300 ? 0 : f.radius >= 600 ? 0.75 : 0.5;
  return {
    center: [center.lon, center.lat],
    zoom: (above ? base - 0.3 : base) - wider - (still ? 0.1 : 0),
    pitch: above ? 0 : 60,
    bearing: above ? 0 : -24,
    // on a phone the tower stands left of the middle, so the names of its stories fit beside it
    padding: { left: w - covered > 420 ? covered : 0, right: tower && !above && !still && w < 520 ? w * 0.3 : 0, top: above ? 0 : h * 0.36, bottom: 0 },
  };
}

// Puts the names next to the stories of the tower, from the ground up and at least 25 px apart.
// Directly in the page, not through React: this runs on every picture while the map moves.
function placeNames(element, list, gap) {
  if (!element) return;
  let last = Infinity;
  for (const span of element.children) {
    const n = list.find((x) => x.id === span.dataset.story);
    span.hidden = !n;
    if (!n) continue;
    last = Math.min(n.y, last - 25);
    span.classList.toggle("pale", n.pale);
    span.style.transform = `translate(${(n.x + gap).toFixed(1)}px, ${(last - 12).toFixed(1)}px)`;
  }
}

// A small flag on the map: "For rent", or the letter of an address in Compare.
function flagElement(text, title, onClick) {
  const el = document.createElement(onClick ? "button" : "div");
  el.className = "map-flag";
  if (onClick) {
    el.type = "button";
    el.setAttribute("aria-label", title);
    el.addEventListener("click", (e) => { e.stopPropagation(); onClick(); });
  }
  el.textContent = text;
  return el;
}

// Switches between the 3D view and a look from straight above.
class AboveControl {
  constructor(onChange) { this.onChange = onChange; }
  onAdd() {
    this.box = document.createElement("div");
    this.box.className = "maplibregl-ctrl maplibregl-ctrl-group";
    const button = document.createElement("button");
    button.type = "button";
    button.className = "above-button";
    let above = false;
    const write = () => {
      button.textContent = above ? "3D" : "2D";
      button.title = above ? S.mapView.tilted : S.mapView.above;
      button.setAttribute("aria-label", `${button.textContent}, ${button.title}`);
    };
    write();
    button.addEventListener("click", () => { above = !above; write(); this.onChange(above); });
    this.box.append(button);
    return this.box;
  }
  onRemove() { this.box.remove(); }
}

// center:   { lat, lon } the address the map shows
// points:   the points per factor: draws the score tower on the house (Check, Compare, report)
// sign:     a text over the house instead of a tower (Match: "For rent")
// factor:   the chosen factor: only its places, its circle, the other stories pale
// places:   the places list of a /score or /match result
// type:     the chosen business type (competitor icon and legend line)
// competitors: false where there is no single business type (Match), so the legend leaves them out
// others:   [{ lat, lon, text, title, onClick }] the other addresses in Compare
// squares:  [{ lat, lon, level }] better spots nearby (level 1 to 3)
// focus:    the better spot someone chose: { lat, lon, score }
// back:     on phones, a button that leads back up to the list
// address:  its name, for the link to Google Maps
// still:    report mode: no interaction, gives its picture to onImage for printing
export default function MapView({
  center, points, sign, factor = null, places, type, competitors = true, others, squares, focus,
  legend = true, back = false, still = false, onImage, label, address,
}) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const libRef = useRef(null);         // MapLibre, once its code has arrived
  const towerRef = useRef(null);
  const namesRef = useRef(null);       // the box with the names next to the stories
  const roof = useRef(15);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [above, setAbove] = useState(false);
  const [visible, setVisible] = useState(() => Object.fromEntries(GROUPS.map((g) => [g.id, g.on])));
  const narrow = useNarrow();
  useEffect(() => { tappedAt = null; }, []);     // a place on an earlier page is no way back

  // what the map shows right now, for the code that MapLibre calls later
  const now = useRef({});
  const shownGroups = factor ? FACTORS.find((f) => f.id === factor).groups : null;
  const groupOn = (id) => visible[id] && (!shownGroups || shownGroups.includes(id));
  const on = Object.fromEntries(GROUPS.map((g) => [g.id, groupOn(g.id)]));
  now.current = { points, factor, above, center, narrow };

  // Starting the map blocks a slow phone for a moment. So on phones it starts only when someone
  // scrolls near it. Wide screens show it at once, and so does the report, which prints it.
  const [started, setStarted] = useState(false);
  useEffect(() => {
    if (started) return undefined;
    if (!narrow || still) {
      setStarted(true);
      return undefined;
    }
    const near = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setStarted(true);
    }, { rootMargin: "200px" });
    near.observe(box.current);
    return () => near.disconnect();
  }, [started, narrow, still]);

  const mark = (done) => { if (box.current) box.current.dataset.mapIdle = done ? "yes" : "no"; };

  // create the map once
  useEffect(() => {
    if (!started) return undefined;
    let map;
    let canceled = false;
    import("./maplibre.js").then(({ default: maplibregl }) => {
      if (canceled) return;
      libRef.current = maplibregl;
      map = new maplibregl.Map({
        container: box.current, style: mapStyle(), maxPitch: 75,
        ...camera(box.current, now.current.center, { still, tower: Boolean(points) }), padding: undefined,
        attributionControl: false, interactive: !still, cooperativeGestures: !still && window.matchMedia(PHONE).matches,
        // phones often have 3 x 3 pixels per point: 2 x 2 look the same and are less than half the work
        pixelRatio: Math.min(window.devicePixelRatio, 2),
        canvasContextAttributes: { antialias: true, preserveDrawingBuffer: still },
        fadeDuration: still ? 0 : 200, locale: S.mapControls,      // 0 looks for free space for icons and names on every picture
      });
      map.jumpTo(camera(box.current, now.current.center, { still, tower: Boolean(points) }));
      map.addControl(new maplibregl.AttributionControl({ compact: false }), "bottom-right");
      if (!still) {
        map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
        map.addControl(new AboveControl(setAbove), "top-right");
      }
      box.current.map = map;   // lets scripts/screenshots.mjs set the zoom and open a popup
      map.on("load", async () => {
        await loadIcons();
        if (canceled) return;
        addMarkerLayers(map, MAP_FONT);
        mapRef.current = map;
        setReady(true);
      });
      // data-map-idle="yes" once the map has drawn everything (used by scripts/check-map.mjs)
      map.on("dataloading", () => mark(false));
      map.on("movestart", () => mark(false));
      map.on("idle", () => mark(map.areTilesLoaded()));
      if (!still) {
        // the names of the stories follow the tower
        let { clientWidth: width, clientHeight: height } = box.current;
        map.on("resize", () => ({ clientWidth: width, clientHeight: height } = box.current));
        map.on("render", () => {
          const { points: shown, above: hidden, narrow: phone } = now.current;
          placeNames(namesRef.current, shown && !hidden && towerRef.current ? towerRef.current.labels(width, height) : [], phone ? 20 : 32);
        });
        // click or tap a marker: name, type and walking distance
        const popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 12, maxWidth: "240px", className: "map-popup" });
        map.on("click", (e) => {
          if (!mapRef.current) return;
          const f = markerAt(map, e.point);
          if (f) popup.setLngLat(f.geometry.coordinates).setDOMContent(popupContent(f.properties)).addTo(map);
          else popup.remove();
        });
        map.on("mousemove", (e) => {
          if (!mapRef.current) return;
          map.getCanvas().style.cursor = markerAt(map, e.point) ? "pointer" : "";
        });
      }
    }).catch((error) => {
      console.error("The map could not be loaded:", error);
      if (!canceled) setFailed(true);
    });
    return () => {
      canceled = true;
      towerRef.current?.stop();
      towerRef.current = null;
      if (map) map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [still, started]);

  // a new address: fly there, then mark its house and build the tower on the roof
  const here = `${center.lat},${center.lon}`;
  const first = useRef(true);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return undefined;
    towerRef.current?.stop();
    if (map.getLayer("tower")) map.removeLayer("tower");
    towerRef.current = null;
    map.getSource("own").setData(EMPTY);

    const view = camera(box.current, center, { factor: now.current.factor, above: now.current.above, still, tower: Boolean(points) });
    const jump = first.current || still || calm();
    first.current = false;
    if (jump) map.jumpTo(view);
    else map.flyTo({ ...view, duration: 2400, curve: 1.35 });

    const flag = sign
      ? new libRef.current.Marker({ element: flagElement(sign), anchor: "bottom", offset: [0, -34] }).setLngLat([center.lon, center.lat]).addTo(map)
      : null;

    let done = false;
    const build = () => {
      if (done) return;
      done = true;
      const house = houseAt(map, center.lat, center.lon);
      roof.current = house ? house.height + 1 : 1;
      if (house) {
        map.getSource("own").setData(collection([{
          type: "Feature",
          properties: { color: sign ? "#ffcf33" : INK, height: house.height + (sign ? 1 : 0.5) },
          geometry: { type: "Polygon", coordinates: house.polygon },
        }]));
      }
      if (now.current.points) {
        mark(false);
        towerRef.current = createTower(libRef.current, map, [center.lon, center.lat]);
        map.addLayer(towerRef.current);
        towerRef.current.hide(now.current.above);
        towerRef.current.show(now.current.points, roof.current, now.current.factor, still ? 0 : GROW_MS);
      }
      if (still && onImage) map.once("idle", () => onImage(map.getCanvas().toDataURL("image/png")));
    };
    // when the houses are loaded, but do not wait for ever on a slow connection
    map.once("idle", build);
    const late = setTimeout(build, 6000);
    return () => {
      done = true;
      map.off("idle", build);
      clearTimeout(late);
      flag?.remove();
    };
  }, [ready, here, sign]);

  // other points at the same address (another business type) or another chosen factor
  const shownPoints = JSON.stringify(points);
  const lastFactor = useRef(factor);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    towerRef.current?.show(points, roof.current, factor, lastFactor.current === factor ? GROW_MS : 0);
    map.getSource("rings").setData(ringFeatures(center, factor));
    map.setPaintProperty("houses", "fill-extrusion-color", factor === "residents"
      ? ["case", ["<", ["distance", { type: "Point", coordinates: [center.lon, center.lat] }], 500], "#b5dc74", "#ffffff"]
      : "#ffffff");
    if (lastFactor.current !== factor) {
      map.easeTo({ ...camera(box.current, center, { factor, above, still, tower: Boolean(points) }), duration: calm() ? 0 : 700 });
      lastFactor.current = factor;
    }
  }, [ready, here, shownPoints, factor]);

  // from above or from the side
  const lastAbove = useRef(above);
  useEffect(() => {
    if (!ready || lastAbove.current === above) return;
    lastAbove.current = above;
    towerRef.current?.hide(above);   // from above, its roof would only cover the house
    mapRef.current.easeTo({ ...camera(box.current, center, { factor, above, still, tower: Boolean(points) }), duration: calm() ? 0 : 900 });
  }, [ready, above]);

  // markers, better spots and the other addresses
  useEffect(() => { if (ready) setPlaces(mapRef.current, places); }, [ready, places]);
  const squaresKey = JSON.stringify(squares);
  useEffect(() => { if (ready) mapRef.current.getSource("squares").setData(squareFeatures(squares)); }, [ready, squaresKey]);
  const othersKey = JSON.stringify(others);
  useEffect(() => {
    if (!ready || !others) return undefined;
    const flags = others.map((o) => new libRef.current.Marker({ element: flagElement(o.text, o.title, o.onClick), anchor: "bottom" })
      .setLngLat([o.lon, o.lat]).addTo(mapRef.current));
    return () => flags.forEach((f) => f.remove());
  }, [ready, othersKey]);

  // the chosen better spot: its own color, a sign with its score, and the map moves there
  useEffect(() => {
    if (!ready) return undefined;
    const map = mapRef.current;
    map.getSource("picked").setData(squareFeatures(focus && [focus]));
    if (!focus) return undefined;
    map.easeTo({ center: [focus.lon, focus.lat], duration: calm() ? 0 : 900 });
    const sign = new libRef.current.Marker({ element: signElement(focus.score), anchor: "bottom" }).setLngLat([focus.lon, focus.lat]).addTo(map);
    return () => sign.remove();
  }, [ready, focus]);

  // legend toggles and the chosen factor
  const onKey = JSON.stringify(on);
  useEffect(() => {
    if (!ready) return;
    showGroups(mapRef.current, on);
  }, [ready, onKey]);

  return (
    <div className={above ? "map-wrap" : "map-wrap tilted"}>
      {/* empty until MapLibre fills it; the style shows data-note in the empty box */}
      <div ref={box} className="map" role="region" aria-label={label} data-note={failed ? S.states.mapFailed : S.states.mapLoading} />
      <div ref={namesRef} className="tower-names" aria-hidden="true">
        {FACTORS.map((f) => (
          <span key={f.id} data-story={f.id} hidden><i className={`story-${f.id}`} />{S.factors[f.id]} <b>{points ? number(points[f.id], 0) : ""}</b></span>
        ))}
      </div>
      {!still && (
        <div className="map-links">
          {back && <button type="button" className="primary map-back" onClick={scrollBack}>{S.backUp}</button>}
          {address && <StreetLink className="button light" address={address} />}
        </div>
      )}
      {legend && !failed && (
        <Legend
          places={places}
          competitorType={type}
          competitorPlural={PLURALS[type]}
          competitors={competitors}
          ring={factor ? FACTORS.find((f) => f.id === factor).radius : 200}
          squares={squares && squares.length > 0}
          picked={Boolean(focus)}
          visible={visible}
          onToggle={(id) => setVisible((v) => ({ ...v, [id]: !v[id] }))}
        />
      )}
    </div>
  );
}
