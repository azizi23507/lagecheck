import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { createCity } from "./cityScene.js";

// a few places people know, to find their way around; the first ones also on phones
const LANDMARKS = [
  ["Marienplatz", 48.1374, 11.5755], ["Pasing", 48.1497, 11.4614], ["Olympiapark", 48.1755, 11.5518],
  ["Schwabing", 48.1647, 11.5867], ["Giesing", 48.1109, 11.5961], ["Sendling", 48.1181, 11.5447],
  ["Riem", 48.1325, 11.694],
];

// city: the answer of /city (or null while it loads); point: a chosen address { lat, lon, label } or null
export default function CityView({ city, type, point, good }) {
  const canvas = useRef(null);
  const labels = useRef(null);
  const scene = useRef(null);
  const [tip, setTip] = useState(null);
  const heights = useRef([]);          // the score at each landmark, so its flag stands on the box
  const pointRef = useRef(point);
  pointRef.current = point;

  // the squares are the same for every type, so the scene is made once
  useEffect(() => {
    if (!city || scene.current) return;
    const flags = [...labels.current.children];
    scene.current = createCity(canvas.current, city, (place) => {
      LANDMARKS.forEach(([, lat, lon], i) => {
        const q = place(lat, lon, (heights.current[i] || 0) + 12);
        flags[i].style.transform = q ? `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px)` : "translate(-999px, 0)";
      });
      const p = pointRef.current;
      const q = p && place(p.lat, p.lon, 175);
      flags[LANDMARKS.length].style.transform = q ? `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px)` : "translate(-999px, 0)";
    });
    canvas.current.dataset.drawn = scene.current ? "yes" : "no";     // for the checks in scripts/
  }, [city]);

  useEffect(() => {
    if (!city || !scene.current) return;
    scene.current.show(city.scores, 1100);
    heights.current = LANDMARKS.map(([, lat, lon]) => scene.current.scoreNear(lat, lon));
  }, [city]);
  useEffect(() => { scene.current?.pin(point); }, [city, point?.lat, point?.lon]);

  useEffect(() => {
    const el = canvas.current;
    const size = new ResizeObserver(() => scene.current?.redraw());
    size.observe(el);
    let last = null;
    const down = (e) => { last = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (last !== null) {
        scene.current?.turn((last - e.clientX) * 0.005);
        last = e.clientX;
        setTip(null);
      } else if (e.pointerType === "mouse") {
        const r = el.getBoundingClientRect();
        setTip(scene.current?.at(e.clientX - r.left, e.clientY - r.top) || null);
      }
    };
    const up = () => { last = null; };
    const leave = () => setTip(null);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("pointerleave", leave);
    return () => {
      size.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerleave", leave);
      scene.current?.destroy();
      scene.current = null;
    };
  }, []);

  return (
    <div className="city-view">
      <canvas ref={canvas} role="img" aria-label={S.home.cityAlt(good ?? "", S.aType[type])} />
      <div className="city-labels" ref={labels} aria-hidden="true" hidden={!city}>
        {LANDMARKS.map(([name]) => <span className="flag" key={name}><b>{name}</b></span>)}
        <span className="flag chosen" hidden={!point}><b>{point?.label}</b></span>
      </div>
      {tip && <div className="city-tip" aria-hidden="true" style={{ transform: `translate(${tip.x}px, ${tip.y}px) translate(-50%, -130%)` }}>{S.home.hover(tip.score, S.aType[type])}</div>}
    </div>
  );
}
