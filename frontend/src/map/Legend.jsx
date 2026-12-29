import { useLayoutEffect, useRef } from "react";
import S from "../strings.js";
import { iconMarkup, iconOf } from "./icons.js";
import { COLORS, GROUPS, ICON_COLORS } from "./markers.js";

// The same circle with its icon as on the map.
function Marker({ id, icon }) {
  return (
    <span
      className={id === "competitors" ? "marker competitor" : "marker"}
      style={{ background: COLORS[id], color: ICON_COLORS[id] || "#fff" }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconMarkup(icon, "currentColor") }}
    />
  );
}

export default function Legend({ places, competitorType, competitorPlural, competitors = true, ring, squares, picked, visible, onToggle }) {
  const box = useRef(null);
  const empty = !places;
  // When it first appears: open where the map has room for it next to the address, else closed
  // (small windows, phones). Set before MapView fits the map, which leaves room for an open legend.
  useLayoutEffect(() => {
    if (!box.current) return;
    const width = box.current.closest(".map-area")?.clientWidth || 0;
    box.current.open = width >= 800 && window.matchMedia("(min-width: 861px) and (min-height: 800px)").matches;
  }, [empty]);
  if (empty) return null;
  const groups = GROUPS.filter((g) => competitors || g.id !== "competitors");
  return (
    <details className="legend" ref={box}>
      <summary>{S.legend.title}<span aria-hidden="true">{S.legend.within}</span></summary>
      <ul>
        <li><span className="legend-pin" aria-hidden="true" />{S.legend.address}</li>
        {groups.map((g) => (
          <li key={g.id}>
            <label>
              <input type="checkbox" checked={visible[g.id]} onChange={() => onToggle(g.id)} />
              <Marker id={g.id} icon={g.icon || iconOf(competitorType)} />
              {g.id === "competitors" ? S.legend.competitors(competitorPlural) : S.legend[g.id]}
              <span className="legend-radius"><span className="visually-hidden">{S.legend.within} </span>{g.radius}&nbsp;m</span>
            </label>
          </li>
        ))}
        <li><span className="ring-sample" aria-hidden="true" />{S.legend.ring(ring)}</li>
        {squares && <li><span className="square-sample" aria-hidden="true" />{S.legend.better}</li>}
        {picked && <li><span className="square-sample picked" aria-hidden="true" />{S.legend.picked}</li>}
        <li className="legend-dots"><span className="dot-sample" aria-hidden="true" />{S.legend.dots}</li>
      </ul>
    </details>
  );
}
