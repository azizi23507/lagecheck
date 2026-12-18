import S from "./strings.js";
import { api } from "./api.js";
import { useLoad, useRoute } from "./url.js";
import TopBar from "./components/TopBar.jsx";
import CheckScreen from "./screens/CheckScreen.jsx";
import CompareScreen from "./screens/CompareScreen.jsx";
import MatchScreen from "./screens/MatchScreen.jsx";
import ReportView from "./screens/ReportView.jsx";

const FALLBACK_TYPES = [{ type: "cafe", label: "Café", reliability: "normal" }];

export default function App() {
  const { screen, params } = useRoute();
  const types = useLoad(() => api.businessTypes(), "types").data || FALLBACK_TYPES;

  return (
    <div className={`app app-${screen}`}>
      <a className="skip" href="#content">{S.skip}</a>
      <TopBar screen={screen} />
      <div id="content" className="content">
        {screen === "check" && <CheckScreen params={params} types={types} />}
        {screen === "compare" && <CompareScreen params={params} types={types} />}
        {screen === "match" && <MatchScreen params={params} />}
        {screen === "report" && <ReportView params={params} />}
      </div>
    </div>
  );
}
