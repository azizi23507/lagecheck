import S, { PLURALS } from "../strings.js";
import { TOP_DOWN } from "../factors.js";
import { keepUnits, number } from "../format.js";

// What was counted for a factor, as a sentence.
export function countText(id, result) {
  const c = result.counts;
  if (id === "transit") return S.counts.transit(c.stations, c.bus_stops);
  if (id === "competition") return S.counts.competitors(c.competitors, PLURALS[result.type]);
  return S.counts[id](c[id]);
}

// The factors with what was counted and their points. With onPick each one is a button that
// shows only its places on the map; without it (report) it is a plain list.
export default function Storeys({ result, picked, onPick }) {
  return (
    <ul className="storeys">
      {TOP_DOWN.map((f) => {
        const content = (
          <>
            <i className={`storey-${f.id}`} />
            <span className="storey-text"><strong>{S.factors[f.id]}</strong>{keepUnits(countText(f.id, result))}</span>
            <span className="storey-points">{number(result.points[f.id], 1)}</span>
          </>
        );
        return (
          <li key={f.id}>
            {onPick
              ? <button type="button" aria-pressed={picked === f.id} onClick={() => onPick(picked === f.id ? null : f.id)}>{content}</button>
              : <div>{content}</div>}
          </li>
        );
      })}
    </ul>
  );
}
