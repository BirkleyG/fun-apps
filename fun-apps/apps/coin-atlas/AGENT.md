# Connecting an agent to Coin Atlas

Coin Atlas does not care who identifies a piece. Settings, "Who identifies the coins", offers these choices:

| Setting | What happens | Good for |
| --- | --- | --- |
| Devon | The default. Your scan goes straight to Devon (see below). | Birkley and his dad |
| Me | You type the record. | No agent at all |
| Claude | The phone calls the Claude API with your own key. | The quickest start |
| My agent | The phone POSTs each piece to a web address you run. | An agent with an HTTP endpoint |
| Queue | Your agent watches Firestore and fills in the scans that are waiting. | An agent that runs in the background |

An agent's answer never goes on the map by itself. It becomes a `guess` on a piece in the review queue, and a person confirms it.

Settings are kept on each device. Keys and tokens are never written to Firestore.

## The guess

All the agent modes end in this object. The full JSON Schema is `GUESS_SCHEMA` in `src/lib/identify.js`.

```json
{
  "kind": "coin",
  "name": "2 Kroner",
  "issuer_code": "NO",
  "issuer_name": "Norway",
  "year": "1957",
  "year_is_approximate": false,
  "metal": "Copper-nickel",
  "weight_g": 7,
  "diameter_mm": 27,
  "blurb": "Two to four sentences: the story behind it.",
  "value_low_usd": 1,
  "value_high_usd": 3,
  "value_basis": "collector estimate",
  "value_confidence": "medium",
  "confidence": 0.72,
  "doubt": "Check the last digit of the date",
  "turn_front": 0,
  "turn_back": 180,
  "alternatives": [
    { "name": "2 Kronor", "issuer_code": "SE", "issuer_name": "Sweden", "year": "1957", "reason": "Swedish legend" }
  ]
}
```

(The numbers above show the format. They are not a real identification.)

- `kind` is `coin` or `bill`.
- `issuer_code` is an ISO 3166 alpha-2 code, or the id of a historical state from `src/data/historical.js` (`soviet-union`, `yugoslavia`). If the code is empty or unknown, the app tries `issuer_name`.
- If the piece was issued by a state that is gone, use that state and not its successor: a Yugoslav coin is `yugoslavia`, not `RS`. This is what puts it on the historical map.
- `confidence` is 0 to 1. From 0.85 the piece is a "Strong match" and is included in "Confirm all". Below 0.85, send two or three `alternatives`, which become one-tap choices.
- `blurb` is the story, not a description: who is shown and why, what was happening when it was issued, what became of it. The owner can already see the design.
- `turn_front` and `turn_back` are the degrees clockwise to turn each photo so that the piece stands upright, or `null` (or left out) if you cannot tell. A note is rounded to quarter turns. Once a person has turned a photo by hand, theirs counts.
- `value_basis` is `face value`, `melt value` or `collector estimate`. Leave both values `null` if you have no basis for a range.
- Only a `name` or an issuer is required. Anything missing is left blank for the owner.

## My agent (HTTP)

The app sends `POST` with `Content-Type: application/json`, and `Authorization: Bearer <token>` if a token is set.

```json
{
  "protocol": "coin-atlas/1",
  "task": "identify",
  "images": [
    { "side": "front", "type": "base64", "media_type": "image/jpeg", "data": "..." },
    { "side": "back", "type": "base64", "media_type": "image/jpeg", "data": "..." }
  ],
  "known": null,
  "schema": {},
  "historical_issuers": [{ "id": "soviet-union", "name": "Soviet Union", "years": "1922–1991" }]
}
```

- An image is either `base64` as above or `{ "type": "url", "url": "..." }`. There may be only one side.
- `known` is what the owner has said, or `null`. For a piece already in the collection it holds the record. For one in review it can hold `kind: "banknote"` (they chose Banknote in the camera) and `owner_says`, whatever they typed under "Re-estimate". Treat it as correct and complete the rest.
- Answer `200` with the guess, or with `{ "guess": { ... } }`, within two minutes.

The second task asks for another fun fact:

```json
{ "protocol": "coin-atlas/1", "task": "fact", "known": { "name": "2 Kroner", "issuer": "Norway", "year": "1957" }, "already_told": ["..."] }
```

Answer `{ "fact": "One or two sentences." }`.

The address must be HTTPS and must allow the site through CORS, including the preflight `OPTIONS` request:

```
Access-Control-Allow-Origin: https://<your GitHub Pages host>
Access-Control-Allow-Headers: content-type, authorization
Access-Control-Allow-Methods: POST, OPTIONS
```

## Queue (Firestore)

New scans are documents in `sharedApps/coin-atlas/entries`. The ones for you have:

```
status        "review"
agent.status  "waiting"
items[0].photos  [{ url, side: "front" | "back", round, turn }]
items[0].type    "coin" | "bill"
said             what the owner told you about it, if anything
```

`url` is a Firebase Storage download link, or a small `data:` image if the upload failed.

1. Listen for documents where `agent.status == "waiting"`, and check that `status` is `review`.
2. Look at the photos and build a guess.
3. Update only these fields:

```js
await updateDoc(entry, { guess, agent: { status: "done" } });
// or, if you could not tell:
await updateDoc(entry, { agent: { status: "failed", error: "One short sentence for the owner." } });
```

Do not change `status`, `items` or the country fields. The app sets those when a person confirms. "Tell me something else about it" on an item is not available in this mode, because it needs an answer straight away.

The agent needs write access to Firestore: a service account (keep it on the agent's machine, never in this repository) or a signed-in user.

## Devon

The app sends the scan to `agent/relay.mjs`, a small public doorway, which passes it to `agent/server.py` on Devon's private machine. The answer goes back to the phone, and the phone saves it for review.

- There is no key to set up, and Devon has no access to the database.
- The app attaches your Google sign-in. `server.py` checks Google's signature, the project, the expiry, and that the email is on a list kept on that machine (`COIN_ATLAS_ALLOW`, one per line).
- `DEVON_URL` in `src/lib/identify.js` is the doorway's address. While it is empty the choice is hidden.
- The doorway is the Railway service `coin-relay`: the `node:24-alpine` image running a copy of `relay.mjs` held in the `RELAY_B64` variable. Railway is not connected to this repository, so after changing `relay.mjs`, update that variable and redeploy.

```
python3 -m unittest discover -s agent
```

## Photos

Photos stay with a piece once it is approved: they are what the cabinet shows. They are deleted from Storage only when a scan is discarded or retaken. Pieces approved while photos were briefly deleted on approval (24 and 25 December 2026) have none; open one to photograph it again.

## Exchange rates

The agent has no part in these. For a piece whose country still uses that money (`src/data/currencies.js`: code, first year of the present unit, names), the app shows its face value in US dollars at the latest daily rate, from the free [currency-api](https://github.com/fawazahmed0/exchange-api). Old units, such as markka or pre-2005 lei, show none. Only the day's list of rates is requested; nothing about the collection is sent.

## Trying it

Open the app with `?sample` for a cabinet that lives in memory only. With "Claude" or "My agent" set up, the sample scans go to your real agent, so you can test without touching the collection. Queue mode needs the real database.
