import { useState } from "react";
import S, { PLURALS } from "../strings.js";
import { api } from "../api.js";
import { CITIES, useCity } from "../cities.js";
import { LOCALE } from "../lang.js";
import { listingText } from "../listing.js";
import { maxPoints } from "../factors.js";
import { keepUnits, percent, streetOf } from "../format.js";
import { readPoint, useLoad } from "../url.js";
import MapView from "../map/MapView.jsx";
import BetterSpots from "../components/BetterSpots.jsx";
import Link from "../components/Link.jsx";
import Logo from "../components/Logo.jsx";
import Ranking from "../components/Ranking.jsx";
import Reasons from "../components/Reasons.jsx";
import Shopfront from "../components/Shopfront.jsx";
import Sources from "../components/Sources.jsx";
import Stories, { MissingPoints } from "../components/Stories.jsx";
import Tower from "../components/Tower.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

const MAX_COMPETITORS = 12;
const place = (params) => readPoint(params.point);

function SheetHead({ title }) {
  const today = new Date().toLocaleDateString(LOCALE, { day: "numeric", month: "long", year: "numeric" });
  return (
    <header className="sheet-head">
      <Logo />
      <p>{title}<br />{S.report.printed(today)}</p>
    </header>
  );
}

// The map is drawn once and kept as a picture, because a live 3D map does not print reliably.
function MapPicture({ address, ...map }) {
  const [image, setImage] = useState(null);
  return (
    <figure className="report-map">
      <div className="report-map-live"><MapView still legend={false} label={S.report.mapAlt(address)} onImage={setImage} {...map} /></div>
      {image && <img className="report-map-image" src={image} alt={S.report.mapAlt(address)} />}
    </figure>
  );
}

function FounderReport({ params, types, r }) {
  const type = r.type;
  const max = maxPoints(types, type);
  const c = CITIES[r.city];
  const key = `${c.id}|${params.address}|${params.point || ""}|${type}`;
  const heat = useLoad(() => api.heatmap(params.address, type, c.id, place(params)), key).data;
  const match = useLoad(() => api.match(params.address, "none", c.id, place(params)), key).data;
  const competitors = r.places.filter((p) => p.kind === "competitor").sort((a, b) => a.distance_m - b.distance_m);
  return (
    <>
      <article className="sheet cover sky">
        <SheetHead title={S.report.title} />
        <h1>{S.report.headline(r.label, streetOf(r.address))}</h1>
        <p className="cover-address">{r.address}</p>
        <div className="cover-score">
          <div>
            <strong className="score-number">{r.score}</strong>
            <p><b>{S.score.points}</b><br />{S.score.higherThan(r.percentile, S.aType[type], c)}</p>
            <p>{S.score.context(c)}</p>
            {r.reliability_note && <p>{S.score.reliabilityNote(r.reliability_note)}</p>}
          </div>
          <div className="rise" style={{ "--s": r.score }}><Tower points={r.points} score={r.score} /></div>
        </div>
        <MapPicture address={r.address} center={{ lat: r.lat, lon: r.lon }} points={r.points} places={r.places} type={type} />
      </article>
      <article className="sheet">
        <h2>{S.report.factors}</h2>
        <MissingPoints result={r} max={max} />
        <Stories result={r} max={max} />
        <Reasons reasons={r.reasons} />
        <div className="sheet-columns">
          <section>
            <h2>{S.report.competitors}</h2>
            {competitors.length === 0 ? <p>{S.report.noCompetitors}</p> : (
              <ul className="sheet-list">
                {competitors.slice(0, MAX_COMPETITORS).map((c, i) => <li key={i}><span>{c.name || S.report.noName}</span><b>{c.distance_m} m</b></li>)}
                {competitors.length > MAX_COMPETITORS && <li>{S.report.moreCompetitors(competitors.length - MAX_COMPETITORS)}</li>}
              </ul>
            )}
          </section>
          <div>
            <BetterSpots heat={heat} />
            {match && (
              <section>
                <h2>{S.report.others}</h2>
                <ul className="sheet-list">
                  {match.ranking.filter((x) => x.type !== type).slice(0, 5).map((x) => <li key={x.type}><span>{x.label}</span><b>{percent(x.chance)}</b></li>)}
                </ul>
                <p className="muted">{S.report.othersNote}</p>
              </section>
            )}
          </div>
        </div>
        <h2>{S.report.evidence}</h2>
        <p>{S.report.evidenceText(c)}</p>
        <Sources disclaimer={r.disclaimer} links={false} />
      </article>
    </>
  );
}

