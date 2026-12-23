import { useEffect, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { navigate, pointParam, readPoint, useLoad } from "../url.js";
import MapView from "../map/MapView.jsx";
import AddressInput from "../components/AddressInput.jsx";
import TypeSelect from "../components/TypeSelect.jsx";
import Sources from "../components/Sources.jsx";
import { CloseIcon, PlusIcon } from "../components/Icons.jsx";
import { ErrorBlock, Skeleton, StartBlock } from "../components/StateBlock.jsx";
import { keepUnits } from "../format.js";

const LETTERS = ["A", "B", "C"];
const FACTORS = ["shops", "residents", "magnets", "transit", "competition"];

// the address fields: {text, point}; point is the {lat, lon} of a picked suggestion
function fromParams(params) {
  const list = [
    { text: params.a || "", point: readPoint(params.pa) },
    { text: params.b || "", point: readPoint(params.pb) },
  ];
  if (params.c) list.push({ text: params.c, point: readPoint(params.pc) });
  return list;
}

// Scores up to this many points apart count as practically equal.
const CLOSE = 2;

// The summary is a fact about the scores, not a recommendation.
function summary(results) {
  const top = Math.max(...results.map((r) => r.score));
  const near = results.map((r, i) => ({ letter: LETTERS[i], score: r.score })).filter((r) => top - r.score <= CLOSE);
  if (near.length === 1) return S.compare.highest(near[0].letter, top);
  if (near.every((r) => r.score === top)) return S.compare.tie(near.map((r) => r.letter), top);
  return S.compare.equal(near);
}

// For each address that is not close to the best one: the factor where it loses the most points.
function differences(results) {
  const best = results.reduce((a, b) => (b.score > a.score ? b : a));
  return results.filter((r) => best.score - r.score > CLOSE).map((r) => {
    const gap = (f) => best.points[f] - r.points[f];
    const factor = FACTORS.reduce((a, b) => (gap(b) > gap(a) ? b : a));
    return S.compare.difference({
      letter: LETTERS[results.indexOf(r)], best: LETTERS[results.indexOf(best)], gap: best.score - r.score,
      factor, points: r.points[factor].toFixed(1), bestPoints: best.points[factor].toFixed(1),
    });
  });
}

export default function CompareScreen({ params, types }) {
  const type = params.type || "cafe";
  const [addresses, setAddresses] = useState(() => fromParams(params));
  const [chosen, setChosen] = useState(type);
  const [warning, setWarning] = useState("");

  useEffect(() => {
    setAddresses(fromParams(params));
    setChosen(params.type || "cafe");
  }, [params.a, params.b, params.c, params.pa, params.pb, params.pc, params.type]);

  const asked = [params.a, params.b, params.c].filter(Boolean);
  const points = [params.pa, params.pb, params.pc];
  const key = asked.length >= 2 ? `${asked.join("|")}|${points.join("|")}|${type}` : null;
  const cmp = useLoad(() => api.compare(asked.map((address, i) => ({ address, point: readPoint(points[i]) })), type), key);
  const results = cmp.data?.results;
  // the address whose shops, stations and rings the map shows (A at the start)
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [key]);
  const shown = results?.[active] || results?.[0];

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
    });
  }

  const label = results ? types.find((t) => t.type === type)?.label || type : "";

  return (
    <main className="screen wide">
      <h1 className="visually-hidden">{S.modes.compare}</h1>
      <div className="map-area">
        <form className="search" onSubmit={submit}>
          {addresses.map((a, i) => (
            <div className="compare-field" key={i}>
              <AddressInput id={`address-${i}`} label={S.form.compareLabel(LETTERS[i])} value={a.text}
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
          <div className="search-row">
            <TypeSelect id="type" types={types} value={chosen} onChange={setChosen} />
            <button type="submit" className="primary">{S.form.compareButton}</button>
          </div>
          {warning && <p className="field-warning" role="alert">{warning}</p>}
        </form>
        <MapView
          label={S.legend.title}
          pins={(results || []).map((r, i) => ({
            lat: r.lat, lon: r.lon, label: LETTERS[i], title: `${LETTERS[i]}: ${r.address}`, dim: r !== shown,
          }))}
          places={shown ? shown.places : null}
          type={type}
          rings={shown ? { lat: shown.lat, lon: shown.lon } : null}
        />
      </div>

      <aside className="panel" aria-live="polite">
        {!key && (
          <StartBlock
            title={S.start.compareTitle}
            text={S.start.compareText}
            onExample={() => navigate("compare", { a: S.examples[0], b: S.examples[1], c: S.examples[2], type: chosen })}
          />
        )}
        {cmp.loading && <Skeleton />}
        {cmp.error && (
          <ErrorBlock error={cmp.error} onRetry={cmp.retry} letterOf={(a) => LETTERS[asked.indexOf(a)] || null} />
        )}
        {results && (
          <div className="result" key={key}>
            <h2>{S.compare.title(label)}</h2>
            <p className="summary">{summary(results)}</p>
            {differences(results).map((text) => <p className="difference" key={text}>{text}</p>)}
            <p className="score-context">{S.score.context}</p>
            <div className="map-choice" role="group" aria-label={S.compare.onMap}>
              <span className="map-choice-label" aria-hidden="true">{S.compare.onMap}</span>
              {results.map((r, i) => (
                <button type="button" key={i} aria-pressed={r === shown} aria-label={S.compare.showOnMap(LETTERS[i], r.address)}
                  onClick={() => setActive(i)}>
                  {LETTERS[i]}
                </button>
              ))}
            </div>
            <div className="table-scroll">
              <table className="compare-table">
                <thead>
                  <tr>
                    <th scope="col"><span className="visually-hidden">Factor</span></th>
                    {results.map((r, i) => (
                      <th scope="col" key={i} className="num">
                        <span className="letter">{LETTERS[i]}</span>
                        <span className="address-short">{r.address.split(",")[0]}</span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr className="score-row">
                    <th scope="row">{S.compare.score}</th>
                    {results.map((r, i) => (
                      <td key={i} className="num">
                        {r.score}
                        <span className="cell-note">{S.score.higherThan(r.percentile)}</span>
                      </td>
                    ))}
                  </tr>
                  {FACTORS.map((f) => (
                    <tr key={f}>
                      <th scope="row">{S.factors[f]}</th>
                      {results.map((r, i) => <td key={i} className="num">{r.points[f].toFixed(1)}</td>)}
                    </tr>
                  ))}
                  <tr className="reason-row">
                    <th scope="row">{S.compare.mainReason}</th>
                    {results.map((r, i) => <td key={i}>{keepUnits(r.reasons.good[0] || r.reasons.risk[0] || "")}</td>)}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
        <Sources disclaimer={cmp.data?.results?.[0]?.disclaimer} />
      </aside>
    </main>
  );
}
