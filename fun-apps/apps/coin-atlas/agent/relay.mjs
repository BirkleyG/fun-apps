// The public doorway: passes a signed-in scan to Devon's private address and nothing else.
// It holds no secrets. The sign-in is checked on the other side (server.py).
import http from "node:http";

const TARGET = new URL(process.env.TARGET || "http://hermes.railway.internal:8790");
const ORIGIN = process.env.ORIGIN || "https://birkleyg.github.io";
const MAX = 12 * 1024 * 1024;

http.createServer((req, res) => {
  const cors = { "Access-Control-Allow-Origin": ORIGIN, "Access-Control-Allow-Headers": "content-type, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin" };
  const end = (status, error) => { if (!res.headersSent) res.writeHead(status, { ...cors, "Content-Type": "application/json", Connection: "close" }); res.end(JSON.stringify(error ? { error } : {})); };
  if (req.url === "/health") return end(200);
  if (req.url !== "/identify") return end(404, "Not found.");
  if (req.method === "OPTIONS") { res.writeHead(204, cors); return res.end(); }
  const size = Number(req.headers["content-length"]);
  if (req.method !== "POST" || req.headers.origin !== ORIGIN || !/^Bearer [\w.-]+$/.test(req.headers.authorization || "")) return end(403, "Not allowed.");
  if (!(size > 0 && size <= MAX)) return end(413, "The photos are too large.");
  const out = http.request(TARGET, { method: "POST", timeout: 125_000, headers: { "Content-Type": "application/json", "Content-Length": size, Authorization: req.headers.authorization } }, (r) => {
    res.writeHead(r.statusCode, { ...cors, "Content-Type": "application/json" });
    r.pipe(res);
  });
  out.on("timeout", () => out.destroy());
  out.on("error", () => end(502, "Devon is not answering right now."));
  res.on("close", () => out.destroy());
  req.pipe(out);
}).listen(process.env.PORT || 8080, "::");
