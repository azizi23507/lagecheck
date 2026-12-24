import S from "../strings.js";
import Link from "./Link.jsx";
import Logo from "./Logo.jsx";

const links = (names) => names.map((m) => <Link key={m} to={m}>{S.modes[m]}</Link>);

export default function Footer() {
  return (
    <footer className="foot">
      <div>
        <Logo />
        <p>{S.footer.promise}</p>
      </div>
      <div><strong>{S.footer.use}</strong>{links(["home", "match", "compare", "brokers"])}</div>
      <div>
        <strong>{S.footer.more}</strong>
        {links(["how", "pricing", "about", "legal"])}
        <a href="https://github.com/azizi23507/lagecheck">{S.footer.code}</a>
      </div>
      <div>
        <strong>{S.footer.data}</strong>
        <p>{S.sources.osm}. {S.sources.zensus}. {S.sources.mapDate}.</p>
      </div>
    </footer>
  );
}
