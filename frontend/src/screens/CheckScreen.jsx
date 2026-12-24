import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import MapView, { scrollToMap } from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import TypeSelect from "../components/TypeSelect.jsx";
import ScoreBlock from "../components/ScoreBlock.jsx";
import Reasons from "../components/Reasons.jsx";
import Counts from "../components/Counts.jsx";
import BetterSpots, { betterSquares } from "../components/BetterSpots.jsx";
import Sources from "../components/Sources.jsx";
import { ErrorBlock, Skeleton, StartBlock } from "../components/StateBlock.jsx";

export default function CheckScreen({ params, types }) {
  const type = params.type || "cafe";
  const [address, setAddress] = useState(params.address || "");
  const [point, setPoint] = useState(() => readPoint(params.point));
  const [chosen, setChosen] = useState(type);
  const [focus, setFocus] = useState(null);

  useEffect(() => {
    setAddress(params.address || "");
    setPoint(readPoint(params.point));
    setChosen(params.type || "cafe");
    setFocus(null);
  }, [params.address, params.point, params.type]);

  const key = params.address ? `${params.address}|${params.point || ""}|${type}` : null;
  const score = useLoad(() => api.score(params.address, type, readPoint(params.point)), key);
  const heat = useLoad(() => api.heatmap(params.address, type, readPoint(params.point)), key);
  const r = score.data;

  function submit(e) {
    e.preventDefault();
    if (address.trim()) navigate("check", { address: address.trim(), point: pointParam(point), type: chosen });
  }

  return (
    <main className="screen">
      <h1 className="visually-hidden">{S.modes.check}</h1>
      <form className="search" onSubmit={submit}>
        <AddressInput id="address" label={S.form.address} value={address}
          onChange={(text, p) => { setAddress(text); setPoint(p); }} />
        <div className="search-row">
          <TypeSelect id="type" types={types} value={chosen} onChange={setChosen} />
          <button type="submit" className="primary">{S.form.checkButton}</button>
        </div>
      </form>

      <aside id="result" className="panel" tabIndex={0} aria-label={S.result} aria-live="polite">
        {!params.address && (
          <StartBlock
            title={S.start.checkTitle}
            text={S.start.checkText}
            onExample={(a) => navigate("check", { address: a, type: chosen })}
          />
        )}
        {score.loading && <Skeleton />}
        {score.error && <ErrorBlock error={score.error} onRetry={score.retry} />}
        {r && (
          <div className="result" key={key}>
            <header className="result-head">
              <h2>{r.address}</h2>
              <p className="muted">{r.label}</p>
              <button type="button" className="link phone-only" onClick={scrollToMap}>{S.better.show}</button>
            </header>
            <ScoreBlock result={r} />
            <Reasons reasons={r.reasons} />
            <Counts result={r} />
            <BetterSpots heat={heat.data} onShow={(s) => { setFocus(s); scrollToMap(); }} />
            <p>
              <button type="button" className="secondary" onClick={() => navigate("report", { address: params.address, point: params.point, type })}>
                {S.report.open}
              </button>
            </p>
          </div>
        )}
        <Sources disclaimer={r?.disclaimer} />
      </aside>

      <div className="map-area">
        <MapView
          label={S.legend.title}
          pins={r ? [{ lat: r.lat, lon: r.lon, title: r.address }] : []}
          places={r ? r.places : null}
          type={type}
          rings={r ? { lat: r.lat, lon: r.lon } : null}
          squares={r ? betterSquares(heat.data) : []}
          focus={focus}
        />
      </div>
    </main>
  );
}
