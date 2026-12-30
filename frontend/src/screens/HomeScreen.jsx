import { useEffect, useRef, useState } from "react";
import S from "../strings.js";
import { api } from "../api.js";
import { short, useCity } from "../cities.js";
import { TOP_DOWN, maxPoints } from "../factors.js";
import { number } from "../format.js";
import { navigate, pointParam, switchCity, useLoad } from "../url.js";
import CityView from "../city/CityView.jsx";
import { STEPS } from "../city/cityScene.js";
import AddressInput from "../components/AddressInput.jsx";
import CitySelect from "../components/CitySelect.jsx";
import Footer from "../components/Footer.jsx";
import HundredStores from "../components/HundredStores.jsx";
import Link from "../components/Link.jsx";
import PlaceIcon from "../components/PlaceIcon.jsx";
import Shopfront from "../components/Shopfront.jsx";
import TestBars from "../components/TestBars.jsx";
import Tower from "../components/Tower.jsx";
import TypeSelect from "../components/TypeSelect.jsx";

const GOOD = 75;      // "of 6,108 areas score 75 or more"

const EMPTY = { text: "", point: null };      // the address field, as in PlaceInput

export default function HomeScreen({ params, types }) {
  const c = useCity();
  const [type, setType] = useState(params.type || "cafe");
  const [place, setPlace] = useState(EMPTY);
  const [turned, setTurned] = useState(false);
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

  useEffect(() => setPlace(EMPTY), [c.id]);      // another city empties the address

  function submit(e) {
    e.preventDefault();
    const address = place.text.trim();
    navigate("check", { address, point: pointParam(place.point), type, city: c.id });
    if (address) return;
    // with a mouse and keyboard, go on typing right away; on a phone the keyboard would hide the page
    if (matchMedia("(pointer: fine)").matches) setTimeout(() => document.getElementById("address")?.focus());
  }

  return (
    <main className="home">
      <section className="hero-city">
        <CityView c={c} city={city} type={type} good={good} onTurn={() => setTurned(true)} />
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
            <AddressInput id="address" label={S.form.address} bare city={c.id} value={place.text}
              onChange={(text, point) => setPlace({ text, point })} />
            <button type="submit" className="primary big">{S.form.checkButton}</button>
          </div>
          <p className="wish-else"><Link to="match">{S.home.instead}</Link></p>
        </form>
        <div className="city-key" hidden={!city}>
          {/* once someone has turned the city, the hint goes but its line stays, so nothing jumps */}
          <p aria-hidden="true" style={turned ? { visibility: "hidden" } : undefined}>{S.home.turn}</p>
          <p className="city-bars">{S.home.bars(S.aType[type])}</p>
          <p className="city-good">{good !== null && <><strong>{number(good)}</strong> {S.home.good(c)}</>}</p>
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
        <HundredStores />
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
        <h2 className="huge">{S.home.priceTitle}</h2>
        <div>
          <p>{S.home.priceText}</p>
          <p><Link to="pricing">{S.home.priceLink}</Link></p>
        </div>
      </section>
      <Footer />
    </main>
  );
}
