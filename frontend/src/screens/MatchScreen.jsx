import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { keepUnits, number, percent } from "../format.js";
import { listingText } from "../listing.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import MapView from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import FitScale from "../components/FitScale.jsx";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import Shopfront from "../components/Shopfront.jsx";
import Sources from "../components/Sources.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

const AVERAGE = 1 / 18;      // the chance of each type if all 18 were equally likely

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

function Result({ m, useLabel, params }) {
  const [type, setType] = useState(m.ranking[0].type);
  const row = m.ranking.find((r) => r.type === type);
  const max = m.ranking[0].chance;
  const listing = listingText(m);
  return (
    <div className="result">
      <div className="front-stage"><Shopfront type={type} label={row.label} /></div>
      <div className="panel-body">
        <h2>{S.match.chance(row.label, percent(row.chance))}</h2>
        <p className="match-facts"><FitScale fit={row.fit} /> {S.match.times(number(row.vs_average, 1))} {S.match.areaScore(row.area_score)}</p>
        <ul className="why">
          {row.reasons.length ? row.reasons.map((x) => <li key={x}>{keepUnits(x)}</li>) : <li>{S.match.noReasons}</li>}
        </ul>

        <h2>{S.match.rankingTitle}</h2>
        <p className="muted">{S.match.rankingNote}</p>
        <ol className="rank" style={{ "--average": `${(AVERAGE / max) * 100}%` }}>
          {m.ranking.map((r) => (
            <li key={r.type}>
              <button type="button" aria-pressed={r.type === type} onClick={() => setType(r.type)}>
                <PlaceIcon type={r.type} />
                <span className="rank-name">{r.label}</span>
                <span className="rank-bar"><i style={{ width: `${(r.chance / max) * 100}%` }} /></span>
                <span className="rank-chance">{percent(r.chance)}</span>
              </button>
            </li>
          ))}
        </ol>

        <h2>{S.match.rareTitle}</h2>
        <p className="muted">{S.match.rareNote}</p>
        <ul className="rare">
          {m.rare.map((r) => <li key={r.type}><PlaceIcon type={r.type} /><span>{r.label}</span><b>{r.area_score}</b></li>)}
        </ul>

        <h2>{S.match.building}</h2>
        <p>{keepUnits(S.match.buildingText(m.building))}. {S.match.previousUse(useLabel)}.</p>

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
  const use = params.previous_use || "none";
  const [address, setAddress] = useState(params.address || "");
  const [point, setPoint] = useState(() => readPoint(params.point));
  const [previous, setPrevious] = useState(use);

  useEffect(() => {
    setAddress(params.address || "");
    setPoint(readPoint(params.point));
    setPrevious(params.previous_use || "none");
  }, [params.address, params.point, params.previous_use]);

  const uses = useLoad(() => api.previousUses(), "uses");
  const key = params.address ? `${params.address}|${params.point || ""}|${use}` : null;
  const match = useLoad(() => api.match(params.address, use, readPoint(params.point)), key);
  const m = match.data;
  const unavailable = uses.error?.kind === "unavailable";
  const usesList = uses.data || [{ value: "none", label: S.form.noPreviousUse }];
  const useLabel = usesList.find((u) => u.value === use)?.label || use;

  function submit(e) {
    e.preventDefault();
    if (address.trim()) navigate("match", { address: address.trim(), point: pointParam(point), previous_use: previous });
  }

  const form = (
    <form className="search" onSubmit={submit}>
      <AddressInput id="address" label={S.form.address} value={address}
        onChange={(text, p) => { setAddress(text); setPoint(p); }} />
      <div className="search-row">
        <div className="field">
          <label htmlFor="previous-use">{S.form.previousUse}</label>
          <select id="previous-use" value={previous} onChange={(e) => setPrevious(e.target.value)} disabled={unavailable}>
            {usesList.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
          </select>
        </div>
        <button type="submit" className="primary" disabled={unavailable}>{S.form.matchButton}</button>
      </div>
    </form>
  );

  if (!key) {
    return (
      <main className="start-match">
        <section className="sun start">
          <div>
            <h1>{S.start.matchTitle}</h1>
            <p className="lead">{S.start.matchText}</p>
            {form}
            <p className="examples">
              {S.start.tryExample}{" "}
              {S.examples.slice(0, 3).map((a) => (
                <Link key={a} to="match" params={{ address: a, previous_use: previous }}>{S.exampleShort(a)}</Link>
              ))}
            </p>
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
        {m && <Result key={key} m={m} useLabel={useLabel} params={params} />}
        <Sources disclaimer={m?.disclaimer} />
      </aside>
      <div className={m ? "map-area" : "map-area no-map"}>
        {match.error && <Shopfront floors={3} />}
        {m && <MapView label={S.legend.title} centre={{ lat: m.lat, lon: m.lon }} sign={S.match.toLet} places={m.places} competitors={false} />}
      </div>
    </main>
  );
}
