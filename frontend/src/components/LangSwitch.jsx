import S from "../strings.js";
import { LANG, switchLanguage } from "../lang.js";

const LANGS = [["de", "DE", "Deutsch"], ["en", "EN", "English"]];

export default function LangSwitch() {
  return (
    <div className="lang-switch" role="group" aria-label={S.language}>
      {LANGS.map(([id, short, name]) => (
        <button type="button" key={id} lang={id} aria-label={name} aria-pressed={id === LANG}
          onClick={() => id !== LANG && switchLanguage(id)}>
          {short}
        </button>
      ))}
    </div>
  );
}
