import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { short, useCity } from "../cities.js";
import { TOP_DOWN, maxPoints } from "../factors.js";
import { euro, number } from "../format.js";
import { navigate, switchCity, useLoad } from "../url.js";
import CityView from "../city/CityView.jsx";
import { STEPS } from "../city/cityScene.js";
import CitySelect from "../components/CitySelect.jsx";
import Footer from "../components/Footer.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import Shopfront from "../components/Shopfront.jsx";
import TestBars from "../components/TestBars.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";

const GOOD = 75;      // "of 6,108 areas score 75 or more"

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
  const c = useCity();
  const [type, setType] = useState(params.type || "cafe");
  const max = maxPoints(types, type);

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
  const load = useLoad(() => api.city(type, c.id), idle ? `${c.id}|${type}` : null);
  // the old scores stay until the new ones arrive
  const last = useRef(null);
  if (load.data) last.current = load.data;
  const city = last.current;
  const good = city?.city === c.id ? city.scores.filter((s) => s >= GOOD).length : null;

  function submit(e) {
    e.preventDefault();
    navigate("check", { type, city: c.id });
    // with a mouse and keyboard, go on typing right away; on a phone the keyboard would hide the page
    if (matchMedia("(pointer: fine)").matches) setTimeout(() => document.getElementById("address")?.focus());
  }

  return (
    <main className="home">
      <section className="hero-city">
        <CityView c={c} city={city} type={type} good={good} />
        <h1 className="visually-hidden">{S.appName}: {S.slogan}</h1>
        <form className="wish" onSubmit={submit}>
          <div className="wish-line">
            <span>{S.home.before}</span>{" "}
            <TypeSelect id="type" types={types} value={type} onChange={setType} sentence />{" "}
            <span>{S.home.middle}</span>{" "}
            <CitySelect value={c.id} onChange={switchCity} sentence />{" "}
            <span>{S.home.after}</span>
          </div>
          <p className="wish-promise">{S.home.promise}</p>
          <div className="wish-go">
            <button type="submit" className="primary big">{S.home.button}</button>
            <Link to="match">{S.home.instead}</Link>
          </div>
        </form>
        <div className="city-key" hidden={!city}>
          <p>{good !== null && <><strong>{number(good)}</strong> {S.home.good(S.aType[type], c)}</>}</p>
          <div className="city-steps" aria-hidden="true">
            {STEPS.map(([from, color]) => <span key={from}><i style={{ background: color }} />{from}</span>)}
          </div>
        </div>
      </section>

      <section className="doors">
        <div className="door sky">
          <h2>{S.home.buildTitle(S.aType[type])}</h2>
          <p>{S.home.buildText}</p>
          <Link className="button" to="check" params={{ type }}>{S.home.button}</Link>
          <div className="door-score">
            {max && (
              <>
                <Tower points={max} score={100} numbers />
                <ul>{TOP_DOWN.map((f) => <li key={f.id} style={{ height: `${max[f.id]}%` }}>{S.factors[f.id]}</li>)}</ul>
              </>
            )}
          </div>
          <span className="ground" />
        </div>
        <div className="door sun">
          <h2>{S.home.shopTitle}</h2>
          <p>{S.home.shopText}</p>
          <Link className="button" to="match">{S.home.shopButton}</Link>
          <div className="door-shop">
            <div>
              <p>{S.home.shopExample(short(c.examples[0]))}</p>
              <ol>{c.fits.map((t) => <li key={t}><PlaceIcon type={t} />{S.placeTypes[t]}</li>)}</ol>
            </div>
            <Shopfront type={c.fits[0]} label={S.placeTypes[c.fits[0]]} />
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
          <p>{S.home.testText(c)}</p>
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
