import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { CITIES } from "../cities.js";
import { createCity } from "./cityScene.js";

const NAME = 27;      // height of a place name with a little air, in pixels

// c: the chosen city; city: an answer of /city (null while it loads, or still that of the city before);
// onTurn: called when someone turns the city
export default function CityView({ c, city, type, good, onTurn }) {
  const canvas = useRef(null);
  const labels = useRef(null);
  const scene = useRef(null);
  const widths = useRef(new Map());                    // of the place names; measuring them in every frame is slow
  const [tip, setTip] = useState(null);
  const [standing, setStanding] = useState(null);      // the city that stands there now, for its place names

  function widthOf(flag) {
    if (!widths.current.has(flag)) widths.current.set(flag, flag.firstChild.offsetWidth);
    return widths.current.get(flag);
  }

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
        const flags = [...(labels.current?.children || [])].map((el, i) => {
          const at = place(...CITIES[id].landmarks[i].slice(1));
          return { el, x: at?.[0] ?? -999, y: at?.[1] ?? 0, width: widthOf(el) };
        });
        // the names in front stay low, a name behind them gets a longer pole until it is free
        const placed = [];
        flags.sort((p, q) => q.y - p.y).forEach((flag, i) => {
          let y = flag.y;
          for (const p of placed) {       // from the front to the back, so from low to high
            if (flag.width && y < p.y + NAME && y > p.y - NAME && flag.x < p.x + p.width + 4 && flag.x + flag.width + 4 > p.x) y = p.y - NAME;
          }
          if (flag.width) placed.push({ ...flag, y });
          placed.sort((p, q) => q.y - p.y);
          flag.el.style.transform = `translate(${flag.x.toFixed(1)}px, ${flag.y.toFixed(1)}px)`;
          flag.el.style.setProperty("--lift", `${Math.round(flag.y - y)}px`);
          flag.el.style.zIndex = flags.length - i;      // the pole goes behind the names in front
        });
      },
    });
    scene.current?.show(city);
  }, [city, c.id]);
  useEffect(() => { scene.current?.redraw(); }, [standing]);      // puts the new names in their places

  useEffect(() => {
    const el = canvas.current;
    const size = new ResizeObserver(() => {
      widths.current.clear();
      scene.current?.redraw();
    });
    size.observe(el);
    let last = null;
    const down = (e) => { last = e.clientX; el.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (last !== null) {
        scene.current?.turn((last - e.clientX) * 0.005);
        if (e.clientX !== last) onTurn();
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
