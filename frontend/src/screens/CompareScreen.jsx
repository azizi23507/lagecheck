import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { CITIES, short, useCity } from "../cities.js";
import { CLOSE, number, streetOf } from "../format.js";
import { TOP_DOWN, maxPoints } from "../factors.js";
import { useGrow } from "../grow.js";
import { navigate, pointParam, readPoint, switchCity, useLoad } from "../url.js";
import MapView, { preloadMap, scrollToMap } from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import CitySelect from "../components/CitySelect.jsx";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import RateBox from "../components/RateBox.jsx";
import ResultActions from "../components/ResultActions.jsx";
import Sources from "../components/Sources.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";
import { CloseIcon, PlusIcon } from "../components/Icons.jsx";
import { ErrorBlock } from "../components/StateBlock.jsx";

const LETTERS = ["A", "B", "C"];
const FACTOR_IDS = TOP_DOWN.map((f) => f.id);

// the address fields: {text, point}; point is the {lat, lon} of a picked suggestion
function fromParams(params) {
  const list = [
    { text: params.a || "", point: readPoint(params.pa) },
    { text: params.b || "", point: readPoint(params.pb) },
  ];
  if (params.c) list.push({ text: params.c, point: readPoint(params.pc) });
  return list;
}

// The headline is a fact about the scores, not a recommendation.
function headline(results) {
  const scores = results.map((r) => r.score).sort((a, b) => b - a);
  const near = results.filter((r) => scores[0] - r.score <= CLOSE);
  return near.length === 1
    ? S.compare.ahead(streetOf(near[0].address), scores[0] - scores[1])
    : S.compare.level(near.map((r) => streetOf(r.address)));
}

// For each address that is not close to the best one: the factor where it loses the most points.
function differences(results) {
  const best = results.reduce((a, b) => (b.score > a.score ? b : a));
  return results.filter((r) => best.score - r.score > CLOSE).map((r) => {
    const gap = (f) => best.points[f] - r.points[f];
    const factor = FACTOR_IDS.reduce((a, b) => (gap(b) > gap(a) ? b : a));
    return S.compare.difference({
      letter: LETTERS[results.indexOf(r)], best: LETTERS[results.indexOf(best)], gap: best.score - r.score,
      factor, points: number(r.points[factor], 1), bestPoints: number(best.points[factor], 1),
    });
  });
}

