import S from "../strings.js";

const STEPS = ["weak", "medium", "good", "strong"];

// Fit as a word with a small 4-step scale in ink (no traffic-light colours).
export default function FitScale({ fit }) {
  const n = STEPS.indexOf(fit) + 1;
  return (
    <span className="fit">
      <span className="fit-scale" aria-hidden="true">
        {STEPS.map((s, i) => <span key={s} className={i < n ? "on" : ""} />)}
      </span>
      <span>{S.match.fit[fit]}</span>
    </span>
  );
}
