import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { CloseIcon, SearchIcon } from "./Icons.jsx";

const MIN_CHARS = 3;
const DELAY_MS = 300;

// Address field with suggestions while typing (an ARIA combobox).
// onChange(text, point): point is {lat, lon} of a picked suggestion, else null.
// Picking a street (no house number yet) fills in the street and keeps suggesting.
// sentence: without a visible label and icons, for use inside a sentence.
export default function AddressInput({ id, label, value, onChange, sentence = false, placeholder = S.form.addressPlaceholder, describedBy }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const typed = useRef(false);        // only suggest after the user typed, not when a link fills the field
  const listId = `${id}-suggestions`;

  useEffect(() => {
    const q = value.trim();
    if (!typed.current || q.length < MIN_CHARS) {
      setItems([]);
      return undefined;
    }
    const request = new AbortController();
    const timer = setTimeout(() => {
      api.suggest(q, request.signal).then(
        (list) => {
          // a street that is already in the field is no news
          setItems(list.filter((s) => !(s.kind === "street" && s.street.toLowerCase() === q.toLowerCase())));
          setActive(-1);
          setOpen(true);
        },
        () => setItems([]),           // replaced by a newer request, or no answer: no suggestions
      );
    }, DELAY_MS);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [value]);

  function pick(s) {
    setOpen(false);
    setItems([]);
    if (s.kind === "street") {
      typed.current = true;
      onChange(`${s.street} `, null);
    } else {
      typed.current = false;
      onChange(s.label, { lat: s.lat, lon: s.lon });
    }
  }

  const shown = open && items.length > 0;

  function onKeyDown(e) {
    if (!shown) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Enter") {
      if (active >= 0) {
        e.preventDefault();          // pick, do not submit yet
        pick(items[active]);
      } else {
        setOpen(false);              // submit the typed address
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
    }
  }

  return (
    <div className={sentence ? "field in-sentence" : "field"}>
      <label htmlFor={id} className={sentence ? "visually-hidden" : undefined}>{label}</label>
      <div className="address-input">
        {!sentence && <SearchIcon />}
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={shown}
          aria-controls={listId}
          aria-activedescendant={shown && active >= 0 ? `${id}-option-${active}` : undefined}
          value={value}
          style={sentence && value.length > 18 ? { fontSize: `${Math.max(0.5, 18 / value.length)}em` } : undefined}   // a long address stays readable
          placeholder={placeholder}
          aria-describedby={describedBy}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            typed.current = true;
            onChange(e.target.value, null);
          }}
          onKeyDown={onKeyDown}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setOpen(false)}
        />
        {value && !sentence && (
          <button type="button" className="icon-button" aria-label={S.form.clear} onClick={() => onChange("", null)}>
            <CloseIcon />
          </button>
        )}
        <ul id={listId} role="listbox" aria-label={S.form.suggestions} className="suggestions" hidden={!shown}>
          {items.map((s, i) => (
            <li
              key={s.label}
              id={`${id}-option-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : undefined}
              onMouseDown={(e) => e.preventDefault()}       // keep the focus in the field
              onClick={() => pick(s)}
            >
              {s.label}
            </li>
          ))}
        </ul>
      </div>
      <p className="visually-hidden" role="status">{shown ? S.form.suggestionCount(items.length) : ""}</p>
    </div>
  );
}
