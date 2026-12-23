import S, { PLURALS } from "../strings.js";
import FactorBar from "./FactorBar.jsx";

// The score number (the rounded sum of the factor points) with the bar of its parts.
export default function ScoreBlock({ result }) {
  return (
    <section className="score-block">
      <p className="score">
        <span className="score-number">{result.score}</span>
        <span className="score-caption">{S.score.outOf(result.label, PLURALS[result.type])}</span>
      </p>
      <p className="score-percentile">{S.score.higherThan(result.percentile)}</p>
      <p className="score-context">{S.score.context}</p>
      {result.reliability_note && (
        <p className="note">{S.score.reliabilityNote(result.reliability_note)}</p>
      )}
      <FactorBar points={result.points} />
    </section>
  );
}
