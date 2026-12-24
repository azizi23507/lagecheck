import S from "../strings.js";
import { FACTORS } from "../factors.js";

// The score as a building: one storey per factor, as high as its points. The box is 100 points high.
export default function Tower({ points, score, numbers = false }) {
  return (
    <div className="tower" role="img" aria-label={S.score.towerAlt(score)}>
      {FACTORS.filter((f) => points[f.id] >= 0.05).map((f) => (
        <i key={f.id} className={`storey-${f.id}`} style={{ height: `${points[f.id]}%` }}>
          {numbers && points[f.id] >= 6 && <b>{Math.round(points[f.id])}</b>}
        </i>
      ))}
    </div>
  );
}
