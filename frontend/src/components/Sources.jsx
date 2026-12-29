import S from "../strings.js";
import { useCity } from "../cities.js";
import Link from "./Link.jsx";
import RateLink from "./RateLink.jsx";

// Always visible with a result: data sources, map date and the disclaimer.
// links = false: for the printed report, where the map is a picture and needs its credit here.
export default function Sources({ disclaimer, links = true }) {
  const c = useCity();
  return (
    <footer className="sources">
      {links && disclaimer && <p className="rate">{S.rate.ask} <RateLink /></p>}
      <p>{disclaimer || S.sources.disclaimer} {S.sources.osm}. {S.sources.zensus}. {S.sources.mapDate(c)}.{!links && ` ${S.sources.tiles}.`}</p>
      {links && <p><Link to="how">{S.modes.how}</Link> <Link to="legal">{S.modes.legal}</Link></p>}
    </footer>
  );
}
