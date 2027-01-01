# Fun Apps Monorepo

This repo contains these Vite apps:

- Launcher app (apps/launcher)
- Bible Reading Tracker (apps/bible-tracker)
- Grade Estimator (apps/grade-estimator)
- Coin Atlas (apps/coin-atlas)
- Bob's Books (apps/bobs-books)
- Emoji Battle (apps/emoji-battle)

## Folder Structure

```
fun-apps/
  apps/
    launcher/
    bible-tracker/
    grade-estimator/
    coin-atlas/
    bobs-books/
    emoji-battle/
  README.md
```

## Launcher App

### Run Locally

```
cd apps/launcher
npm install
npm run dev
```

By default, the launcher links to the hosted app paths. For local development, point links to local dev servers:

```
# apps/launcher/.env
VITE_BIBLE_APP_URL=http://localhost:5174
VITE_GRADE_ESTIMATOR_URL=http://localhost:5175
VITE_COIN_ATLAS_URL=http://localhost:5176
VITE_BOBS_BOOKS_URL=http://localhost:5177
VITE_EMOJI_BATTLE_URL=http://localhost:5178
```

### Build

```
cd apps/launcher
npm run build
```

## Bible Tracker App

### Firebase Setup

1. Create a Firebase project.
2. Enable Authentication > Sign-in method > Google.
3. Create a Firestore database (in production or test mode).
4. Add a Web App in Firebase to get your config values.

Set environment variables:

```
# apps/bible-tracker/.env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

An example file is provided at `apps/bible-tracker/.env.example`.

### Run Locally

```
cd apps/bible-tracker
npm install
npm run dev
```

The Bible Tracker dev server runs on port 5174.

### Build

```
cd apps/bible-tracker
npm run build
```

### How it's organized

```
apps/bible-tracker/src/
  App.jsx              sign-in, loading/saving, top bar, tabs, celebrations
  pages/               Reading, Analytics, Discoveries, Settings
  components/          charts, sheets, new-plan flow, Bible Wrapped, confetti
  lib/                 dates (local time), plans, stats (all analytics), reminders, uploaded art
  art/                 the watercolor painter (bookArt.js) and each book's palette, symbol and epithet
  data/                the 66 books, the chronological plan, discoveries
```

Data lives in Firestore at `users/{uid}/apps/bible-tracker` (plans, readings, settings) and
`users/{uid}/apps/bible-tracker-reminders` (reminder times and this person's devices).

### Book artwork

Every book gets a generated watercolor painting (washes, vines, and the book's symbol). To use your
own art for any book, upload it from **Admin** (link at the bottom of the Fun Apps home page, or
`/fun-apps/#admin`). Uploaded images replace the generated ones right away. Removing one goes back to
the painting.

### Friends (one-time setup)

Friends, the Feed and nudges need the new blocks in `firestore.rules`. After deploying the app, publish
the rules: Firebase console → Firestore Database → Rules → paste the whole of `fun-apps/firestore.rules` →
Publish (or `firebase deploy --only firestore:rules` from `fun-apps/`). Until then the social tabs say
"Friends isn't switched on yet" and everything else works as before. No indexes are needed.

What friends can see lives apart from private reading data: `social/{uid}` (name, photo, time zone) and
`social/{uid}/days/{date}` (chapters, thoughts, reactions), plus `inviteCodes`, `friendRequests`,
`friendships` and `nudges`. Nudges also arrive as push notifications once the reminder secrets below
exist, for people who have reminders switched on.

Rules tests (needs Java): `cd scripts/rules-test && npm install && npm test`. App logic: `npm test` in
`apps/bible-tracker`.

### Reminders (one-time setup)

Reminders are Web Push notifications sent by the scheduled workflow
`.github/workflows/bible-reminders.yml` (every 10 minutes). Until the three secrets below exist it
does nothing, and the app tells people to use **Add to calendar** instead.

1. Generate a key pair (run anywhere with Node):
   `npx web-push generate-vapid-keys`
2. Firebase console → Project settings → **Service accounts** → **Generate new private key**.
3. GitHub → this repo → Settings → Secrets and variables → Actions → **New repository secret**, add:
   - `VITE_VAPID_PUBLIC_KEY`: the public key from step 1
   - `VAPID_PRIVATE_KEY`: the private key from step 1
   - `FIREBASE_SERVICE_ACCOUNT`: the entire JSON file from step 2
4. Re-run **Deploy GitHub Pages** (so the app is built with the public key), then turn on reminders
   in the Bible Tracker's Settings.

On iPhone, notifications only work from the Home Screen app (Share → Add to Home Screen, iOS 16.4+).

## Admin (asset library)

`/fun-apps/#admin`, also linked in the launcher footer. Sign in with Google. Access is granted by a
Firestore document, which only someone with Firebase console access can create:

1. Open the admin page and sign in. It shows your user ID.
2. Firebase console → Firestore → start collection `admins` → document ID = that user ID (add any field).
3. Deploy the rules once (from this `fun-apps/` folder): `firebase deploy --only firestore:rules,storage`.
   The first deploy may ask to let Storage rules read Firestore; say yes.

Uploads are resized in the browser (max 1600px, WebP), stored in Storage under `app-assets/{app}/`,
and listed in Firestore `appAssets/{app}`. To add another app's assets, add it to
`apps/launcher/src/admin/registry.ts`.

## Grade Estimator App

### Firebase Setup

This app also uses Firebase Authentication (Google) + Firestore and should use the same Firebase project as your other apps.

Set environment variables:

