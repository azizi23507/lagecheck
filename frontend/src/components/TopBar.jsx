import { useEffect, useState } from "react";
import S from "../strings.js";
import LangSwitch from "./LangSwitch.jsx";
import Link from "./Link.jsx";
import Logo from "./Logo.jsx";

const TOOLS = ["home", "check", "match", "compare", "brokers"];     // on phones the logo is the way home
const INFO = ["how", "pricing", "about"];     // on phones only in the footer and in links on the home page

export default function TopBar({ screen }) {
  // on the colored pages the bar gets a white background once something scrolls under it
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  const item = (m) => (
    <Link key={m} to={m} className={`nav-${m}`} aria-current={screen === m ? "page" : undefined}>
      <span className="long">{S.modes[m]}</span>
      {S.modesShort[m] && <span className="short">{S.modesShort[m]}</span>}
    </Link>
  );
  return (
    <header className={scrolled ? "topbar scrolled" : "topbar"}>
      <Link to="home" className="brand"><Logo /></Link>
      <nav aria-label={S.modes.label}>
        {TOOLS.map(item)}
        <span className="nav-info">{INFO.map(item)}</span>
      </nav>
      <LangSwitch />
    </header>
  );
}
