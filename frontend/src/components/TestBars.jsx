import S from "../strings.js";
import { useCity } from "../cities.js";
import { LANG } from "../lang.js";

// How often the type that really opened was in the top 3, in the chosen city.
export default function TestBars() {
  const { test } = useCity();
  return (
    <ul className="test-bars">
      {["us", "guess", "chance"].map((id) => (
        <li key={id} className={id}>
          <strong>{test[id]}{LANG === "de" ? "\u00a0" : ""}%</strong>
          <i style={{ width: `${test[id] * 1.8}%` }} />
          <span>{S.test[id]}</span>
        </li>
      ))}
    </ul>
  );
}
