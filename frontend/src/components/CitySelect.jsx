import S from "../strings.js";
import { CITIES } from "../cities.js";

// sentence: only the list, for use inside a sentence.
export default function CitySelect({ value, onChange, sentence = false }) {
  const select = (
    <select id="city" value={value} onChange={(e) => onChange(e.target.value)} aria-label={sentence ? S.form.city : undefined}>
      {Object.values(CITIES).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select>
  );
  if (sentence) return select;
  return (
    <div className="field city-field">
      <label htmlFor="city">{S.form.city}</label>
      {select}
    </div>
  );
}
