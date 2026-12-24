import { useState } from "react";
import { Icon, Seg } from "../components/ui";
import { DEVON_URL } from "../lib/identify";
import { setPrefs, usePrefs } from "../lib/prefs";

const MODELS = [["claude-opus-5-6", "Opus 5.6, most careful"], ["claude-sonnet-5-6", "Sonnet 5.6, half the price"], ["claude-haiku-5-5", "Haiku 5.5, cheapest"]];
const EXPLAIN = {
  devon: "Each scan goes straight to Devon, who names the piece, writes its history and estimates a range. Your Google sign-in is the only key.",
  off: "You type in what each piece is. Everything else works the same.",
  claude: "Your photos go straight from this phone to Claude, which names the piece, writes its history and estimates a range. You pay Anthropic per scan.",
  endpoint: "The app sends each piece to your agent’s web address and expects a record back. The format is in AGENT.md.",
  inbox: "Scans wait in the review queue until your agent, watching the same database, fills them in. The format is in AGENT.md.",
};

export default function Settings({ sample, me, onClose, onSignOut, pieces }) {
  const prefs = usePrefs();
  const [copied, setCopied] = useState("");
  const field = (k, props) => <input id={`s-${k}`} value={prefs[k]} onChange={(e) => setPrefs({ [k]: e.target.value.trim() })} autoComplete="off" autoCapitalize="off" spellCheck="false" {...props} />;
  const copy = async () => {
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [["Type", "Name", "Country", "Year", "Uncertain year", "Metal", "Weight g", "Diameter mm", "Value low", "Value high", "Basis", "Added by", "Notes"],
      ...pieces.map((p) => [p.kind, p.name, p.issuer?.name, p.year, p.circa ? "yes" : "", p.metal, p.weight, p.diameter, p.value?.low, p.value?.high, p.value?.basis, p.by, p.notes])];
    try { await navigator.clipboard.writeText(rows.map((r) => r.map(q).join(",")).join("\n")); setCopied("Copied. Paste it into a spreadsheet."); } catch { setCopied("This browser would not allow copying."); }
  };
  return (
    <section className="page settings paper">
      <header className="bar"><button className="icon" onClick={onClose} aria-label="Back"><Icon name="back" /></button></header>
      <h1>Settings</h1>
      <h2>Who identifies the pieces</h2>
      <Seg label="Agent" value={prefs.agent} onChange={(agent) => setPrefs({ agent })} options={[["off", "Me"], ...(DEVON_URL ? [["devon", "Devon"]] : []), ["claude", "Claude"], ["endpoint", "My agent"], ["inbox", "Queue"]]} />
      <p className="hint">{EXPLAIN[prefs.agent]}</p>
      {prefs.agent === "claude" && (
        <div className="form">
          <div className="field"><label htmlFor="s-claudeKey">Claude API key</label>{field("claudeKey", { type: "password", placeholder: "sk-ant-…" })}</div>
          <div className="field"><label htmlFor="s-model">Model</label><select id="s-model" value={prefs.model} onChange={(e) => setPrefs({ model: e.target.value })}>{MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <p className="hint">The key stays in this browser and is never synced, so add it once on each phone. Use a key made for this app, with a spending limit.</p>
        </div>
      )}
      {prefs.agent === "endpoint" && (
        <div className="form">
          <div className="field"><label htmlFor="s-agentUrl">Address</label>{field("agentUrl", { type: "url", placeholder: "https://" })}</div>
          <div className="field"><label htmlFor="s-agentToken">Access token, if it needs one</label>{field("agentToken", { type: "password" })}</div>
        </div>
      )}
      <h2>Estimated value</h2>
      <Seg label="Show value" value={prefs.showValue ? "on" : "off"} onChange={(v) => setPrefs({ showValue: v === "on" })} options={[["on", "Show"], ["off", "Hide"]]} />
      <p className="hint">Values are ranges from general knowledge, not live prices.</p>
      <h2>The collection</h2>
      <p className="hint">Photos are kept only until you approve a piece. The record stays.</p>
      <button className="act ghost" onClick={copy} disabled={!pieces.length}>Copy everything as a spreadsheet</button>
      {copied && <p className="hint" role="status">{copied}</p>}
      <p className="hint">{sample ? "Sample cabinet. Nothing you do here is kept." : `Signed in as ${me.name}.`}</p>
      <button className="act ghost" onClick={onSignOut}>{sample ? "Leave the sample" : "Sign out"}</button>
    </section>
  );
}
