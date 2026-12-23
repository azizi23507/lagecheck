import S from "../strings.js";
import { number } from "../format.js";

const ORDER = ["shops", "residents", "magnets", "transit", "competition"];

// One bar from 0 to 100, split into the points of each factor; the labels sit in a row below,
// because small parts (e.g. 0.2 points) are too narrow for a label.
export default function FactorBar({ points }) {
  // the grey rest of the bar, so the label row adds up to 100 like the bar
  const sum = ORDER.reduce((total, f) => total + points[f], 0);
  const rest = Math.max(0, Math.round((100 - sum) * 10) / 10);
  return (
    <figure className="factor-bar">
      <figcaption className="small-label">{S.score.barLabel}</figcaption>
      <div className="bar" aria-hidden="true">
        {ORDER.map((f) => (
          <span key={f} style={{ width: `${points[f]}%`, background: `var(--${f})` }} />
        ))}
      </div>
      <ol className="bar-labels">
        {ORDER.map((f) => (
          <li key={f} title={S.factorHelp[f]}>
            <span className="swatch" style={{ background: `var(--${f})` }} aria-hidden="true" />
            <span className="name">{S.factors[f]}</span>
            <span className="num">{number(points[f], 1)}</span>
          </li>
        ))}
        <li>
          <span className="swatch rest" aria-hidden="true" />
          <span className="name">{S.score.rest}</span>
          <span className="num">{number(rest, 1)}</span>
        </li>
      </ol>
    </figure>
  );
}
