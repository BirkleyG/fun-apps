import { HISTORICAL } from "../data/historical";
import { auth } from "../firebase";
import { num } from "./pieces";

// Devon's doorway (agent/relay.mjs). Emptying it hides the choice in Settings.
export const DEVON_URL = "https://coin-relay-production.up.railway.app/identify";

/*
  One contract, three ways to fill it: Claude directly, your own agent over HTTP, or an agent that
  watches the review queue in Firestore. All of them produce the same "guess". See AGENT.md.
*/

const BASIS = ["face value", "melt value", "collector estimate"];
const str = { type: "string" };
const maybe = (type) => ({ type: [type, "null"] });
const object = (properties) => ({ type: "object", properties, required: Object.keys(properties), additionalProperties: false });

export const GUESS_SCHEMA = object({
  kind: { type: "string", enum: ["coin", "bill"] },
  name: { ...str, description: 'Denomination as a collector would title it, e.g. "2 Kroner" or "500 Dinars"' },
  issuer_code: { ...str, description: "ISO 3166 alpha-2 code, or a historical state id from the list. Empty if unknown." },
  issuer_name: str,
  year: { ...str, description: 'Year on the piece in the Gregorian calendar, e.g. "1957". Empty if unreadable and not inferable.' },
  year_is_approximate: { type: "boolean" },
  metal: { ...str, description: 'Composition, e.g. "Copper-nickel" or "Cotton paper". Empty if unknown.' },
  weight_g: maybe("number"),
  diameter_mm: { ...maybe("number"), description: "Coin diameter, or banknote width" },
  blurb: { ...str, description: "Two to four sentences telling the story behind the piece: who or what is shown and why they matter, what was going on when it was issued, what makes it significant or curious. Not a description of the design." },
  value_low_usd: maybe("number"),
  value_high_usd: maybe("number"),
  value_basis: { type: "string", enum: BASIS },
  value_confidence: { type: "string", enum: ["low", "medium", "high"] },
  confidence: { type: "number", description: "0 to 1: how likely name, issuer and year are all correct" },
  doubt: { ...str, description: "If anything is uncertain, the one thing the owner should check, in under 12 words. Otherwise empty." },
  turn_front: { ...maybe("number"), description: "Degrees clockwise to turn the first photo so that the piece stands upright. 0 if it already does, null if you cannot tell." },
  turn_back: { ...maybe("number"), description: "The same for the second photo, judged by itself." },
  alternatives: {
    type: "array",
    description: "Two or three other plausible identifications when confidence is below 0.85, best first. Otherwise empty.",
    items: object({ name: str, issuer_code: str, issuer_name: str, year: str, reason: { ...str, description: "What would tell it apart, under 12 words" } }),
  },
});

const SYSTEM = `You identify coins and banknotes for a private family collection. You are shown the front and, when available, the back of one piece, cropped from a phone photo.

Work from what is visible: legends, script, portrait, arms, numerals, mint marks, date and calendar (convert Hijri, Buddhist, Japanese era and similar dates). Be honest about uncertainty: worn or obscure pieces are common, the owner reviews every answer, and a wrong confident answer costs them more than a flagged doubt. Set confidence below 0.85 whenever country, denomination or year could reasonably be something else, and then give alternatives.

Use the issuer that actually struck the piece. If that state no longer exists and is in this list, use its id as issuer_code:
${HISTORICAL.map((h) => `${h.id} (${h.name}, ${h.years})`).join("; ")}
Otherwise use the ISO 3166 alpha-2 code of the country or territory.

The blurb is what the owner reads out to the family, so tell a story and do not describe the design: they are holding the piece and can see it. Who is the person, and what did they do that put them on the money? What is the building, animal or scene, and why did this country choose it? What was happening when it was issued: a new state, a war, a reform, runaway prices? What happened to it afterwards? Pick the one or two most interesting answers and tell them plainly, with names and dates. Mention what is on the piece only to say what it means, and never list legends, numerals, wreaths or colours. If it is an ordinary piece, tell something true and interesting about its currency, its ruler or its time. If you are not sure of a fact, leave it out.

Say how far to turn each photo clockwise so that the piece stands upright, with the portrait, building or main lettering level. For a banknote that is 0, 90, 180 or 270. For a coin give it to the nearest 5 degrees. Use null if you cannot tell.

Value is a realistic range in US dollars for a circulated example, from general knowledge, since condition cannot be judged from a photo. Most pieces are worth face value to a few dollars; do not oversell. Leave both ends null if you have no basis.`;

