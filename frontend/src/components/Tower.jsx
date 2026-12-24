import S from "../strings.js";
import { FACTORS } from "../factors.js";

// The score as a building: one story per factor, as high as its points. The box is 100 points high.
// all: also the stories without points, so every story can grow when the points change.
export default function Tower({ points, score, numbers = false, all = false }) {
  return (
    <div className="tower" role="img" aria-label={S.score.towerAlt(score)}>
      {FACTORS.filter((f) => all || points[f.id] >= 0.05).map((f) => (
        <i key={f.id} className={`story-${f.id}`} style={{ height: `${points[f.id] || 0}%` }}>
          {numbers && points[f.id] >= 6 && <b>{Math.round(points[f.id])}</b>}
        </i>
      ))}
    </div>
  );
}
