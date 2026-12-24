import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { maxPoints } from "../factors.js";
import { useGrow } from "../grow.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import CityBackdrop from "../city/CityBackdrop.jsx";
import MapView, { preloadMap, scrollToMap } from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import BetterSpots, { betterSquares } from "../components/BetterSpots.jsx";
import Examples from "../components/Examples.jsx";
import Histogram from "../components/Histogram.jsx";
import Link from "../components/Link.jsx";
import Reasons from "../components/Reasons.jsx";
import Sources from "../components/Sources.jsx";
import Stories, { MissingPoints } from "../components/Stories.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

export default function CheckScreen({ params, types }) {
  const type = params.type || "cafe";
  const [address, setAddress] = useState(params.address);
  const [point, setPoint] = useState(() => readPoint(params.point));
  const [chosen, setChosen] = useState(type);
  const [focus, setFocus] = useState(null);
  const [factor, setFactor] = useState(null);      // the story someone tapped

  useEffect(preloadMap, []);
  useEffect(() => {
    setAddress(params.address);
    setPoint(readPoint(params.point));
    setChosen(type);
    setFocus(null);
    setFactor(null);
  }, [params.address, params.point, type]);

  const key = `${params.address}|${params.point || ""}|${type}`;
  const score = useLoad(() => api.score(params.address, type, readPoint(params.point)), key);
  const heat = useLoad(() => api.heatmap(params.address, type, readPoint(params.point)), key);
  const r = score.data;
  const max = maxPoints(types, type);
  const result = useGrow(r ? `check|${key}` : null, r?.score);

  function submit(e) {
    e.preventDefault();
    if (address.trim()) navigate("check", { address: address.trim(), point: pointParam(point), type: chosen });
  }

  return (
    <main className="tool sky">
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
        {score.loading && <Skeleton />}
        {score.error && <ErrorBlock error={score.error} onRetry={score.retry} />}
        {score.error && <Examples to="check" params={{ type }} pick={[0, 3, 4]} />}
        {r && (
          <div className="result" key={key} ref={result}>
            <header className="score-head">
              <div className="score">
                <strong className="score-number" data-to={r.score}>{r.score}</strong>
                <p><b>{S.score.points}</b>{S.score.higherThan(r.percentile, S.aType[r.type])}</p>
              </div>
              <Histogram bins={r.distribution} score={r.score} />
              <p className="score-context">{S.score.context}</p>
              {r.reliability_note && <p className="score-note">{S.score.reliabilityNote(r.reliability_note)}</p>}
            </header>
            <div className="panel-body">
              <h2>{S.score.builtFrom}</h2>
              <MissingPoints result={r} max={max} />
              <p className="muted">{S.score.tapHint}</p>
              <Stories result={r} max={max} picked={factor} onPick={(f) => { setFactor(f); if (f) scrollToMap(); }} />
              <Reasons reasons={r.reasons} />
              <BetterSpots heat={heat.data} onShow={(s) => { setFocus(s); scrollToMap(); }} />
            </div>
            <section className="offer">
              <Tower points={r.points} score={r.score} />
              <div>
                <h2>{S.report.offerTitle}</h2>
                <p>{S.report.offerText}</p>
                <Link className="button" to="report" params={{ address: params.address, point: params.point, type }}>{S.report.open}</Link>
              </div>
            </section>
          </div>
        )}
        <Sources disclaimer={r?.disclaimer} />
      </aside>

      <div className={r ? "map-area" : "map-area no-map"}>
        {score.error && <CityBackdrop type={type} />}
        {r && (
          <MapView
            label={S.legend.title}
            center={{ lat: r.lat, lon: r.lon }}
            points={r.points}
            factor={factor}
            places={r.places}
            type={type}
            squares={betterSquares(heat.data)}
            focus={focus}
            back
          />
        )}
      </div>
    </main>
  );
}