```
# apps/grade-estimator/.env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

An example file is provided at `apps/grade-estimator/.env.example`.

### Run Locally

```
cd apps/grade-estimator
npm install
npm run dev -- --port 5175
```

### Build

```
cd apps/grade-estimator
npm run build
```

## Coin Atlas App

Photograph the bare table, then the front, then the back, for one coin or note or a whole tray at once, say whether it is coins or banknotes, confirm what they are, and watch their countries fill with paint on a globe. Open it with `?sample` to explore a sample cabinet without signing in.

An AI agent can do the identification, the history and the value estimates. See `apps/coin-atlas/AGENT.md`.

### Firebase Setup

Coin Atlas uses Firebase Authentication (Google) + Firestore in the same shared `fun-apps` project.

Set environment variables:

```
# apps/coin-atlas/.env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

An example file is provided at `apps/coin-atlas/.env.example`.

### Run Locally

```
cd apps/coin-atlas
npm install
npm run dev
```

### Build

```
cd apps/coin-atlas
npm run build
```

## Bob's Books App

Log what you read, keep a place in every book, and chase goals in pages or books. Each book gets a generated cover from its genre colour, its id and the art chosen for it (`src/components/Cover.jsx`, `src/lib/palette.js`). Open it with `?sample` to explore a sample library without signing in.

```
apps/bobs-books/src/
  App.jsx        sign-in, loading/saving, navigation, dialogs
  pages/         Reading, Library, Goals, Settings, SignIn
  components/    covers and spines, forms, the book sheet, shared controls
  lib/           dates (local time), data (Firestore), library and goal maths, sample library
```

### Firebase Setup

Bob's Books uses Firebase Authentication (Google) + Firestore and should use the same shared `fun-apps` Firebase project.

Set environment variables:

```
# apps/bobs-books/.env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

An example file is provided at `apps/bobs-books/.env.example`.

### Run Locally

```
cd apps/bobs-books
npm install
npm run dev
```

### Build

```
cd apps/bobs-books
npm run build
```

## Emoji Battle App

An auto-battler. Each round you spend coins on emoji fighters and items, line up a team of five, and watch it fight.
Before a run you build a deck: four of twelve archetypes (Summoner, Tank, Grower, Healer and so on). Each is a line of four
emojis that do the same thing, harder each time (🐍 🐊 🦖 🐉). Two the same evolve; two different basics make a mix that does both
jobs and can evolve into either line. Every emoji only ever does one thing. Smashing adds both sides' stats and unlocks the result
in that run's shop. Every fighter costs 3 coins. Fielding 2, 3 or 4 of an archetype boosts them all. On rounds 2, 4, 6 and 8 you
pick one of three treats that bend the shop's rules. Unlocks reset each run; the sticker album remembers.

Solo opponents are teams people fielded in the same round of earlier runs, picked to match the difficulty's strength. Your own
are kept on the device; when signed in, they are shared and other players' teams are used first. If nothing fits, a house bot
shops its way to that round. Shared teams live in `emoji-battle-lobbies` as `past5-{uid}-{round}`, under the existing rules.
Names come from a fixed list, so nobody can type one in. The daily uses one deck and house opponents so everyone gets the same.
Modes: solo (three difficulties), a daily battle everyone shares, two players on one phone, and online.
Only online play and cloud progress need Firebase; everything else runs without it.

- `src/game/data.js`: fighters, items and recipes. Add or tweak things here.
- `src/game/battle.js`, `run.js`, `bot.js`: fight rules, shop rules, opponents. No UI in these.
- `npm run check`: plays thousands of random fights and shop turns looking for broken states.
- `npm run simulate`: reports win rates by round and by fighter. Run it after changing numbers.

### Firebase Setup

Emoji Battle uses Firebase Authentication (Google) + Firestore and should use the same shared `fun-apps` Firebase project.

Set environment variables:

```
# apps/emoji-battle/.env
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

An example file is provided at `apps/emoji-battle/.env.example`.

### Run Locally

```
cd apps/emoji-battle
npm install
npm run dev
```

### Build

```
cd apps/emoji-battle
npm run build
```

## Firestore Security Rules (Example)

Use per-user access rules similar to the following:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{userId} {
      allow read, write: if request.auth != null && request.auth.uid == userId;
      match /progress/{chapterId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
      match /events/{eventId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
      match /apps/{appId} {
        allow read, write: if request.auth != null && request.auth.uid == userId;
      }
    }
    match /sharedApps/{appId}/entries/{entryId} {
      allow read, write: if request.auth != null;
    }
    match /emoji-battle-lobbies/{lobbyId} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## Notes

- The launcher uses `VITE_BIBLE_APP_URL` to decide where to link. If unset, it defaults to `./bible-tracker/`.
- The launcher uses `VITE_GRADE_ESTIMATOR_URL` to decide where to link. If unset, it defaults to `./grade-estimator/`.
- This repository includes `.github/workflows/deploy-pages.yml`, which publishes:
  - Launcher at `/fun-apps/`
  - Bible Tracker at `/fun-apps/bible-tracker/`
  - Grade Estimator at `/fun-apps/grade-estimator/`
  - Coin Atlas at `/fun-apps/coin-atlas/`
  - Bob's Books at `/fun-apps/bobs-books/`
  - Emoji Battle at `/fun-apps/emoji-battle/`
- For GitHub Pages builds, set repository secrets for:
  - `VITE_FIREBASE_API_KEY`
  - `VITE_FIREBASE_AUTH_DOMAIN`
  - `VITE_FIREBASE_PROJECT_ID`
  - `VITE_FIREBASE_STORAGE_BUCKET`
  - `VITE_FIREBASE_MESSAGING_SENDER_ID`
  - `VITE_FIREBASE_APP_ID`
