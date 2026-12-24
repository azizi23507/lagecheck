import S, { PLURALS } from "../strings.js";
import { FACTORS } from "../factors.js";
import { keepUnits, number } from "../format.js";

// What was counted for a factor, as a sentence.
export function countText(id, result) {
  const c = result.counts;
  if (id === "transit") return S.counts.transit(c.stations, c.bus_stops);
  if (id === "competition") return S.counts.competitors(c.competitors, PLURALS[result.type]);
  return S.counts[id](c[id]);
}

// The factor that is furthest from its maximum, with how many points it is short.
function largestGap(points, max) {
  const gap = (id) => max[id] - points[id];
  const id = FACTORS.map((f) => f.id).reduce((a, b) => (gap(b) > gap(a) ? b : a));
  return { id, gap: gap(id) };
}

// Where the missing points are, in one sentence. Nothing for a score close to 100.
export function MissingPoints({ result, max }) {
  const missing = 100 - result.score;
  if (!max || missing < 3) return null;
  const { id, gap } = largestGap(result.points, max);
  return <p className="missing">{S.score.missing(missing, number(gap, 1), S.factors[id])}</p>;
}

// The stories of the tower, laid on their side: each bar is as long as the points the factor can
// give (max, the weights from /business-types) and filled with the points of this address.
// The factor that counts most comes first. With onPick each one is a button that shows only its
// places on the map; without it (report) it is a plain list.
export default function Stories({ result, max, picked, onPick }) {
  const rows = max ? [...FACTORS].sort((a, b) => max[b.id] - max[a.id]) : FACTORS;
  const longest = max ? max[rows[0].id] : 100;
  let sum = 0;     // the points of the rows above: while the result builds up, the bars fill one after the other
  return (
    <ul className="stories">
      {rows.map((f) => {
        const points = result.points[f.id];
        const from = sum;
        sum += points;
        const content = (
          <>
            <strong>{S.factors[f.id]}</strong>
            <span className="story-points"><b>{number(points, 1)}</b>{max && ` ${S.score.of} ${max[f.id]}`}</span>
            {max && (
              <span className="story-bar" style={{ width: `${(max[f.id] / longest) * 100}%` }}>
                <i className={`story-${f.id}`} style={{ width: `${Math.min(100, (points / max[f.id]) * 100)}%`, "--from": from, "--points": points }} />
              </span>
            )}
            <span className="story-text">{keepUnits(countText(f.id, result))}</span>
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
