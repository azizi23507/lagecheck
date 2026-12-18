import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import MapView from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import FitScale from "../components/FitScale.jsx";
import Sources from "../components/Sources.jsx";
import { ErrorBlock, Skeleton, StartBlock } from "../components/StateBlock.jsx";
import { keepUnits, percent } from "../format.js";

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
  const usesList = uses.data || [{ value: "none", label: "None" }];
  const useLabel = usesList.find((u) => u.value === use)?.label || use;

  function submit(e) {
    e.preventDefault();
    if (address.trim()) navigate("match", { address: address.trim(), point: pointParam(point), previous_use: previous });
  }

  return (
    <main className="screen wide">
      <h1 className="visually-hidden">{S.modes.match}</h1>
      <div className="map-area">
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
        <MapView
          label={S.legend.title}
          pins={m ? [{ lat: m.lat, lon: m.lon, title: m.address }] : []}
          places={m ? m.places : null}
          competitors={false}
          rings={m ? { lat: m.lat, lon: m.lon } : null}
        />
      </div>

      <aside className="panel" aria-live="polite">
        {unavailable && !key && <ErrorBlock error={uses.error} onRetry={uses.retry} />}
        {!params.address && !unavailable && (
          <StartBlock
            title={S.start.matchTitle}
            text={S.start.matchText}
            onExample={(a) => navigate("match", { address: a, previous_use: previous })}
          />
        )}
        {match.loading && <Skeleton />}
        {match.error && <ErrorBlock error={match.error} onRetry={match.retry} />}
        {m && (
          <div className="result" key={key}>
            <header className="result-head">
              <h2>{m.address}</h2>
              <p className="muted">{S.match.previousUse(useLabel)}</p>
            </header>
            <dl className="building">
              <dt>{S.match.building}</dt>
              <dd>{S.match.buildingText(m.building)}</dd>
            </dl>

            <h3>{S.match.rankingTitle}</h3>
            <p className="muted">{S.match.rankingNote}</p>
            <table className="ranking">
              <thead>
                <tr>
                  <th scope="col">{S.match.col.type}</th>
                  <th scope="col" className="num">{S.match.col.chance}</th>
                  <th scope="col" className="num">{S.match.col.vsAverage}</th>
                  <th scope="col">{S.match.col.fit}</th>
                  <th scope="col" className="num">{S.match.col.areaScore}</th>
                  <th scope="col">{S.match.col.reasons}</th>
                </tr>
              </thead>
              <tbody>
                {m.ranking.map((row) => (
                  <tr key={row.type}>
                    <th scope="row">{row.label}</th>
                    <td className="num" data-label={S.match.col.chance}>{percent(row.chance)}</td>
                    <td className="num" data-label={S.match.col.vsAverage}>{row.vs_average.toFixed(1)}×</td>
                    <td data-label={S.match.col.fit}><FitScale fit={row.fit} /></td>
                    <td className="num" data-label={S.match.col.areaScore}>{row.area_score}</td>
                    <td className="reasons-cell">{row.reasons.length ? keepUnits(row.reasons.join("; ")) : S.match.noReasons}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3>{S.match.rareTitle}</h3>
            <p className="muted">{S.match.rareNote}</p>
            <table className="rare">
              <thead>
                <tr>
                  <th scope="col">{S.match.rareCol.type}</th>
                  <th scope="col" className="num">{S.match.rareCol.areaScore}</th>
                </tr>
              </thead>
              <tbody>
                {m.rare.map((row) => (
                  <tr key={row.type}>
                    <th scope="row">{row.label}</th>
                    <td className="num">{row.area_score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Sources disclaimer={m?.disclaimer} />
      </aside>
    </main>
  );
}
