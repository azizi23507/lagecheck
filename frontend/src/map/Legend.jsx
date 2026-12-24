import { useLayoutEffect, useRef } from "react";
import S from "../strings.js";
import { keepUnits } from "../format.js";
import { iconMarkup, iconOf } from "./icons.js";
import { COLOURS, GROUPS, ICON_COLOURS } from "./markers.js";

function name(id, competitorPlural) {
  return keepUnits(id === "competitors" ? S.legend.competitors(competitorPlural) : S.legend[id]);
}

// The same circle with its icon as on the map.
function Marker({ id, icon }) {
  return (
    <span
      className={id === "competitors" ? "marker competitor" : "marker"}
      style={{ background: COLOURS[id], color: ICON_COLOURS[id] || "#fff" }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconMarkup(icon, "currentColor") }}
    />
  );
}

export default function Legend({ places, competitorType, competitorPlural, competitors = true, ring, squares, visible, onToggle }) {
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
      <summary>{S.legend.title}</summary>
      <ul>
        <li><span className="legend-pin" aria-hidden="true" />{S.legend.address}</li>
        {groups.map((g) => (
          <li key={g.id}>
            <label>
              <input type="checkbox" checked={visible[g.id]} onChange={() => onToggle(g.id)} />
              <Marker id={g.id} icon={g.icon || iconOf(competitorType)} />
              {name(g.id, competitorPlural)}
            </label>
          </li>
        ))}
        <li><span className="ring-sample" aria-hidden="true" />{S.legend.ring(ring)}</li>
        {squares && <li><span className="square-sample" aria-hidden="true" />{S.legend.better}</li>}
      </ul>
    </details>
  );
}
