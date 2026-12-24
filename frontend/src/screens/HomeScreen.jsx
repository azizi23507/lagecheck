import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { FACTORS } from "../factors.js";
import { euro, number } from "../format.js";
import { navigate, pointParam, useLoad } from "../url.js";
import CityView from "../city/CityView.jsx";
import { STEPS } from "../city/cityScene.js";
import AddressInput from "../components/AddressInput.jsx";
import Examples from "../components/Examples.jsx";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import Shopfront from "../components/Shopfront.jsx";
import TestBars from "../components/TestBars.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";

const GOOD = 75;      // "of 6,108 areas score 75 or more"

// Real results for the examples below the city (the backend's values for the map of 17 Dec 2026):
// a café at Geißblattstraße 4, Maria-Nindl-Platz 2 and Leopoldstraße 50 ...
const TOWERS = [
  { example: 4, score: 47, points: { shops: 21.9, transit: 1.2, residents: 3.8, magnets: 13.5, competition: 6.6 } },
  { example: 3, score: 66, points: { shops: 45, transit: 4.6, residents: 6.3, magnets: 8.7, competition: 1.2 } },
  { example: 0, score: 87, points: { shops: 49.1, transit: 14.6, residents: 6, magnets: 17.4, competition: 0.2 } },
];
// ... and the first three types for an empty shop at Leopoldstraße 50
const FITS = ["restaurant", "hair_salon", "cafe"];

// The "100 shops" picture: one path per color, because 100 small drawings are slow on a phone.
const SHOPS = Array.from({ length: 100 }, (_, i) => ({ open: (i * 37) % 100 < 36, at: `M${(i % 10) * 30} ${Math.floor(i / 10) * 30}` }));
const draw = (open, shape) => SHOPS.filter((s) => s.open === open).map((s) => s.at + shape).join("");
const WALL = "m3 10h18v13h-18z";
const AWNING = "m2 3h20l1 6a2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0 2.2 2.2 0 0 1-4.4 0a2.2 2.2 0 0 1-4.4 0z";
const HUNDRED = [
  ["#dfe5e2", draw(false, WALL)], ["#c6cfcb", draw(false, "m5 13h14v10h-14z")], ["#b4bfba", draw(false, AWNING)],
  ["#0d2236", draw(true, WALL)], ["#bfe3f4", draw(true, "m5 13h8v6h-8zm10 0h4v10h-4z")], ["#e0503c", draw(true, AWNING)],
];

export default function HomeScreen({ params, types }) {
  const [type, setType] = useState(params.type || "cafe");
  const [address, setAddress] = useState("");
  const [point, setPoint] = useState(null);
  const [warning, setWarning] = useState("");

  // the form first, then the city
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    if (!window.requestIdleCallback) {
      const timer = setTimeout(() => setIdle(true), 200);
      return () => clearTimeout(timer);
    }
    const id = requestIdleCallback(() => setIdle(true), { timeout: 1500 });
    return () => cancelIdleCallback(id);
  }, []);
  const load = useLoad(() => api.city(type), idle ? type : null);
  // the old city stays until the new scores arrive
  const last = useRef(null);
  if (load.data) last.current = load.data;
  const city = last.current;
  const good = city ? city.scores.filter((s) => s >= GOOD).length : null;

  function submit(e) {
    e.preventDefault();
    if (address.trim()) {
      navigate("check", { address: address.trim(), point: pointParam(point), type });
    } else {
      setWarning(S.home.needAddress);
      document.getElementById("address").focus();
    }
  }

  return (
    <main className="home">
      <section className="hero-city">
        <CityView city={city} type={type} good={good} point={point && { ...point, label: address.split(",")[0] }} />
        <h1 className="visually-hidden">{S.appName}: {S.slogan}</h1>
        <form className="wish" onSubmit={submit}>
          <div className="wish-line">
            <span>{S.home.before}</span>{" "}
            <TypeSelect id="type" types={types} value={type} onChange={setType} sentence />{" "}
            <span>{S.home.after}</span>{" "}
            <AddressInput id="address" label={S.form.address} value={address} placeholder={S.home.placeholder} sentence
              describedBy={warning ? "wish-warning" : undefined}
              onChange={(text, p) => { setAddress(text); setPoint(p); setWarning(""); }} />
          </div>
          {warning && <p className="field-warning" id="wish-warning" role="alert">{warning}</p>}
          <p className="wish-promise">{S.home.promise}</p>
          <div className="wish-go">
            <button type="submit" className="primary big">{S.home.button}</button>
            <Link to="match">{S.home.instead}</Link>
          </div>
          <Examples to="check" params={{ type }} pick={[0, 3, 4]} />
        </form>
        <div className="city-key" hidden={!city}>
          <p>{good !== null && <><strong>{number(good)}</strong> {S.home.good(S.aType[type])}</>}</p>
          <div className="city-steps" aria-hidden="true">
            {STEPS.map(([from, color]) => <span key={from}><i style={{ background: color }} />{from}</span>)}
          </div>
        </div>
      </section>

      <section className="doors">
        <div className="door sky">
          <h2>{S.home.openTitle}</h2>
          <p>{S.home.openText}</p>
          <ul className="door-key">
            {FACTORS.map((f) => <li key={f.id}><i className={`story-${f.id}`} />{S.factors[f.id]}</li>)}
          </ul>
          <div className="door-towers">
            {TOWERS.map((t) => {
              const street = S.exampleShort(S.examples[t.example]);
              return (
                <Link key={t.score} to="check" params={{ address: S.examples[t.example], type: "cafe" }}>
                  <strong>{t.score}<span className="visually-hidden"> {S.score.points}</span></strong>
                  <span className="rise" aria-hidden="true" style={{ "--s": t.score }}><Tower points={t.points} score={t.score} /></span>
                  <span className="ground">{street}</span>
                </Link>
              );
            })}
          </div>
        </div>
        <div className="door sun">
          <h2>{S.home.shopTitle}</h2>
          <p>{S.home.shopText}</p>
          <Link className="button" to="match">{S.home.shopButton}</Link>
          <div className="door-shop">
            <div>
              <p>{S.home.shopExample(S.exampleShort(S.examples[0]))}</p>
              <ol>{FITS.map((t) => <li key={t}><PlaceIcon type={t} />{S.placeTypes[t]}</li>)}</ol>
            </div>
            <Shopfront type={FITS[0]} label={S.placeTypes[FITS[0]]} />
          </div>
          <span className="ground" />
        </div>
      </section>

      <section className="band two">
        <div>
          <h2 className="huge">{S.home.hundredTitle}</h2>
          <p>{S.home.hundredText}</p>
          <p className="source">{S.home.hundredSource}</p>
        </div>
        <svg className="hundred" viewBox="0 0 294 294" role="img" aria-label={S.home.hundredAlt}>
          {HUNDRED.map(([color, d]) => <path key={color} fill={color} d={d} />)}
        </svg>
      </section>

      <section className="band two orange">
        <div>
          <h2 className="huge">{S.home.testTitle}</h2>
          <p>{S.home.testText}</p>
          <p><Link to="how">{S.home.testLink}</Link></p>
        </div>
        <TestBars />
      </section>

      <section className="band two">
        <div>
          <h2 className="huge">{S.home.priceTitle}</h2>
          <p>{S.home.priceText}</p>
          <p><Link to="pricing">{S.home.priceLink}</Link></p>
        </div>
        <strong className="zero" aria-hidden="true">{euro(0)}</strong>
      </section>
      <Footer />
    </main>
  );
}
