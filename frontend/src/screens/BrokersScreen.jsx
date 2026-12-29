import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { CITIES, short, useCity } from "../cities.js";
import { number, percent } from "../format.js";
import { EXAMPLES, MAX_SHOPS, readShops, saveShops } from "../shops.js";
import { pointParam, readPoint, useLoad } from "../url.js";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import PlaceInput from "../components/PlaceInput.jsx";
import Shopfront from "../components/Shopfront.jsx";
import StreetLink from "../components/StreetLink.jsx";
import { ErrorBlock } from "../components/StateBlock.jsx";

const keyOf = (s) => `${s.city}|${s.address}|${s.point}|${s.use}`;

// Loads the ranking of every shop, one after another, so a long list does not flood the server.
function useRankings(shops) {
  const [done, setDone] = useState({});       // key -> { data } or { error }
  const next = shops.find((s) => !done[keyOf(s)]);
  const key = next && keyOf(next);
  useEffect(() => {
    if (!key) return undefined;
    let live = true;
    const save = (value) => live && setDone((d) => ({ ...d, [key]: value }));
    api.match(next.address, next.use, next.city, readPoint(next.point)).then((data) => save({ data }), (error) => save({ error }));
    return () => { live = false; };
  }, [key]);
  const retry = (k) => setDone(({ [k]: _, ...rest }) => rest);
  return [done, retry];
}

// A table for Excel: semicolons and a byte order mark, so umlauts survive.
function download(rows) {
  const cell = (v) => {
    const text = String(v);
    return `"${(/^[=+@-]/.test(text) ? "'" + text : text).replaceAll('"', '""')}"`;     // no formulas
  };
  const url = URL.createObjectURL(new Blob(["\ufeff" + rows.map((r) => r.map(cell).join(";")).join("\r\n")], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "lagecheck.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function BrokersScreen() {
  const [own, setOwn] = useState(readShops);       // null: nothing added yet, the example is shown
  const c = useCity();
  const shops = own || EXAMPLES[c.id];
  const cities = new Set(shops.map((s) => s.city));
  const [rankings, retry] = useRankings(shops);
  const [place, setPlace] = useState({ city: c.id, text: "", point: null });
  const [use, setUse] = useState("none");
  const uses = useLoad(() => api.previousUses(), "uses").data || [{ value: "none", label: S.form.noPreviousUse }];
  const heading = useRef(null);
  const full = own && own.length >= MAX_SHOPS;

  function change(list) {
    setOwn(list);
    saveShops(list);
  }
  function add(e) {
    e.preventDefault();
    if (!place.text.trim() || full) return;
    const shop = { address: place.text.trim(), point: pointParam(place.point), use, city: place.city };
    change([shop, ...(own || []).filter((s) => keyOf(s) !== keyOf(shop))]);
    setPlace({ ...place, text: "", point: null });
    setUse("none");
  }
  function remove(shop) {
    change((own || []).filter((s) => s !== shop));
    heading.current.focus();         // the button is gone
  }

  const ready = shops.map((s) => rankings[keyOf(s)]?.data).filter(Boolean);
  const table = () => download([
    [S.form.address, S.form.previousUse, ...[1, 2, 3].flatMap((n) => [`${n}. ${S.match.col.type}`, S.match.col.chance, S.match.col.areaScore])],
    ...ready.map((m) => [m.address, uses.find((u) => u.value === m.previous_use)?.label || m.previous_use,
      ...m.ranking.slice(0, 3).flatMap((r) => [r.label, percent(r.chance), number(r.area_score)])]),
  ]);

  return (
    <main className="brokers sun">
      <h1 tabIndex={-1} ref={heading}>{S.brokers.title}</h1>
      <p className="lead">{own ? S.brokers.own(own.length, MAX_SHOPS) : S.brokers.example}</p>
      <form className="search" onSubmit={add} aria-label={S.brokers.add}>
        <PlaceInput value={place} onChange={setPlace} live />
        <div className="field">
          <label htmlFor="previous-use">{S.form.previousUse}</label>
          <select id="previous-use" value={use} onChange={(e) => setUse(e.target.value)}>
            {uses.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
          </select>
        </div>
        <button type="submit" className="primary" disabled={full}>{S.brokers.addButton}</button>
      </form>
      {full && <p role="status">{S.brokers.full(MAX_SHOPS)}</p>}

      {shops.length === 0 && <p className="street-empty">{S.brokers.empty}</p>}
      <ul className="street">
        {shops.map((s) => {
          const { data: m, error } = rankings[keyOf(s)] || {};
          return (
            <li key={keyOf(s)}>
              <div className="street-text">
                <h2>{short(m?.address || s.address)}</h2>
                {cities.size > 1 && <p>{CITIES[s.city].name}</p>}
                {error && <ErrorBlock error={error} onRetry={() => retry(keyOf(s))} />}
                {!m && !error && <p className="muted" role="status">{S.states.loading}</p>}
                {m && (
                  <ol>
                    {m.ranking.slice(0, 3).map((r) => (
                      <li key={r.type}><PlaceIcon type={r.type} /><span>{r.label}</span><b>{percent(r.chance)}</b></li>
                    ))}
                  </ol>
                )}
                {m && <p><StreetLink className="street-link" address={m.address} /></p>}
              </div>
              <Shopfront type={m?.ranking[0].type} label={m?.ranking[0].label} />
              <div className="ground">
                {m && <Link className="button light" to="match" params={{ address: s.address, point: s.point, previous_use: s.use, city: s.city }}
                  aria-label={`${S.brokers.open}: ${short(s.address)}`}>{S.brokers.open}</Link>}
                {own && <button type="button" className="link" aria-label={S.brokers.remove(s.address)} onClick={() => remove(s)}>{S.brokers.removeShort}</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <section className="broker-more">
        <div>
          <h2>{S.brokers.plans}</h2>
          <p>{S.brokers.plansText}</p>
          <p><Link to="pricing">{S.brokers.plansLink}</Link></p>
        </div>
        <p className="broker-buttons">
          <button type="button" className="secondary" onClick={table} disabled={!ready.length}>{S.brokers.csv}</button>
          {own && <button type="button" className="secondary" onClick={() => { change(null); heading.current.focus(); }}>{S.brokers.reset}</button>}
        </p>
      </section>
      <Footer />
    </main>
  );
}
