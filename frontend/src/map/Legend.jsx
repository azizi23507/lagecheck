import { useState } from "react";
import S from "../strings.js";
import { iconMarkup, iconOf } from "./icons.js";
import { COLOURS, GROUPS } from "./markers.js";

function name(id, competitorPlural) {
  return id === "competitors" ? S.legend.competitors(competitorPlural || "competitors") : S.legend[id];
}

// The same circle with its white icon as on the map.
function Marker({ id, icon }) {
  return (
    <span
      className={id === "competitors" ? "marker competitor" : "marker"}
      style={{ background: COLOURS[id] }}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: iconMarkup(icon) }}
    />
  );
}

export default function Legend({ places, competitorType, competitorPlural, competitors = true, rings, squares, visible, onToggle }) {
  // open on large screens, closed under the map on phones
  const [open] = useState(() => !window.matchMedia("(max-width: 760px)").matches);
  if (!places && !rings && !squares) return null;
  const groups = GROUPS.filter((g) => competitors || g.id !== "competitors");
  return (
    <details className="legend" open={open}>
      <summary>{S.legend.title}</summary>
      <ul>
        <li><span className="legend-pin" aria-hidden="true" />{S.legend.address}</li>
        {places && groups.map((g) => (
          <li key={g.id}>
            <label>
              <input type="checkbox" checked={visible[g.id]} onChange={() => onToggle(g.id)} />
              <Marker id={g.id} icon={g.icon || iconOf(competitorType)} />
              {name(g.id, competitorPlural)}
            </label>
          </li>
        ))}
        {rings && <li><span className="ring-sample" aria-hidden="true" />{S.legend.ring200}</li>}
        {rings && <li><span className="ring-sample dashed" aria-hidden="true" />{S.legend.ring500}</li>}
        {squares && <li><span className="square-sample" aria-hidden="true" />{S.legend.better}</li>}
      </ul>
    </details>
  );
}
