import { useState } from "react";
import S from "../strings.js";

// Point layers on the map. "on": shown at the start (magnets are off until switched on).
export const LAYERS = [
  { id: "shops", colour: "var(--shops)", edge: "var(--shops-edge)", on: true, short: "Shop", size: 8 },
  { id: "competitors", colour: "var(--competitor-map)", on: true, short: "Competitor", size: 12 },
  { id: "stations", colour: "var(--transit)", on: true, short: "Rail station", size: 12 },
  { id: "busStops", colour: "var(--transit)", on: true, short: "Bus stop", size: 8 },
  { id: "magnets", colour: "var(--magnets)", on: false, short: "School, university, supermarket or office", size: 8 },
];

function name(id, competitorPlural) {
  return id === "competitors" ? S.legend.competitors(competitorPlural || "competitors") : S.legend[id];
}

function Dot({ colour, edge, size = 10 }) {
  return <span className="dot" style={{ background: colour, borderColor: edge || "#fff", width: size, height: size }} aria-hidden="true" />;
}

export default function Legend({ places, competitorPlural, competitors = true, rings, squares, visible, onToggle }) {
  // open on large screens, closed under the map on phones
  const [open] = useState(() => !window.matchMedia("(max-width: 760px)").matches);
  if (!places && !rings && !squares) return null;
  return (
    <details className="legend" open={open}>
      <summary>{S.legend.title}</summary>
      <ul>
        <li><span className="legend-pin" aria-hidden="true" />{S.legend.address}</li>
        {places && LAYERS.filter((l) => competitors || l.id !== "competitors").map((l) => (
          <li key={l.id}>
            <label>
              <input type="checkbox" checked={visible[l.id]} onChange={() => onToggle(l.id)} />
              <Dot colour={l.colour} edge={l.edge} size={l.size} />
              {name(l.id, competitorPlural)}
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
