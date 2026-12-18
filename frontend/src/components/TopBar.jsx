import S from "../strings.js";
import { link, navigate } from "../url.js";

const MODES = ["check", "compare", "match"];

export default function TopBar({ screen }) {
  const active = screen === "report" ? "check" : screen;
  return (
    <header className="topbar">
      <a className="brand" href="/check" onClick={(e) => { e.preventDefault(); navigate("check"); }}>
        <img src="/logo.svg" alt={S.appName} width="118" height="30" />
      </a>
      <nav aria-label="Modes">
        {MODES.map((m) => (
          <a
            key={m}
            href={link(m)}
            aria-current={active === m ? "page" : undefined}
            onClick={(e) => { e.preventDefault(); navigate(m); }}
          >
            {S.modes[m]}
          </a>
        ))}
      </nav>
    </header>
  );
}
