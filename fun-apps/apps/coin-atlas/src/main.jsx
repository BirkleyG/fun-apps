import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/archivo/wght.css";
import "@fontsource/im-fell-double-pica/400.css";
import "@fontsource/im-fell-double-pica/400-italic.css";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")).render(<App />);

if ("serviceWorker" in navigator && import.meta.env.PROD && window.location.protocol.startsWith("http")) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`).catch(() => undefined);
  });
}
