import S from "../strings.js";
import { CloseIcon, SearchIcon } from "./Icons.jsx";

export default function AddressInput({ id, label, value, onChange, autoFocus }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="address-input">
        <SearchIcon />
        <input
          id={id}
          type="text"
          value={value}
          placeholder={S.form.addressPlaceholder}
          autoComplete="street-address"
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
        />
        {value && (
          <button type="button" className="icon-button" aria-label={S.form.clear} onClick={() => onChange("")}>
            <CloseIcon />
          </button>
        )}
      </div>
    </div>
  );
}
