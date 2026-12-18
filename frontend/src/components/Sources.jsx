import S from "../strings.js";

// Always visible: data sources, map date and the disclaimer.
export default function Sources({ disclaimer }) {
  return (
    <footer className="sources">
      <p>{S.sources.osm}. {S.sources.zensus}. {S.sources.mapDate}.</p>
      <p>{disclaimer || S.sources.disclaimer}</p>
    </footer>
  );
}
