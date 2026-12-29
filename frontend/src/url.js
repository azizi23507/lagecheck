// Each screen and result has its own URL, so results can be shared:
//   /                                       home
//   /check?address=...&type=cafe            (without an address: only the form)
//   /match?address=...&previous_use=none    (without an address: only the form)
//   /compare?a=...&b=...&c=...&type=cafe    (without addresses: only the form)
//   /report?address=...&type=cafe           report for founders
//   /report?address=...&previous_use=none   report for landlords
//   /brokers /how /pricing /about /legal /rate
// A picked suggestion adds its point, "lat,lon": point=... (compare: pa, pb, pc), so the
// backend does not look the address up again, also when the link is shared.
// city=munich or city=berlin is the chosen city, on every page; a city in the address comes first.
// lang=en or lang=de keeps the language of a shared link.
import { useEffect, useState } from "react";
import { CITIES, DEFAULT_CITY, cityIn, lastCity } from "./cities.js";
import { LANG } from "./lang.js";

const SCREENS = ["home", "check", "match", "compare", "brokers", "how", "pricing", "about", "legal", "rate", "report"];

function readRoute() {
  const name = window.location.pathname.replace(/^\/+|\/+$/g, "");
  const params = Object.fromEntries(new URLSearchParams(window.location.search));
  const address = params.address || params.a;
  const city = (address && cityIn(address)) || (CITIES[params.city] && params.city) || (address ? DEFAULT_CITY : lastCity());
  return { screen: SCREENS.includes(name) ? name : "home", params, city };
}

export function pointParam(point) {
  return point ? `${point.lat},${point.lon}` : "";
}

export function readPoint(text) {
  if (!text) return null;
  const [lat, lon] = text.split(",").map(Number);
  return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
}

export function link(screen, params = {}) {
  const query = new URLSearchParams(Object.entries({ ...params, lang: LANG }).filter(([, v]) => v));
  return `/${screen === "home" ? "" : screen}?${query}`;
}

export function navigate(screen, params = {}) {
  window.history.pushState(null, "", link(screen, params));
  window.dispatchEvent(new Event("lagecheck:navigate"));
  window.scrollTo(0, 0);
}

// Another city for the page that is open: the same page and inputs, no new step in the history.
export function switchCity(city) {
  const url = new URL(window.location.href);
  url.searchParams.set("city", city);
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event("lagecheck:navigate"));
}

export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const update = () => setRoute(readRoute());
    window.addEventListener("popstate", update);
    window.addEventListener("lagecheck:navigate", update);
    return () => {
      window.removeEventListener("popstate", update);
      window.removeEventListener("lagecheck:navigate", update);
    };
  }, []);
  return route;
}

// Loads data for the current parameters; returns { data, error, loading, retry }.
export function useLoad(load, key) {
  const [state, setState] = useState({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) {
      setState({});
      return;
    }
    let live = true;
    setState({});
    load().then(
      (data) => live && setState({ key, data }),
      (error) => live && setState({ key, error }),
    );
    return () => {
      live = false;
    };
  }, [key, attempt]);
  // an answer for an earlier key is not shown, not even for one picture
  const { data = null, error = null } = state.key === key ? state : {};
  return { data, error, loading: Boolean(key) && !data && !error, retry: () => setAttempt((a) => a + 1) };
}