/** Accept anything shaped roughly like a guess and make it safe to use. Throws if there is nothing usable. */
export function cleanGuess(raw) {
  const g = raw?.guess && typeof raw.guess === "object" ? raw.guess : raw;
  if (!g || typeof g !== "object" || Array.isArray(g)) throw new Error("The agent's reply was not a coin record.");
  const s = (v, max = 160) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
  const angle = (v) => { const n = num(v); return n === null ? null : ((Math.round(n) % 360) + 360) % 360; };
  const pos = (v) => { const n = num(v); return n !== null && n >= 0 ? n : null; };
  const out = {
    kind: /bill|note/i.test(s(g.kind)) ? "bill" : "coin",
    name: s(g.name), issuer_code: s(g.issuer_code, 40), issuer_name: s(g.issuer_name),
    year: s(g.year, 20), year_is_approximate: !!g.year_is_approximate, metal: s(g.metal),
    weight_g: pos(g.weight_g), diameter_mm: pos(g.diameter_mm), blurb: s(g.blurb, 1200),
    value_low_usd: pos(g.value_low_usd), value_high_usd: pos(g.value_high_usd),
    value_basis: BASIS.includes(g.value_basis) ? g.value_basis : "collector estimate",
    value_confidence: ["low", "medium", "high"].includes(g.value_confidence) ? g.value_confidence : "low",
    turn_front: angle(g.turn_front), turn_back: angle(g.turn_back),
    confidence: Math.min(1, Math.max(0, num(g.confidence) ?? 0.5)), doubt: s(g.doubt),
    alternatives: (Array.isArray(g.alternatives) ? g.alternatives : []).slice(0, 3)
      .map((a) => ({ name: s(a?.name), issuer_code: s(a?.issuer_code, 40), issuer_name: s(a?.issuer_name), year: s(a?.year, 20), reason: s(a?.reason) }))
      .filter((a) => a.name),
  };
  // A note is cut out square, so only square turns make sense for it.
  if (out.kind === "bill") ["turn_front", "turn_back"].forEach((k) => { if (out[k] !== null) out[k] = (Math.round(out[k] / 90) * 90) % 360; });
  if (!out.name && !out.issuer_code && !out.issuer_name) throw new Error("The agent could not tell what this is.");
  return out;
}

const imageSource = (url) => {
  const m = /^data:([^;]+);base64,(.+)$/s.exec(url);
  return m ? { type: "base64", media_type: m[1], data: m[2] } : { type: "url", url };
};

