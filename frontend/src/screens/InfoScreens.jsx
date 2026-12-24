import { useState } from "react";
import S from "../strings.js";
import P from "../pages.js";
import { api } from "../api.js";
import { useCity } from "../cities.js";
import { TOP_DOWN } from "../factors.js";
import { euro, number } from "../format.js";
import { useLoad } from "../url.js";
import Footer from "../components/Footer.jsx";
import Histogram from "../components/Histogram.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import Shopfront from "../components/Shopfront.jsx";
import TestBars from "../components/TestBars.jsx";
import TypeSelect from "../components/TypeSelect.jsx";

function Hero({ color, title, lead, children }) {
  return (
    <section className={`hero ${color}`}>
      <h1>{title}</h1>
      <p className="lead">{lead}</p>
      {children}
    </section>
  );
}

const CHANGES = [["bakery", "cafe"], ["clothes", "beauty"], ["pub", "restaurant"]];
const BIN = 2;

export function HowScreen({ types }) {
  const T = P.how;
  const [type, setType] = useState("cafe");
  const weights = (types.find((t) => t.type === type) || types[0]).weights;
  const c = useCity();
  const city = useLoad(() => api.city("cafe", c.id), c.id).data;
  const bins = Array(100 / BIN).fill(0);
  for (const s of city?.scores || []) bins[Math.min(bins.length - 1, Math.floor(s / BIN))]++;
  return (
    <main>
      <Hero color="orange" title={T.title} lead={T.lead} />
      <section className="band two">
        <div>
          <h2 className="huge">{T.weightsBefore} <TypeSelect id="type" types={types} value={type} onChange={setType} sentence /></h2>
          <p>{T.weightsText}</p>
          <p>{T.weightsOwn}</p>
        </div>
        {weights && (
          <ul className="weights">
            {TOP_DOWN.map((f) => (
              <li key={f.id} style={{ flexGrow: weights[f.id] }}>
                <i className={`story-${f.id}`} />
                <p><strong>{S.factors[f.id]}</strong><span>{T.radius[f.id]}</span></p>
                <b>{weights[f.id]}</b>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="band two sky">
        <div><h2 className="huge">{T.scoreTitle}</h2><p>{T.scoreText}</p><p>{T.scoreNote}</p></div>
        {city && <Histogram bins={bins} score={87} c={c} />}
      </section>
      <section className="band two">
        <div><h2 className="huge">{T.matchTitle}</h2><p>{T.matchText}</p></div>
        <div>
          <ul className="changes">
            {CHANGES.map(([from, to]) => (
              <li key={from}>
                <PlaceIcon type={from} /><span>{S.placeTypes[from]}</span>
                <svg viewBox="0 0 40 12" role="img" aria-label={T.became}><path d="M0 5h30V0l10 6-10 6V7H0z" /></svg>
                <PlaceIcon type={to} /><b>{S.placeTypes[to]}</b>
              </li>
            ))}
          </ul>
          <p className="source">{T.changeNote}</p>
        </div>
      </section>
      <section className="band two sun">
        <div><h2 className="huge">{T.testTitle}</h2><p>{T.testMatch}</p><p>{T.testScore}</p></div>
        <TestBars />
      </section>
      <section className="band two ink">
        <div><h2 className="huge">{T.limitsTitle}</h2><p>{T.limitsText}</p></div>
        <ul className="limits">{T.limits.map(([title, text]) => <li key={title}><strong>{title}</strong>{text}</li>)}</ul>
      </section>
      <Footer />
    </main>
  );
}

// Planned prices for n empty shops a month: single reports, Starter, Pro.
const costs = (n) => [["single", 49 * n], ["starter", 79 + 7 * Math.max(0, n - 10)], ["pro", 149 + 5 * Math.max(0, n - 40)]];
const PLAN_COLOR = { founders: "sky", landlords: "sun", brokers: "ink" };
const PLAN_LINK = { founders: ["report", { type: "cafe" }], landlords: ["report", { previous_use: "none" }], brokers: ["brokers"] };

export function PricingScreen() {
  const T = P.pricing;
  const c = useCity();
  const example = (to, params) => ({ to, params: params && { address: c.examples[0], ...params } });
  const [n, setN] = useState(12);
  const list = costs(n);
  const best = Math.min(...list.map(([, v]) => v));
  const max = Math.max(...list.map(([, v]) => v));
  const cell = (v) => (["yes", "no", "planned"].includes(v) ? <span className={`is-${v}`}>{T[v]}</span> : v);
  return (
    <main>
      <Hero color="white" title={T.title} lead={T.lead} />
      <section className="plans">
        {T.plans.map((p) => (
          <article key={p.id} className={PLAN_COLOR[p.id]}>
            <h2>{p.name}</h2>
            <p>{p.text}</p>
            <dl>{p.prices.map(([price, what]) => <div key={price}><dt>{price}</dt><dd>{what}</dd></div>)}</dl>
            <Link className="button" {...example(...PLAN_LINK[p.id])}>{p.button}</Link>
          </article>
        ))}
      </section>
      <section className="band two">
        <div>
          <h2 className="huge">{T.calcTitle}</h2>
          <p>{T.calcText}</p>
          <input type="range" min="1" max="60" value={n} aria-label={T.calcLabel} onChange={(e) => setN(Number(e.target.value))} />
        </div>
        <div className="calc">
          <p><output>{n}</output> {T.calcValue(n)}</p>
          <ul>
            {list.map(([id, v]) => (
              <li key={id} className={v === best ? "best" : undefined}>
                <strong>{T[id]}</strong>
                <span className="cost-bar"><i style={{ width: `${(v / max) * 100}%` }} /></span>
                <b>{euro(v)}</b>
                <small>{v === best ? T.best(euro(v / n, 2)) : ""}</small>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="band silver">
        <h2 className="huge">{T.tableTitle}</h2>
        <div className="table-scroll" tabIndex={0} role="region" aria-label={T.tableTitle}>
          <table className="includes">
            <thead><tr><td /><th scope="col">{T.free}</th><th scope="col">{T.paid}</th></tr></thead>
            <tbody>{T.rows.map(([name, a, b]) => <tr key={name}><th scope="row">{name}</th><td>{cell(a)}</td><td>{cell(b)}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="source">{T.tableNote}</p>
      </section>
      <section className="band two faq">
        <h2 className="huge">{T.faqTitle}</h2>
        <div>{T.faq.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
      </section>
      <Footer />
    </main>
  );
}

export function AboutScreen() {
  const T = P.about;
  return (
    <main>
      <Hero color="spring" title={T.title} lead={T.lead}>
        <ul className="team">
          {T.team.map(([sign, name, role, type, floors]) => (
            <li key={name}><Shopfront type={type} sign={sign} floors={floors} /><p><strong>{name}</strong>{role}</p></li>
          ))}
        </ul>
      </Hero>
      <section className="band two">
        <h2 className="huge">{T.whyTitle}</h2>
        <div>{T.why.map((p) => <p key={p}>{p}</p>)}</div>
      </section>
      <section className="band orange">
        <h2 className="huge">{T.promiseTitle}</h2>
        <ul className="promises">{T.promises.map(([name, text]) => <li key={name}><strong>{name}</strong>{text}</li>)}</ul>
      </section>
      <section className="band two">
        <h2 className="huge">{T.nextTitle}</h2>
        <ol className="way">{T.next.map(([name, text]) => <li key={name}><strong>{name}</strong>{text}</li>)}</ol>
      </section>
      <Footer />
    </main>
  );
}

const ISSUES = "https://github.com/azizi23507/lagecheck/issues";

export function LegalScreen() {
  const T = P.legal;
  return (
    <main>
      <Hero color="silver" title={T.title} lead={T.lead} />
      <div className="legal">
        {T.sections.map(([title, texts], i) => (
          <section key={title}>
            <h2>{title}</h2>
            <div>
              {texts.map((text) => <p key={text}>{text}</p>)}
              {i === 0 && <p><a href={ISSUES}>github.com/azizi23507/lagecheck/issues</a></p>}
            </div>
          </section>
        ))}
      </div>
      <Footer />
    </main>
  );
}
