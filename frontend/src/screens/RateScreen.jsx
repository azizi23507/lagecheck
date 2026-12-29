import { useEffect, useState } from "react";
import P from "../pages.js";
import { api } from "../api.js";
import { LANG } from "../lang.js";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";

// The questionnaire. The 10 statements are the System Usability Scale: change neither their text
// nor their order, or the score can't be compared any more. All texts: pages.en.js, pages.de.js.
// The backend sends an answer into docs/usability/ of the repository.
const DRAFT = "lagecheck:rating";           // so nothing is lost when someone goes back to the app in between
const EMPTY = { role: "", device: "", done: "", sus: Array(10).fill(0), own: ["", "", "", ""], website: "" };

function draft() {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(DRAFT)) };
  } catch {
    return EMPTY;
  }
}

function Choice({ legend, name, options, value, onChange }) {
  return (
    <fieldset className="choice">
      <legend>{legend}</legend>
      {Object.entries(options).map(([id, label]) => (
        <label key={id}>
          <input type="radio" name={name} value={id} checked={value === id} onChange={() => onChange(id)} required />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

function Statement({ n, text, value, onChange }) {
  const T = P.rate;
  return (
    <fieldset className="statement">
      <legend>{n}. {text}</legend>
      <div className="scale">
        {[1, 2, 3, 4, 5].map((v) => (
          <label key={v}>
            <input type="radio" name={`s${n}`} value={v} checked={value === v} onChange={() => onChange(v)} required
              aria-label={v === 1 ? `1, ${T.low}` : v === 5 ? `5, ${T.high}` : String(v)} />
            <span aria-hidden="true">{v}</span>
          </label>
        ))}
        <small aria-hidden="true">{T.low}</small>
        <small aria-hidden="true">{T.high}</small>
      </div>
    </fieldset>
  );
}

export default function RateScreen() {
  const T = P.rate;
  const [a, setA] = useState(draft);
  const [state, setState] = useState("open");          // open, sending, done, or the kind of an error
  const set = (key) => (value) => setA((old) => ({ ...old, [key]: value }));
  const setAt = (key, i) => (value) => setA((old) => ({ ...old, [key]: old[key].map((v, j) => (j === i ? value : v)) }));

  useEffect(() => {
    try {
      if (state === "done") sessionStorage.removeItem(DRAFT);
      else sessionStorage.setItem(DRAFT, JSON.stringify(a));
    } catch {
      // private mode: no draft
    }
  }, [a, state]);

  async function submit(e) {
    e.preventDefault();
    setState("sending");
    const [hardest, missing, when, worth] = a.own;
    try {
      await api.rate({ lang: LANG, role: a.role, device: a.device, done: a.done, sus: a.sus, hardest, missing, when, worth, website: a.website });
      setState("done");
      window.scrollTo(0, 0);
    } catch (error) {
      setState(error.kind);
    }
  }

  if (state === "done") {
    return (
      <main>
        <section className="hero spring" role="status">
          <h1>{T.thanks}</h1>
          <p className="lead">{T.thanksText}</p>
          <p className="after"><Link className="button" to="check">{T.back}</Link></p>
        </section>
        <Footer />
      </main>
    );
  }

  return (
    <main>
      <section className="hero spring">
        <h1>{T.title}</h1>
        <p className="lead">{T.lead}</p>
        <p className="lead"><strong>{T.privacy}</strong> <Link to="legal">{T.more}</Link></p>
      </section>
      <form className="rate-form" onSubmit={submit}>
        <section>
          <h2>{T.youTitle}</h2>
          <Choice legend={T.role} name="role" options={T.roles} value={a.role} onChange={set("role")} />
          <Choice legend={T.device} name="device" options={T.devices} value={a.device} onChange={set("device")} />
        </section>
        <section>
          <h2>{T.tryTitle}</h2>
          <ol className="tries">{T.tries.map((text) => <li key={text}>{text}</li>)}</ol>
          <p><Link className="button" to="check" target="_blank" onClick={undefined}>{T.open}</Link></p>
          <Choice legend={T.done} name="done" options={T.dones} value={a.done} onChange={set("done")} />
        </section>
        <section>
          <h2>{T.susTitle}</h2>
          <p>{T.susText}</p>
          {T.sus.map((text, i) => <Statement key={text} n={i + 1} text={text} value={a.sus[i]} onChange={setAt("sus", i)} />)}
        </section>
        <section>
          <h2>{T.ownTitle}</h2>
          <p>{T.ownText}</p>
          {T.own.map((text, i) => (
            <label className="own" key={text}>
              {text}
              <textarea rows="3" maxLength="500" value={a.own[i]} onChange={(e) => setAt("own", i)(e.target.value)} />
            </label>
          ))}
          {/* a trap for bots; people never see it */}
          <input className="trap" type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true"
            value={a.website} onChange={(e) => set("website")(e.target.value)} />
          <p className="muted">{T.publicNote}</p>
          <button type="submit" className="primary big" disabled={state === "sending"}>{state === "sending" ? T.sending : T.send}</button>
          {!["open", "sending"].includes(state) && <p className="field-warning" role="alert">{state === "tooMany" ? T.tooMany : T.failed}</p>}
        </section>
      </form>
      <Footer />
    </main>
  );
}
