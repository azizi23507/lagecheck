import S from "../strings.js";
import { LANG } from "../lang.js";

// How often the type that really opened was in the top 3 (analysis/final_landlord_test_v2.py, Munich).
const ROWS = [["us", 50], ["guess", 39], ["chance", 18]];

export default function TestBars() {
  return (
    <ul className="test-bars">
      {ROWS.map(([id, n]) => (
        <li key={id} className={id}>
          <strong>{n}{LANG === "de" ? "\u00a0" : ""}%</strong>
          <i style={{ width: `${n * 1.8}%` }} />
          <span>{S.test[id]}</span>
        </li>
      ))}
    </ul>
  );
}
