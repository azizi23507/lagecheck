import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import S, { PLURALS } from "../strings.js";
import { api } from "../api.js";
import { CITIES, useCity } from "../cities.js";
import { keepUnits, number, percent } from "../format.js";
import { markSeen, wasSeen } from "../grow.js";
import { listingText } from "../listing.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import MapView, { preloadMap } from "../map/MapView.jsx";
import Examples from "../components/Examples.jsx";
import FitScale from "../components/FitScale.jsx";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import PlaceInput from "../components/PlaceInput.jsx";
import Shopfront from "../components/Shopfront.jsx";
import Sources from "../components/Sources.jsx";
import StreetLink from "../components/StreetLink.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

function CopyButton({ text }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2500);
    } catch {
      // not allowed: the text can still be selected
    }
  }
  return (
    <>
      <button type="button" className="secondary" onClick={copy}>{done ? S.match.copied : S.match.copy}</button>
      <span className="visually-hidden" role="status">{done ? S.match.copied : ""}</span>
    </>
  );
}

// id: the key of this result. The first time, the shop above starts empty.
function Result({ id, m, useLabel, params }) {
  const [{ type, was }, setShop] = useState({ type: m.ranking[0].type, was: wasSeen(`match|${id}`) ? null : { type: null } });
  useEffect(() => markSeen(`match|${id}`), [id]);
  const row = m.ranking.find((r) => r.type === type);
  const max = m.ranking[0].chance;
  const average = 1 / m.ranking.length;      // the chance of each type if all were equally likely
  const c = CITIES[m.city];
  const listing = listingText(m);
  // The reasons of the old type close above the tapped row: scroll by the same amount, so the row stays under the finger.
  function pick(button, next) {
    const before = button.getBoundingClientRect().top;
    flushSync(() => setShop((shop) => (shop.type === next ? shop : { type: next, was: { type, label: row.label } })));
    const panel = button.closest(".panel");
    const scroller = getComputedStyle(panel).overflowY === "visible" ? window : panel;
    scroller.scrollBy({ top: button.getBoundingClientRect().top - before, behavior: "instant" });
  }
  return (
    <div className="result">
      <header className="match-head">
        <div>
          <h2>{row.label}</h2>
          <strong className="chance-number">{percent(row.chance)}</strong>
        </div>
        <Shopfront key={type} type={type} label={row.label} was={was} />
        <p className="match-meaning">{S.match.ofHundred(PLURALS[type], Math.round(row.chance * 100))}</p>
        <p className="score-context">{S.match.context}</p>
      </header>
      <div className="panel-body">
        <h2>{S.match.rankingTitle}</h2>
        <p className="muted">{S.match.rankingNote(c)}</p>
        <ol className="rank" style={{ "--average": `${(average / max) * 100}%` }}>
          {m.ranking.map((r) => (
            <li key={r.type} className={r.type === type ? "open" : undefined}>
              <button type="button" aria-expanded={r.type === type} onClick={(e) => pick(e.currentTarget, r.type)}>
                <PlaceIcon type={r.type} />
                <span className="rank-name">{r.label}</span>
                <span className="rank-bar"><i style={{ width: `${(r.chance / max) * 100}%` }} /></span>
                <span className="rank-chance">{percent(r.chance)}</span>
              </button>
              {r.type === type && (
                <div className="rank-why">
                  <p><FitScale fit={r.fit} /> {S.match.times(number(r.vs_average, 1))}</p>
                  <ul>{(r.reasons.length ? r.reasons : [S.match.noReasons]).map((x) => <li key={x}>{keepUnits(x)}</li>)}</ul>
                  <p><Link to="check" params={{ address: params.address, point: params.point, type }}>{S.match.areaScore(S.aType[type], r.area_score)}</Link></p>
                </div>
              )}
            </li>
          ))}
        </ol>

        <h2>{S.match.rareTitle}</h2>
        <p className="muted">{S.match.rareNote(c, m.rare.length)}</p>
        <ul className="rare">
          {m.rare.map((r) => <li key={r.type}><PlaceIcon type={r.type} /><span>{r.label}</span><b>{r.area_score}</b></li>)}
        </ul>

        <h2>{S.match.building}</h2>
        <p>{keepUnits(S.match.buildingText(m.building))}. {S.match.previousUse(useLabel)}.</p>
        <p><StreetLink className="street-link" address={m.address} /></p>

        <h2>{S.match.listingTitle}</h2>
        <p className="listing">{listing}</p>
        <CopyButton text={listing} />
      </div>
      <section className="offer">
        <Shopfront />
        <div>
          <h2>{S.report.shopOfferTitle}</h2>
          <p>{S.report.shopOfferText}</p>
          <Link className="button" to="report" params={{ address: params.address, point: params.point, previous_use: m.previous_use }}>{S.report.open}</Link>
        </div>
      </section>
    </div>
  );
}

