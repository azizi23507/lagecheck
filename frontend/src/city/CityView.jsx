import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { CITIES } from "../cities.js";
import { createCity } from "./cityScene.js";

// c: the chosen city; city: an answer of /city (null while it loads, or still that of the city before)
export default function CityView({ c, city, type, good }) {
  const canvas = useRef(null);
  const labels = useRef(null);
  const scene = useRef(null);
  const [tip, setTip] = useState(null);
  const [standing, setStanding] = useState(null);      // the city that stands there now, for its place names

  // another city was chosen: the old one goes at once, the new one comes with its scores
  useEffect(() => {
    if (city && city.city !== c.id) scene.current?.leave();
  }, [c.id]);
  useEffect(() => {
    if (city?.city !== c.id) return;
    scene.current ??= createCity(canvas.current, {
      onCity(id) {
        setStanding(id);
        setTip(null);
        if (id) canvas.current.dataset.drawn = id;     // for the checks in scripts/
      },
      onDraw(id, place) {
        CITIES[id].landmarks.forEach(([, lat, lon], i) => {
          const q = place(lat, lon);
          const flag = labels.current?.children[i];
          if (flag) flag.style.transform = q ? `translate(${q[0].toFixed(1)}px, ${q[1].toFixed(1)}px)` : "translate(-999px, 0)";
        });
      },
    });
    scene.current?.show(city);
  }, [city, c.id]);
  useEffect(() => { scene.current?.redraw(); }, [standing]);      // puts the new names in their places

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
      <canvas ref={canvas} role="img" aria-label={S.home.cityAlt(good ?? "", S.aType[type], c)} />
      <div className="city-labels" ref={labels} aria-hidden="true" key={standing}>
        {standing && CITIES[standing].landmarks.map(([name]) => <span className="flag" key={name}><b>{name}</b></span>)}
      </div>
      {tip && <div className="city-tip" aria-hidden="true" style={{ transform: `translate(${tip.x}px, ${tip.y}px) translate(-50%, -130%)` }}>{S.home.hover(tip.score, S.aType[type])}</div>}
    </div>
  );
}
