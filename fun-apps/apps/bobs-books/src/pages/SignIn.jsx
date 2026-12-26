import React from "react";
import { DEFAULT_GENRES } from "../lib/data";
import { sampleData } from "../lib/sample";
import { Cover } from "../components/Cover";

const wall = sampleData().books;

export default function SignIn({ error, busy, onSignIn, onSample }) {
  return (
    <main className="signin">
      <div className="signin-text">
        <h1>Bob's Books</h1>
        <p>Keep your place, see your pace, and give every book you read a cover worth shelving.</p>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn solid" onClick={onSignIn} disabled={busy}>{busy ? "Opening Google…" : "Sign in with Google"}</button>
        <button className="link" onClick={onSample}>Look around a sample library</button>
      </div>
      <div className="wall" aria-hidden="true">
        {[0, 1, 2, 3].map((c) => <div key={c}>{[0, 1, 2, 3, 4].map((r) => <Cover key={r} book={wall[(c * 5 + r) % wall.length]} genres={DEFAULT_GENRES} />)}</div>)}
      </div>
    </main>
  );
}