export default function MatchScreen({ params }) {
  const c = useCity();
  const use = params.previous_use || "none";
  const asked = () => ({ city: c.id, text: params.address || "", point: readPoint(params.point) });
  const [place, setPlace] = useState(asked);
  const [previous, setPrevious] = useState(use);

  useEffect(preloadMap, []);
  useEffect(() => {
    setPlace(asked());
    setPrevious(use);
  }, [params.address, params.point, params.previous_use, c.id]);

  const uses = useLoad(() => api.previousUses(), "uses");
  const key = params.address ? `${c.id}|${params.address}|${params.point || ""}|${use}` : null;
  const match = useLoad(() => api.match(params.address, use, c.id, readPoint(params.point)), key);
  const m = match.data;
  const unavailable = uses.error?.kind === "unavailable";
  const usesList = uses.data || [{ value: "none", label: S.form.noPreviousUse }];
  const useLabel = usesList.find((u) => u.value === use)?.label || use;

  function submit(e) {
    e.preventDefault();
    const address = place.text.trim();
    if (address) navigate("match", { address, point: pointParam(place.point), previous_use: previous, city: place.city });
  }

  const form = (
    <form className="search" onSubmit={submit}>
      <PlaceInput value={place} onChange={setPlace} live={!key} />
      <div className="field">
        <label htmlFor="previous-use">{S.form.previousUse}</label>
        <select id="previous-use" value={previous} onChange={(e) => setPrevious(e.target.value)} disabled={unavailable}>
          {usesList.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
        </select>
      </div>
      <button type="submit" className="primary" disabled={unavailable}>{S.form.matchButton}</button>
    </form>
  );

  if (!key) {
    return (
      <main>
        <section className="sun start">
          <div>
            <h1>{S.start.matchTitle}</h1>
            <p className="lead">{S.start.matchText}</p>
            {form}
            <Examples to="match" params={{ previous_use: previous }} pick={[0, 1, 2]} />
            {unavailable && <ErrorBlock error={uses.error} onRetry={uses.retry} />}
          </div>
          <Shopfront floors={2} />
        </section>
        <Footer />
      </main>
    );
  }

  return (
    <main className="tool sun">
      <h1 className="visually-hidden">{S.modes.match}</h1>
      {form}
      <aside id="result" className="panel" tabIndex={0} aria-label={S.result} aria-live="polite">
        {match.loading && <Skeleton />}
        {match.error && <ErrorBlock error={match.error} onRetry={match.retry} />}
        {match.error && !unavailable && match.error.kind !== "unavailable" && <Examples to="match" params={{ previous_use: use }} pick={[0, 1, 2]} />}
        {m && <Result key={key} id={key} m={m} useLabel={useLabel} params={params} />}
        <Sources disclaimer={m?.disclaimer} />
      </aside>
      <div className={m ? "map-area" : "map-area no-map"}>
        {match.error && <Shopfront floors={3} />}
        {m && <MapView label={S.legend.title} center={{ lat: m.lat, lon: m.lon }} address={m.address} sign={S.match.forRent} places={m.places} competitors={false} />}
      </div>
    </main>
  );
}
