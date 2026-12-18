import S from "../strings.js";

// Business types from /business-types; types with low reliability get a short marker.
export default function TypeSelect({ id, types, value, onChange }) {
  return (
    <div className="field">
      <label htmlFor={id}>{S.form.type}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {types.map((t) => (
          <option key={t.type} value={t.type}>
            {t.reliability === "low" ? `${t.label} (${S.form.lessReliable})` : t.label}
          </option>
        ))}
      </select>
    </div>
  );
}
