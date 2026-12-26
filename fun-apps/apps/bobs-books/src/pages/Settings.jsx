import React, { useState } from "react";
import { Plus, SignOut, X } from "@phosphor-icons/react";
import { DEFAULT_GENRES, DEFAULT_GOAL_STATS, DEFAULT_TAGS, STAT_LABELS } from "../lib/data";
import { plural } from "../lib/dates";
import { Cover } from "../components/Cover";
import { Btn, IconBtn } from "../components/ui";

function Adder({ id, label, onAdd }) {
  const [v, setV] = useState("");
  return (
    <form className="adder" onSubmit={(e) => { e.preventDefault(); if (v.trim()) { onAdd(v.trim()); setV(""); } }}>
      <input id={id} aria-label={label} placeholder={label} value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" />
      <Btn type="submit" icon={Plus}>Add</Btn>
    </form>
  );
}

export default function Settings({ ix, settings, setSettings, user, sample, onSignOut }) {
  const genres = settings.genres || DEFAULT_GENRES;
  const tags = settings.tags || DEFAULT_TAGS;
  const stats = { ...DEFAULT_GOAL_STATS, ...(settings.goalStats || {}) };
  const set = (patch) => setSettings((p) => ({ ...p, ...patch }));
  const used = (g) => ix.books.filter((b) => b.genre === g).length;
  return (
    <div className="wrap page settings">
      <div className="page-head"><h1>Settings</h1></div>
      <section>
        <div><h2>Genres</h2><p>A genre's colour sets the covers and spines of every book in it.</p></div>
        <div>
          <ul className="genres">
            {genres.map((g) => (
              <li key={g.name}>
                <label title={`Change the colour of ${g.name}`}>
                  <input type="color" aria-label={`${g.name} colour`} value={g.color} onChange={(e) => set({ genres: genres.map((x) => (x.name === g.name ? { ...x, color: e.target.value } : x)) })} />
                  <Cover book={{ id: `genre-${g.name}`, title: g.name, genre: g.name }} genres={genres} />
                </label>
                <span><b>{g.name}</b><small>{used(g.name) ? plural(used(g.name), "book") : "No books"}</small></span>
                <IconBtn icon={X} size={16} label={`Remove ${g.name}`} onClick={() => set({ genres: genres.filter((x) => x.name !== g.name) })} />
              </li>
            ))}
          </ul>
          <Adder id="new-genre" label="New genre" onAdd={(name) => { if (!genres.some((g) => g.name.toLowerCase() === name.toLowerCase())) set({ genres: [...genres, { name, color: "#565d6b" }] }); }} />
        </div>
      </section>
      <section>
        <div><h2>Tags</h2><p>For anything a genre doesn't cover.</p></div>
        <div>
          <div className="chips">{tags.map((t) => <span key={t} className="chip removable">{t}<button aria-label={`Remove ${t}`} onClick={() => set({ tags: tags.filter((x) => x !== t) })}><X size={13} weight="bold" /></button></span>)}</div>
          <Adder id="new-tag" label="New tag" onAdd={(t) => { if (!tags.includes(t)) set({ tags: [...tags, t] }); }} />
        </div>
      </section>
      <section>
        <div><h2>Numbers</h2><p>How audiobooks and forecasts are worked out.</p></div>
        <div>
          <label className="slider"><span>Audiobook minutes count as <b>{settings.pagesPerMinute} {settings.pagesPerMinute === 1 ? "page" : "pages"}</b> each</span><input id="ppm" type="range" min=".5" max="5" step=".5" value={settings.pagesPerMinute} onChange={(e) => set({ pagesPerMinute: parseFloat(e.target.value) })} /></label>
          <label className="slider"><span>Forecast a book's finish from the last <b>{settings.projectionWindow} days</b></span><input id="window" type="range" min="3" max="30" value={settings.projectionWindow} onChange={(e) => set({ projectionWindow: parseInt(e.target.value, 10) })} /></label>
        </div>
      </section>
      <section>
        <div><h2>Goal pages</h2><p>Choose what each goal shows.</p></div>
        <div>{Object.entries(STAT_LABELS).map(([key, label]) => (
          <label key={key} className="toggle"><span>{label}</span><input type="checkbox" role="switch" checked={!!stats[key]} onChange={() => set({ goalStats: { ...stats, [key]: !stats[key] } })} /></label>
        ))}</div>
      </section>
      <section>
        <div><h2>Account</h2></div>
        <div className="account"><p>{sample ? "You're looking at the sample library. Nothing here is saved." : `Signed in as ${user?.email || user?.displayName || "you"}.`}</p><Btn icon={SignOut} onClick={onSignOut}>{sample ? "Leave the sample" : "Sign out"}</Btn></div>
      </section>
    </div>
  );
}
