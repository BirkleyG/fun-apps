import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource-variable/baskervville/wght.css";
import "@fontsource-variable/baskervville/wght-italic.css";
import App from "./App";
import { prepare } from "./lib/motion";
import "./index.css";

prepare();

// Lettering on canvas cannot wait for a font the way the page can, so give the figures a moment to arrive.
const type = ["400", "600"].map((w) => document.fonts?.load(`${w} 16px "Atlas Figures"`, "1"));
Promise.race([Promise.all(type), new Promise((r) => setTimeout(r, 500))]).catch(() => undefined)
  .then(() => ReactDOM.createRoot(document.getElementById("root")).render(<App />));

if ("serviceWorker" in navigator && import.meta.env.PROD && window.location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`).catch(() => undefined);
  });
}
