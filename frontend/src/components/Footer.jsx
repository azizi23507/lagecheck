import S from "../strings.js";
import { useCity } from "../cities.js";
import Link from "./Link.jsx";
import Logo from "./Logo.jsx";
import RateLink from "./RateLink.jsx";

const links = (names) => names.map((m) => <Link key={m} to={m}>{S.modes[m]}</Link>);

export default function Footer() {
  const c = useCity();
  return (
    <footer className="foot">
      <div>
        <Logo />
        <p>{S.footer.promise}</p>
      </div>
      <div><strong>{S.footer.use}</strong>{links(["check", "match", "compare", "brokers"])}</div>
      <div>
        <strong>{S.footer.more}</strong>
        {links(["how", "pricing", "about", "legal"])}
        <RateLink />
        <a href="https://github.com/azizi23507/lagecheck">{S.footer.code}</a>
      </div>
      <div>
        <strong>{S.footer.data}</strong>
        <p>{S.sources.osm}. {S.sources.zensus}. {S.sources.mapDate(c)}.</p>
      </div>
    </footer>
  );
}
