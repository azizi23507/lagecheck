import { useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { LOCALE } from "../lang.js";
import { navigate, readPoint, useLoad } from "../url.js";
import MapView from "../map/MapView.jsx";
import ScoreBlock from "../components/ScoreBlock.jsx";
import Reasons from "../components/Reasons.jsx";
import Counts from "../components/Counts.jsx";
import Sources from "../components/Sources.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

// Print layout of a result (A4), like the paid PDF report. The map is drawn once and
// kept as an image, because a live WebGL map does not print reliably.
export default function ReportView({ params }) {
  const type = params.type || "cafe";
  const key = params.address ? `${params.address}|${params.point || ""}|${type}` : null;
  const score = useLoad(() => api.score(params.address, type, readPoint(params.point)), key);
  const [image, setImage] = useState(null);
  const r = score.data;
  const today = new Date().toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });

  return (
    <main className="report-page">
      <div className="report-actions">
        <button type="button" className="secondary" onClick={() => navigate("check", { address: params.address, point: params.point, type })}>
          {S.report.back}
        </button>
        <button type="button" className="primary" onClick={() => window.print()} disabled={!r}>
          {S.report.print}
        </button>
      </div>

      <article className="report">
        <header className="report-head">
          <img src="/logo.svg" alt={S.appName} width="141" height="36" />
          <span>{S.report.title}</span>
        </header>
        {score.loading && <Skeleton />}
        {score.error && <ErrorBlock error={score.error} onRetry={score.retry} />}
        {r && (
          <>
            <h1>{r.address}</h1>
            <p className="muted">{r.label}</p>
            <ScoreBlock result={r} />
            <div className="report-grid">
              <figure className="report-map">
                <div className="report-map-live">
                  <MapView
                    still
                    legend={false}
                    label={S.report.mapAlt(r.address)}
                    pins={[{ lat: r.lat, lon: r.lon, title: r.address }]}
                    places={r.places}
                    type={type}
                    rings={{ lat: r.lat, lon: r.lon }}
                    onImage={setImage}
                  />
                </div>
                {image && <img className="report-map-image" src={image} alt={S.report.mapAlt(r.address)} />}
              </figure>
              <Reasons reasons={r.reasons} />
            </div>
            <Counts result={r} />
            <Sources disclaimer={r.disclaimer} />
            <p className="muted printed">{S.report.printed(today)}</p>
          </>
        )}
      </article>
    </main>
  );
}
