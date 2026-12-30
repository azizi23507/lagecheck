import S from "../strings.js";
import { scrollToMap } from "../map/MapView.jsx";
import CopyButton from "./CopyButton.jsx";

// Under the score: the way to the map (only on phones, where it is further down the page) and the link of this result.
export default function ResultActions() {
  return (
    <div className="result-actions">
      <button type="button" className="primary to-map" onClick={scrollToMap}>{S.toMap}</button>
      <CopyButton className="link" text={() => window.location.href} label={S.link.copy} done={S.link.copied} />
    </div>
  );
}