export default function CompareScreen({ params, types }) {
  const c = useCity();
  const type = params.type || "cafe";
  const [city, setCity] = useState(c.id);
  const [addresses, setAddresses] = useState(() => fromParams(params));
  const [chosen, setChosen] = useState(type);
  const [warning, setWarning] = useState("");

  useEffect(preloadMap, []);
  useEffect(() => {
    setCity(c.id);
    setAddresses(fromParams(params));
  }, [params.a, params.b, params.c, params.pa, params.pb, params.pc, params.type, c.id]);
  useEffect(() => setChosen(type), [params.a, params.b, params.c, type]);     // a new city keeps the chosen type

  const asked = [params.a, params.b, params.c].filter(Boolean);
  const points = [params.pa, params.pb, params.pc];
  const key = asked.length >= 2 ? `${c.id}|${asked.join("|")}|${points.join("|")}|${type}` : null;
  const cmp = useLoad(() => api.compare(asked.map((address, i) => ({ address, point: readPoint(points[i]) })), type, c.id), key);
  const results = cmp.data?.results;
  const max = maxPoints(types, type);
  // all towers grow at the same speed: the one that grows longest is ahead
  const skyline = useGrow(results ? `compare|${key}` : null, results && Math.max(...results.map((r) => r.score)));
  // the address that the map shows (A at the start)
  const [active, setActive] = useState(0);
  const shown = results?.[active] || results?.[0];

  // with a result the form folds up, so the towers come first
  const form = useRef(null);
  useEffect(() => {
    setActive(0);
    if (form.current) form.current.open = !key || Boolean(cmp.error);
  }, [key, cmp.error]);

  // another city empties the addresses; without a result the whole page follows
  function changeCity(id) {
    setCity(id);
    setAddresses(fromParams({}));
    if (!key) switchCity(id);
  }

  function setAt(i, text, point) {
    setAddresses((list) => list.map((a, j) => (j === i ? { text, point } : a)));
  }

  function submit(e) {
    e.preventDefault();
    const list = addresses.map((a) => ({ ...a, text: a.text.trim() })).filter((a) => a.text);
    if (list.length < 2) {
      setWarning(S.states.needTwo);
      return;
    }
    setWarning("");
    navigate("compare", {
      a: list[0].text, pa: pointParam(list[0].point),
      b: list[1].text, pb: pointParam(list[1].point),
      c: list[2]?.text, pc: pointParam(list[2]?.point),
      type: chosen,
      city,
    });
  }

  const show = (i) => { setActive(i); scrollToMap(); };

  return (
    <main className="compare">
      <section className="spring compare-top">
        <h1>{results ? headline(results) : S.start.compareTitle}</h1>
        <p className="lead">{key ? S.compare.question(S.aType[type]) : S.start.compareText}</p>
        <details className="compare-form" ref={form}>
          <summary hidden={!key}>{S.compare.change}</summary>
          <form className="search" onSubmit={submit}>
            <div className="compare-what">
              <CitySelect value={city} onChange={changeCity} />
              <TypeSelect id="type" types={types} value={chosen} onChange={setChosen} />
            </div>
            {addresses.map((a, i) => (
              <div className="compare-field" key={i}>
                <AddressInput id={`address-${i}`} label={S.form.compareLabel(LETTERS[i])} city={city} value={a.text}
                  onChange={(text, p) => setAt(i, text, p)} />
                {i === 2 && (
                  <button type="button" className="icon-button" aria-label={S.form.removeAddress}
                    onClick={() => setAddresses((list) => list.slice(0, 2))}>
                    <CloseIcon />
                  </button>
                )}
              </div>
            ))}
            {addresses.length < 3 && (
              <button type="button" className="link with-icon" onClick={() => setAddresses((list) => [...list, { text: "", point: null }])}>
                <PlusIcon /> {S.form.addAddress}
              </button>
            )}
            <button type="submit" className="primary">{S.form.compareButton}</button>
            {warning && <p className="field-warning" role="alert">{warning}</p>}
          </form>
        </details>
        {!key && (
          <p className="examples">
            <button type="button" className="link" onClick={() => navigate("compare", { a: c.examples[0], b: c.examples[3], c: c.examples[4], type: chosen, city: c.id })}>
              {S.start.compareExample}
            </button>
          </p>
        )}
        {cmp.loading && <p className="visually-hidden" role="status">{S.states.loading}</p>}
        {cmp.error && <ErrorBlock error={cmp.error} onRetry={cmp.retry} letterOf={(a) => LETTERS[asked.indexOf(a)] || null} />}
        <div className={cmp.loading ? "skyline waiting" : "skyline"} aria-hidden={!results} ref={skyline}>
          {results ? results.map((r, i) => (
            <div className="lot" key={i} style={{ "--s": r.score }}>
              <strong data-to={r.score}>{r.score}</strong>
              <div className="rise"><Tower points={r.points} score={r.score} numbers /></div>
              <div className="ground"><b>{LETTERS[i]}</b> {short(r.address)}</div>
            </div>
          )) : LETTERS.slice(0, asked.length || 3).map((letter, i) => (
            <div className="lot" key={letter} style={{ "--s": [62, 78, 44][i] }}>
              <div className="rise ghost" />
              <div className="ground"><b>{letter}</b></div>
            </div>
          ))}
        </div>
      </section>

      {results && (
        <section className="compare-more">
          <aside id="result" className="compare-text" aria-label={S.result}>
            {differences(results).map((text) => <p className="difference" key={text}>{text}</p>)}
            <ResultActions />
            <div className="table-scroll" tabIndex={0} role="region" aria-label={S.compare.factorColumn}>
              <table className="compare-table">
                <thead>
                  <tr>
                    <th scope="col">{S.compare.factorColumn}</th>
                    {results.map((r, i) => <th scope="col" key={i}><b>{LETTERS[i]}</b><span>{short(r.address)}</span></th>)}
                  </tr>
                </thead>
                <tbody>
                  {TOP_DOWN.map(({ id }) => {
                    const top = Math.max(...results.map((r) => r.points[id]));
                    return (
                      <tr key={id}>
                        <th scope="row"><i className={`story-${id}`} />{S.factors[id]}{max && <small>{S.score.upTo(max[id])}</small>}</th>
                        {results.map((r, i) => <td key={i} className={r.points[id] === top ? "top" : undefined}>{number(r.points[id], 1)}</td>)}
                      </tr>
                    );
                  })}
                  <tr className="higher">
                    <th scope="row">{S.compare.higher}</th>
                    {results.map((r, i) => <td key={i}>{S.compare.higherShare(r.percentile, CITIES[r.city])}</td>)}
                  </tr>
                  <tr className="open-row">
                    <td />
                    {results.map((r, i) => <td key={i}><Link to="check" params={{ address: asked[i], point: points[i], type }} aria-label={`${LETTERS[i]}: ${S.compare.open}`}>{S.compare.open}</Link></td>)}
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="score-context">{S.score.context(CITIES[cmp.data.city])}</p>
            <Sources disclaimer={results[0].disclaimer} links={false} />
          </aside>
          <div className="compare-map">
            <div className="map-choice" role="group" aria-label={S.compare.onMap}>
              {results.map((r, i) => (
                <button type="button" key={i} aria-pressed={r === shown} title={S.compare.showOnMap(LETTERS[i], r.address)} onClick={() => show(i)}>
                  <b>{LETTERS[i]}</b> <span>{short(r.address)}</span>
                </button>
              ))}
            </div>
            <div className="map-area">
              <MapView
                label={S.legend.title}
                center={{ lat: shown.lat, lon: shown.lon }}
                address={shown.address}
                points={shown.points}
                places={shown.places}
                type={type}
                back
                others={results.map((r, i) => ({ lat: r.lat, lon: r.lon, text: LETTERS[i], title: S.compare.showOnMap(LETTERS[i], r.address), i }))
                  .filter((o) => results[o.i] !== shown).map((o) => ({ ...o, onClick: () => show(o.i) }))}
              />
            </div>
          </div>
        </section>
      )}
      {results && <RateBox />}
      <Footer />
    </main>
  );
}
