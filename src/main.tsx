import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyThemeLevel, loadSavedThemeLevel } from "./theme";
import "./index.css";

applyThemeLevel(loadSavedThemeLevel());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
