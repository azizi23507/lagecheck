import S from "../strings.js";
import { keepUnits } from "../format.js";

const stop = (text) => keepUnits(/[.!?]$/.test(text) ? text : text + ".");

// What to watch and the tip. What helps is already in the list of factors.
export default function Reasons({ reasons }) {
  if (!reasons.risk.length && !reasons.tip) return null;
  return (
    <section className="reasons">
      <h3>{reasons.risk.length ? S.reasons.risk : S.reasons.tip}</h3>
      {reasons.risk.map((r) => <p key={r}>{stop(r)}</p>)}
      {reasons.tip && <p>{stop(reasons.tip)}</p>}
    </section>
  );
}