async function askClaude(prefs, { system, content, schema, effort }) {
  if (!prefs.claudeKey) throw new Error("Add your Claude API key in Settings.");
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  // Browser use is deliberate: a private two-person app with the owner's own key, stored on their device.
  const client = new Anthropic({ apiKey: prefs.claudeKey, dangerouslyAllowBrowser: true, timeout: 120_000 });
  const request = {
    model: prefs.model, max_tokens: 8000, system,
    output_config: { effort, format: { type: "json_schema", schema } },
    messages: [{ role: "user", content }],
    // If a safety check misfires, the API retries on another model by itself. Haiku has no such fallback.
    ...(prefs.model.includes("haiku") ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
  };
  for (let attempt = 0; ; attempt += 1) {
    let res;
    try {
      res = await client.beta.messages.create(request);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new Error("Claude did not accept the API key. Check it in Settings.");
      if (e instanceof Anthropic.RateLimitError) throw new Error("Claude is rate-limiting this key. Try again in a minute.");
      if (e instanceof Anthropic.APIConnectionError) throw new Error("Could not reach Claude. Check the connection.");
      if (e instanceof Anthropic.APIError) throw new Error(`Claude returned an error (${e.status}).`);
      throw e;
    }
    if (res.stop_reason === "schema_enforcement_failed" && attempt === 0) continue;
    if (res.stop_reason !== "end_turn") throw new Error("Claude could not finish this one.");
    return JSON.parse(res.content.filter((b) => b.type === "text").at(-1).text);
  }
}

async function askEndpoint(prefs, body) {
  if (prefs.agent === "devon") {
    // The Google sign-in is the only credential, and it goes to this one address.
    if (!auth?.currentUser) throw new Error("Sign in to have Devon identify this.");
    prefs = { agentUrl: DEVON_URL, agentToken: await auth.currentUser.getIdToken() };
  }
  if (!prefs.agentUrl) throw new Error("Add your agent's address in Settings.");
  let res;
  try {
    res = await fetch(prefs.agentUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(prefs.agentToken ? { Authorization: `Bearer ${prefs.agentToken}` } : {}) },
      body: JSON.stringify({ protocol: "coin-atlas/1", ...body }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (e) {
    throw new Error(e.name === "TimeoutError" ? "Your agent took too long to answer." : "Could not reach your agent. It must be HTTPS and allow this site (CORS).");
  }
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error?.slice?.(0, 160) || `Your agent returned an error (${res.status}).`);
  try {
    return await res.json();
  } catch {
    throw new Error("Your agent's reply was not JSON.");
  }
}

export const canAsk = (prefs) => (prefs.agent === "claude" && !!prefs.claudeKey) || (prefs.agent === "endpoint" && !!prefs.agentUrl) || (prefs.agent === "devon" && !!DEVON_URL);

/** photos: { front, back } as URLs or data: URLs. known: what the owner has said or recorded, if anything. */
export async function identify(prefs, { front, back }, known = null) {
  const images = [["front", front], ["back", back]].filter(([, u]) => u);
  if (prefs.agent === "endpoint" || prefs.agent === "devon") {
    return cleanGuess(await askEndpoint(prefs, {
      task: "identify", images: images.map(([side, u]) => ({ side, ...imageSource(u) })), known, schema: GUESS_SCHEMA,
      historical_issuers: HISTORICAL.map(({ id, name, years }) => ({ id, name, years })),
    }));
  }
  const content = images.flatMap(([side, u]) => [
    { type: "text", text: side === "front" ? "Side one:" : "Side two:" },
    { type: "image", source: imageSource(u) },
  ]);
  content.push({
    type: "text",
    text: known
      ? `The owner says this about it: ${JSON.stringify(known)}. Treat that as correct unless the photos clearly contradict it, and complete the record.`
      : "Identify this piece.",
  });
  return cleanGuess(await askClaude(prefs, { system: SYSTEM, content, schema: GUESS_SCHEMA, effort: "medium" }));
}

export async function anotherFact(prefs, piece) {
  const known = describe(piece);
  const told = [piece.blurb, ...piece.facts].filter(Boolean);
  if (prefs.agent === "endpoint" || prefs.agent === "devon") {
    const r = await askEndpoint(prefs, { task: "fact", known, already_told: told });
    if (typeof r?.fact !== "string" || !r.fact.trim()) throw new Error("Your agent had nothing to add.");
    return r.fact.trim().slice(0, 800);
  }
  const { fact } = await askClaude(prefs, {
    system: "You tell a family the stories behind their coins and banknotes. Give one more true, specific and surprising story about this piece in one to three plain sentences: the person or place it honours, what was happening in the country, what became of the currency, or what people did with it. Do not describe what can be seen on it. Prefer a modest fact you are sure of to a striking one you are not. Do not repeat what the owner has already been told.",
    content: [{ type: "text", text: `Piece: ${JSON.stringify(known)}\nAlready told: ${JSON.stringify(told)}` }],
    schema: object({ fact: str }), effort: "low",
  });
  return fact.trim();
}

export const describe = (p) => ({
  kind: p.kind, name: p.name, issuer: p.issuer?.name || "", year: p.year, metal: p.metal, notes: p.notes,
});
