import S from "../strings.js";
import { keepUnits } from "../format.js";

export default function Reasons({ reasons }) {
  return (
    <section className="reasons">
      {reasons.good.length > 0 && (
        <>
          <h3>{S.reasons.good}</h3>
          <ul>{reasons.good.map((r) => <li key={r}>{keepUnits(r)}</li>)}</ul>
        </>
      )}
      {reasons.risk.length > 0 && (
        <>
          <h3>{S.reasons.risk}</h3>
          <ul>{reasons.risk.map((r) => <li key={r}>{keepUnits(r)}</li>)}</ul>
        </>
      )}
      {reasons.tip && (
        <>
          <h3>{S.reasons.tip}</h3>
          <p>{keepUnits(reasons.tip)}</p>
        </>
      )}
    </section>
  );
}
