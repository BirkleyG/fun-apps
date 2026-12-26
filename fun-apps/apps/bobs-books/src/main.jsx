import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "@fontsource-variable/instrument-sans";
import "@fontsource-variable/jost";
import "@fontsource/young-serif";
import "@fontsource/league-gothic";
import "./index.css";

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .then((registration) => registration.update().catch(() => undefined))
      .catch(() => undefined);
  });
}

// The on-screen keyboard covers the page instead of resizing it. Bottom sheets use these
// to sit above it, so Save stays reachable.
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    if (vv.scale > 1.01) return;
    const root = document.documentElement;
    const field = document.activeElement?.closest("dialog") ? document.activeElement : null;
    const keys = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    root.style.setProperty("--seen", `${Math.round(vv.height)}px`);
    root.style.setProperty("--keys", `${keys}px`);
    const typing = window.innerHeight - vv.height > 120;
    if (typing === root.classList.contains("typing")) return;
    root.classList.toggle("typing", typing);
    if (typing) field?.scrollIntoView({ block: "nearest" });
  };
  vv.addEventListener("resize", fit);
  vv.addEventListener("scroll", fit);
  fit();
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
