import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./lib/i18n.js";
import "./index.css";
import App from "./App.jsx";

if (localStorage.getItem("accessibility_large_text") === "true") {
  document.body.classList.add("large-text-mode");
}
if (localStorage.getItem("accessibility_high_contrast") === "true") {
  document.body.classList.add("high-contrast-mode");
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
