import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/standard.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/tool.css";
import "./styles/pages.css";
import "./styles/print.css";
import App from "./App.jsx";
import S from "./strings.js";
import { LANG } from "./lang.js";

document.documentElement.lang = LANG;
document.querySelector('meta[name="description"]').content = S.description;

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
