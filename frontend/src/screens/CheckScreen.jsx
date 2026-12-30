import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { CITIES, useCity } from "../cities.js";
import { maxPoints } from "../factors.js";
import { useGrow } from "../grow.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import CityBackdrop from "../city/CityBackdrop.jsx";
import MapView, { preloadMap, scrollToMap } from "../map/MapView.jsx";
import BetterSpots, { betterSquares } from "../components/BetterSpots.jsx";
import ExampleTowers from "../components/ExampleTowers.jsx";
import Examples from "../components/Examples.jsx";
import Footer from "../components/Footer.jsx";
import Histogram from "../components/Histogram.jsx";
import Link from "../components/Link.jsx";
import PlaceInput from "../components/PlaceInput.jsx";
import RateBox from "../components/RateBox.jsx";
import Reasons from "../components/Reasons.jsx";
import ResultActions from "../components/ResultActions.jsx";
import Sources from "../components/Sources.jsx";
import Stories, { MissingPoints } from "../components/Stories.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";
import { ErrorBlock, Skeleton } from "../components/StateBlock.jsx";

export default function CheckScreen({ params, types }) {
  const c = useCity();
  const type = params.type || "cafe";
  const asked = () => ({ city: c.id, text: params.address || "", point: readPoint(params.point) });
  const [place, setPlace] = useState(asked);
  const [chosen, setChosen] = useState(type);
  const [focus, setFocus] = useState(null);
  const [factor, setFactor] = useState(null);      // the story someone tapped

  useEffect(preloadMap, []);
  useEffect(() => {
    setPlace(asked());
    setFocus(null);
    setFactor(null);
  }, [params.address, params.point, type, c.id]);
  useEffect(() => setChosen(type), [params.address, params.point, type]);     // a new city keeps the chosen type

  const key = params.address ? `${c.id}|${params.address}|${params.point || ""}|${type}` : null;
  const score = useLoad(() => api.score(params.address, type, c.id, readPoint(params.point)), key);
  const heat = useLoad(() => api.heatmap(params.address, type, c.id, readPoint(params.point)), key);
  const r = score.data;
  const max = maxPoints(types, type);
  const result = useGrow(r ? `check|${key}` : null, r?.score);

  function submit(e) {
    e.preventDefault();
    const address = place.text.trim();
    if (address) navigate("check", { address, point: pointParam(place.point), type: chosen, city: place.city });
  }

  const form = (
    <form className="search" onSubmit={submit}>
      <PlaceInput value={place} onChange={setPlace} live={!key} />
      <TypeSelect id="type" types={types} value={chosen} onChange={setChosen} />
      <button type="submit" className="primary">{S.form.checkButton}</button>
    </form>
  );

  if (!key) {
    return (
      <main>
        <section className="sky start start-check">
          <div>
            <h1>{S.start.checkTitle(S.aType[chosen])}</h1>
            <p className="lead">{S.start.checkText(c)}</p>
            {form}
          </div>
          <ExampleTowers type={chosen} />
        </section>
        <Footer />
      </main>
    );
  }

  return (
    <main className="tool sky">
      <h1 className="visually-hidden">{S.modes.check}</h1>
      {form}

      <aside id="result" className="panel" tabIndex={0} aria-label={S.result} aria-live="polite">
        {score.loading && <Skeleton />}
        {score.error && <ErrorBlock error={score.error} onRetry={score.retry} />}
        {score.error && <Examples to="check" params={{ type }} pick={[0, 3, 4]} />}
        {r && (
          <div className="result" key={key} ref={result}>
            <header className="score-head">
              <div className="score">
                <strong className="score-number" data-to={r.score}>{r.score}</strong>
                <p><b>{S.score.points}</b>{S.score.higherThan(r.percentile, S.aType[r.type], CITIES[r.city])}</p>
              </div>
              <Histogram bins={r.distribution} score={r.score} c={CITIES[r.city]} />
              <p className="score-context">{S.score.context(CITIES[r.city])}</p>
              {r.reliability_note && <p className="score-note">{S.score.reliabilityNote(r.reliability_note)}</p>}
              <ResultActions />
            </header>
            <div className="panel-body">
              <h2>{S.score.builtFrom}</h2>
              <MissingPoints result={r} max={max} />
              <p className="muted">{S.score.tapHint}</p>
              <Stories result={r} max={max} picked={factor} onPick={(f) => { setFactor(f); if (f) scrollToMap(); }} />
              <Reasons reasons={r.reasons} />
              <BetterSpots heat={heat.data} picked={focus} onShow={(s) => { setFocus(s); scrollToMap(); }} />
            </div>
            <section className="offer">
              <Tower points={r.points} score={r.score} />
              <div>
                <h2>{S.report.offerTitle}</h2>
                <p>{S.report.offerText}</p>
                <Link className="button" to="report" params={{ address: params.address, point: params.point, type }}>{S.report.open}</Link>
              </div>
            </section>
            <RateBox />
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
            address={r.address}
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
