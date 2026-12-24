// Each screen and result has its own URL, so results can be shared:
//   /check?address=...&type=cafe
//   /compare?a=...&b=...&c=...&type=cafe
//   /match?address=...&previous_use=none
//   /report?address=...&type=cafe
// A picked suggestion adds its point, "lat,lon": point=... (compare: pa, pb, pc), so the
// backend does not look the address up again, also when the link is shared.
// lang=en or lang=de keeps the language of a shared link.
import { useEffect, useState } from "react";
import { LANG } from "./lang.js";

const SCREENS = ["check", "compare", "match", "report"];

function readRoute() {
  const name = window.location.pathname.replace(/^\/+|\/+$/g, "");
  return {
    screen: SCREENS.includes(name) ? name : "check",
    params: Object.fromEntries(new URLSearchParams(window.location.search)),
  };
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
  return `/${screen}?${query}`;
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
  const [state, setState] = useState({ data: null, error: null, loading: Boolean(key) });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) {
      setState({ data: null, error: null, loading: false });
      return;
    }
    let live = true;
    setState({ data: null, error: null, loading: true });
    load().then(
      (data) => live && setState({ data, error: null, loading: false }),
      (error) => live && setState({ data: null, error, loading: false }),
    );
    return () => {
      live = false;
    };
  }, [key, attempt]);
  return { ...state, retry: () => setAttempt((a) => a + 1) };
}
