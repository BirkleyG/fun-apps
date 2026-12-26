import React, { useMemo, useState } from "react";
import { MagnifyingGlass, Plus, X } from "@phosphor-icons/react";
import { fmtMinutes, plural } from "../lib/dates";
import { Cover, Spine } from "../components/Cover";
import { Bar, Btn, IconBtn, Segmented, Stars } from "../components/ui";

const SHELVES = [
  ["reading", "Reading now"],
  ["want", "Want to read"],
  ["finished", "Finished"],
];
const SORTS = {
  recent: "Recent",
  title: "Title",
  author: "Author",
  rating: "Rating",
  length: "Length",
};

function Tile({ book, ix, genres, onOpen }) {
  const m = ix.meta(book);
  return (
    <button className="tile" onClick={() => onOpen(book)}>
      <Cover book={book} genres={genres} />
      <b>{book.title}</b>
      <small>{book.author || "Unknown author"}</small>
      {m.status === "reading" && <span className="tile-meta"><Bar percent={m.percent} /><small>{m.percent}%</small></span>}
      {m.status === "finished" && (book.rating ? <Stars value={book.rating} size={15} /> : <small>Not rated</small>)}
      {m.status === "want" && <small>{book.format === "audible" ? fmtMinutes(m.total) : plural(m.total, "page")}</small>}
    </button>
  );
}

const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };

export default function Library({ ix, settings, genres, shelf, setShelf, onOpen, onAdd }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("recent");
  const [genre, setGenre] = useState("");
  const [minRating, setMinRating] = useState(0);
  const [view, setViewState] = useState(() => read("bobs-books-view", "covers"));
  const setView = (v) => { setViewState(v); try { localStorage.setItem("bobs-books-view", v); } catch { /* fine */ } };

  const rated = shelf === "finished" ? minRating : 0;
  const found = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return ix.books.filter((b) =>
      (!needle || [b.title, b.author, b.genre, b.tags].some((f) => f?.toLowerCase().includes(needle))) &&
      (!genre || b.genre === genre) && (!rated || (b.rating || 0) >= rated));
  }, [ix, q, genre, rated]);

  const when = (b) => { const m = ix.meta(b); return m.status === "finished" ? m.finishedAt : m.lastAt || b.createdAt || ""; };
  const by = {
    recent: (a, b) => String(when(b)).localeCompare(String(when(a))),
    title: (a, b) => a.title.localeCompare(b.title),
    author: (a, b) => (a.author || "").split(" ").pop().localeCompare((b.author || "").split(" ").pop()),
    rating: (a, b) => (b.rating || 0) - (a.rating || 0),
    length: (a, b) => (b.totalPages || b.totalMinutes || 0) - (a.totalPages || a.totalMinutes || 0),
  }[sort];
  const lists = Object.fromEntries(SHELVES.map(([k]) => [k, found.filter((b) => ix.meta(b).status === k).sort(by)]));
  const usedGenres = [...new Set(ix.books.map((b) => b.genre).filter(Boolean))].sort();
  const shown = SHELVES.filter(([k]) => (shelf === "all" || shelf === k) && lists[k].length);
  const clear = () => { setQ(""); setGenre(""); setMinRating(0); };

  return (
    <div className="wrap page">
      <div className="page-head"><h1>Library</h1><Btn kind="solid" icon={Plus} onClick={onAdd}>Add a book</Btn></div>
      {ix.books.length === 0 ? (
        <div className="blank"><h2>Your shelves are empty.</h2><p>Add a book and it gets a cover of its own, drawn from its genre and the art you choose.</p><Btn kind="solid" icon={Plus} onClick={onAdd}>Add your first book</Btn></div>
      ) : (<>
        <div className="tools">
          <div className="search">
            <MagnifyingGlass size={18} weight="bold" aria-hidden="true" />
            <input id="library-search" type="search" aria-label="Search the library" placeholder="Title, author, genre or tag" value={q} onChange={(e) => setQ(e.target.value)} />
            {q && <IconBtn icon={X} size={16} label="Clear search" onClick={() => setQ("")} />}
          </div>
          <Segmented label="Shelf" value={shelf} onChange={setShelf} options={[["all", "All", found.length], ["reading", "Reading", lists.reading.length], ["want", "Want", lists.want.length], ["finished", "Finished", lists.finished.length]]} />
          <div className="tools-end">
            {usedGenres.length > 1 && <select id="library-genre" aria-label="Genre" value={genre} onChange={(e) => setGenre(e.target.value)}><option value="">Every genre</option>{usedGenres.map((g) => <option key={g}>{g}</option>)}</select>}
            {shelf === "finished" && <select id="library-rating" aria-label="Lowest rating" value={minRating} onChange={(e) => setMinRating(Number(e.target.value))}><option value={0}>Any rating</option>{[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n === 5 ? "5 stars" : `${n}+ stars`}</option>)}</select>}
            <select id="library-sort" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, v]) => <option key={k} value={k}>Sort: {v}</option>)}</select>
            <Segmented label="View" value={view} onChange={setView} options={[["covers", "Covers"], ["spines", "Spines"]]} />
          </div>
        </div>
        {shown.length === 0 && <div className="blank"><h2>Nothing here.</h2><p>{q || genre || rated ? "No books match that search." : "This shelf is empty for now."}</p>{(q || genre || rated > 0) && <Btn onClick={clear}>Clear filters</Btn>}</div>}
        {shown.map(([key, label]) => (
          <section key={key} className="lib-section">
            <h2>{label}</h2>
            {view === "covers"
              ? <div className="tiles">{lists[key].map((b) => <Tile key={b.id} book={b} ix={ix} genres={genres} onOpen={onOpen} />)}</div>
              : <div className="shelf">{lists[key].map((b) => <Spine key={b.id} book={b} genres={genres} pagesPerMinute={settings.pagesPerMinute} onClick={onOpen} />)}</div>}
          </section>
        ))}
      </>)}
    </div>
  );
}
