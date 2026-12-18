import S from "../strings.js";
import { direction } from "../map/geo.js";

// Squares that score higher than the address, from /heatmap. Level 1 to 3 = how much higher.
export function betterSquares(heat) {
  if (!heat) return [];
  return heat.cells
    .filter((c) => c.score > heat.score_here)
    .map((c) => {
      const diff = c.score - heat.score_here;
      return {
        ...c,
        level: diff >= 10 ? 3 : diff >= 5 ? 2 : 1,
        distance: Math.round(Math.hypot(c.dx, c.dy) / 10) * 10,
        direction: direction(c.dx, c.dy),
      };
    })
    .sort((a, b) => b.score - a.score || a.distance - b.distance);
}

export default function BetterSpots({ heat, onShow }) {
  if (!heat) return null;
  const squares = betterSquares(heat).slice(0, 3);
  return (
    <section>
      <h3>{S.better.title}</h3>
      {squares.length === 0 ? (
        <p className="muted">{S.better.none}</p>
      ) : (
        <>
          <p className="muted">{S.better.intro(heat.score_here)}</p>
          <ul className="better">
            {squares.map((s) => (
              <li key={`${s.lat},${s.lon}`}>
                <span className="num">{S.better.row(s.score, s.distance, S.directions[s.direction])}</span>
                <button type="button" className="link" onClick={() => onShow(s)}>{S.better.show}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
