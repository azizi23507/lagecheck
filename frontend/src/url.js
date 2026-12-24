// Each screen and result has its own URL, so results can be shared:
//   /                                       home (also /check without an address)
//   /check?address=...&type=cafe
//   /match?address=...&previous_use=none    (without an address: only the form)
//   /compare?a=...&b=...&c=...&type=cafe    (without addresses: only the form)
//   /report?address=...&type=cafe           report for founders
//   /report?address=...&previous_use=none   report for landlords
//   /brokers /how /pricing /about /legal
// A picked suggestion adds its point, "lat,lon": point=... (compare: pa, pb, pc), so the
// backend does not look the address up again, also when the link is shared.
// lang=en or lang=de keeps the language of a shared link.
import { useEffect, useState } from "react";
import { LANG } from "./lang.js";

const SCREENS = ["home", "check", "match", "compare", "brokers", "how", "pricing", "about", "legal", "report"];

function readRoute() {
  const name = window.location.pathname.replace(/^\/+|\/+$/g, "");
  const params = Object.fromEntries(new URLSearchParams(window.location.search));
  let screen = SCREENS.includes(name) ? name : "home";
  if (screen === "check" && !params.address) screen = "home";
  return { screen, params };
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
