import S from "../strings.js";

// Business types from /business-types. sentence: the options read "a café", for use inside a sentence.
export default function TypeSelect({ id, types, value, onChange, sentence = false }) {
  const list = types.some((t) => t.type === value) ? types : [{ type: value, label: value }, ...types];
  const select = (
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-label={sentence ? S.form.type : undefined}>
      {list.map((t) => (
        <option key={t.type} value={t.type}>
          {sentence ? S.aType[t.type] || t.label : t.reliability === "low" ? `${t.label} (${S.form.lessReliable})` : t.label}
        </option>
      ))}
    </select>
  );
  if (sentence) return select;
  return (
    <div className="field">
      <label htmlFor={id}>{S.form.type}</label>
      {select}
    </div>
  );
}
