import { Suspense, lazy, useEffect } from "react";
import S from "./strings.js";
import { api } from "./api.js";
import { CityContext, saveCity } from "./cities.js";
import { useLoad, useRoute } from "./url.js";
import TopBar from "./components/TopBar.jsx";
import HomeScreen from "./screens/HomeScreen.jsx";
import CheckScreen from "./screens/CheckScreen.jsx";
import CompareScreen from "./screens/CompareScreen.jsx";
import MatchScreen from "./screens/MatchScreen.jsx";

// loaded when someone opens them, so the first page stays small
const info = (name) => lazy(() => import("./screens/InfoScreens.jsx").then((m) => ({ default: m[name] })));
const SCREENS = {
  home: HomeScreen,
  check: CheckScreen,
  match: MatchScreen,
  compare: CompareScreen,
  brokers: lazy(() => import("./screens/BrokersScreen.jsx")),
  report: lazy(() => import("./screens/ReportView.jsx")),
  rate: lazy(() => import("./screens/RateScreen.jsx")),
  how: info("HowScreen"),
  pricing: info("PricingScreen"),
  about: info("AboutScreen"),
  legal: info("LegalScreen"),
};

const FALLBACK_TYPES = [{ type: "cafe", label: "Café", reliability: "normal" }];

export default function App() {
  const { screen, params, city } = useRoute();
  const types = useLoad(() => api.businessTypes(), "types").data || FALLBACK_TYPES;
  const Screen = SCREENS[screen];

  useEffect(() => {
    document.title = screen === "home" ? `${S.appName}: ${S.slogan}` : `${S.modes[screen]} | ${S.appName}`;
  }, [screen]);

  useEffect(() => saveCity(city), [city]);

  return (
    <CityContext.Provider value={city}>
      <div className={`app app-${screen}`}>
        <a className="skip" href="#content">{S.skip}</a>
        <TopBar screen={screen === "report" ? (params.previous_use ? "match" : "check") : screen} />
        <div id="content" className="content" tabIndex={-1}>
          <Suspense fallback={<div className="page-wait" role="status" aria-label={S.states.loading} />}>
            <Screen params={params} types={types} />
          </Suspense>
        </div>
      </div>
    </CityContext.Provider>
  );
}