function ShopReport({ m }) {
  const uses = useLoad(() => api.previousUses(), "uses").data || [];
  const best = m.ranking[0];
  const useLabel = uses.find((u) => u.value === m.previous_use)?.label || m.previous_use;
  return (
    <>
      <article className="sheet cover sun">
        <SheetHead title={S.report.shopTitle} />
        <h1>{S.report.shopHeadline(streetOf(m.address))}</h1>
        <p className="cover-address">{m.address}</p>
        <p className="cover-meaning"><b>{S.match.ofHundred(PLURALS[best.type], Math.round(best.chance * 100))}</b> {S.match.context}</p>
        <div className="cover-shop">
          <ol>
            {m.ranking.slice(0, 3).map((r) => <li key={r.type}><strong>{percent(r.chance)}</strong><span>{r.label}</span></li>)}
          </ol>
          <Shopfront type={best.type} label={best.label} />
        </div>
        <MapPicture address={m.address} center={{ lat: m.lat, lon: m.lon }} sign={S.match.forRent} places={m.places} competitors={false} />
      </article>
      <article className="sheet">
        <h2>{S.match.rankingTitle}</h2>
        <Ranking rows={m.ranking} />
        <h2>{S.match.listingTitle}</h2>
        <p className="listing">{listingText(m)}</p>
        <div className="sheet-columns">
          <section>
            <h2>{S.match.building}</h2>
            <p>{keepUnits(S.match.buildingText(m.building))}. {S.match.previousUse(useLabel)}.</p>
          </section>
          <section>
            <h2>{S.report.evidence}</h2>
            <p>{S.report.shopEvidenceText(CITIES[m.city])}</p>
          </section>
        </div>
        <Sources disclaimer={m.disclaimer} links={false} />
      </article>
    </>
  );
}

// Print layout (A4, two pages) of a score (type=...) or of an empty shop (previous_use=...).
export default function ReportView({ params, types }) {
  const shop = Boolean(params.previous_use);
  const type = params.type || "cafe";
  const city = useCity().id;
  const key = params.address ? `${city}|${params.address}|${params.point || ""}|${params.previous_use || type}` : null;
  const load = useLoad(() => (shop
    ? api.match(params.address, params.previous_use, city, place(params))
    : api.score(params.address, type, city, place(params))), key);
  const back = { address: params.address, point: params.point, ...(shop ? { previous_use: params.previous_use } : { type }) };

  // a link without an address: say where a report comes from
  if (!key) {
    return (
      <main className="report-page">
        <div className="sheet report-empty">
          <h1>{S.report.emptyTitle}</h1>
          <p className="lead">{S.report.emptyText}</p>
          <p className="report-ways">
            <Link className="button" to="check">{S.modes.check}</Link>
            <Link className="button" to="match">{S.modes.match}</Link>
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="report-page">
      <div className="report-actions">
        <Link to={shop ? "match" : "check"} params={back}>{S.report.back}</Link>
        <button type="button" className="primary" onClick={() => window.print()} disabled={!load.data}>{S.report.print}</button>
      </div>
      {load.loading && <div className="sheet"><Skeleton /></div>}
      {load.error && <ErrorBlock error={load.error} onRetry={load.retry} />}
      {load.data && (shop ? <ShopReport m={load.data} /> : <FounderReport params={params} types={types} r={load.data} />)}
    </main>
  );
}
