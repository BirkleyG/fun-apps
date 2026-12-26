import React, { memo } from "react";
import { artId } from "../lib/data";
import { bookLook } from "../lib/palette";

const range = (n) => Array.from({ length: n }, (_, i) => i);
const polar = (cx, cy, r, deg) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)].map((v) => v.toFixed(1)).join(",");
const burst = (cx, cy, r1, r2, n, off = 0) => range(n * 2).map((i) => polar(cx, cy, i % 2 ? r2 : r1, (i * 180) / n + off)).join(" ");

// Art is drawn on a 200 x 200 square. a = accent, b = second, d = deep shade, s = soft shade.
const ABSTRACT = [
  // rising sun over bands
  ({ a, b, d }) => (<>
    <circle cx="100" cy="104" r="68" fill={a} />
    <rect y="104" width="200" height="96" fill={d} />
    {range(4).map((i) => <rect key={i} x={16 + i * 13} y={118 + i * 20} width={168 - i * 26} height="9" fill={i % 2 ? b : a} />)}
  </>),
  // quarter circles in a grid
  ({ a, b, s, h }) => range(16).map((i) => {
    const x = (i % 4) * 50, y = Math.floor(i / 4) * 50, t = (h >>> i) & 3;
    const d = [`M${x} ${y}h50a50 50 0 0 1-50 50z`, `M${x + 50} ${y}v50a50 50 0 0 1-50-50z`, `M${x + 50} ${y + 50}h-50a50 50 0 0 1 50-50z`, `M${x} ${y + 50}v-50a50 50 0 0 1 50 50z`][t];
    return <path key={i} d={d} fill={[a, b, s][(i * 5 + (h >>> 4)) % 3]} />;
  }),
  // nested arches
  ({ a, b, d, s }) => [92, 72, 52, 32, 14].map((r, i) => <path key={r} d={`M${100 - r} 200V${106}a${r} ${r} 0 0 1 ${r * 2} 0V200z`} fill={[a, d, b, s, a][i]} />),
  // tilted blocks
  ({ a, b, d, s }) => (<g transform="rotate(-24 100 100)">
    <rect x="-40" y="24" width="190" height="30" fill={a} />
    <rect x="50" y="62" width="230" height="30" fill={b} />
    <rect x="-40" y="100" width="150" height="30" fill={s} />
    <rect x="86" y="138" width="230" height="30" fill={a} />
    <rect x="-40" y="176" width="210" height="30" fill={d} />
  </g>),
  // overlapping discs
  ({ a, b, d }) => (<>
    <circle cx="70" cy="80" r="62" fill={a} />
    <circle cx="136" cy="124" r="62" fill={b} />
    <path d="M97.6 135.5A62 62 0 0 1 108.4 68.5 62 62 0 0 1 131.7 80 62 62 0 0 1 97.6 135.5z" fill={d} />
  </>),
  // column of half circles
  ({ a, b, d }) => range(4).map((i) => (<React.Fragment key={i}>
    <path d={`M50 ${i * 50}a50 50 0 0 0 100 0z`} fill={i % 2 ? b : a} />
    <circle cx="100" cy={i * 50 + 14} r="7" fill={d} />
  </React.Fragment>)),
];

const ART = {
  stack: ({ a, b, d, s }) => [[34, 128, a], [22, 150, b], [46, 118, s], [28, 142, a], [40, 126, d], [18, 160, b]].map(([x, w, c], i) => (
    <g key={i}><rect x={x} y={28 + i * 29} width={w} height="26" rx="3" fill={c} /><rect x={x + 14} y={28 + i * 29} width="7" height="26" fill={i % 2 ? a : d} opacity=".7" /></g>
  )),
  bookmark: ({ a, b, s }) => [[24, 150, a], [62, 186, b], [100, 120, s], [138, 170, a]].map(([x, h, c]) => <path key={x} d={`M${x} 0h30v${h}l-15-15-15 15z`} fill={c} />),
  moon: ({ a, d, s }) => (<>
    <rect width="200" height="200" fill={d} />
    <circle cx="104" cy="84" r="58" fill={a} />
    <circle cx="128" cy="70" r="50" fill={d} />
    <path d="M0 162c36-26 62-20 96-6s66 14 104-12v56H0z" fill={s} />
    {[[24, 34], [26, 104], [166, 30], [178, 104], [152, 128]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill={a} />)}
  </>),
  spark: ({ a, b, d }) => (<>
    <polygon points={burst(100, 100, 128, 44, 14)} fill={d} />
    <polygon points={burst(100, 100, 92, 34, 14, 6)} fill={a} />
    <circle cx="100" cy="100" r="22" fill={b} />
  </>),
  map: ({ a, b, d }) => (<>
    {[88, 72, 56, 40, 25].map((r, i) => <path key={r} transform={`translate(${96 + i * 4} ${104 - i * 5}) scale(${r / 100})`} d="M-96-20C-92-78-40-104 14-94S112-50 98 8 62 98 0 96-101 38-96-20z" fill={i % 2 ? d : i === 4 ? a : "none"} fillOpacity={i % 2 ? 0.55 : 1} stroke={a} strokeWidth={300 / r} />)}
    <path d="M20 176c34-8 40-40 70-44s34-28 26-42" fill="none" stroke={b} strokeWidth="5" strokeDasharray="1 11" strokeLinecap="round" />
  </>),
  castle: ({ a, b, d }) => (<>
    <circle cx="142" cy="58" r="34" fill={a} />
    <path d="M0 200v-34l44-24 40 18 58-30 58 34v36z" fill={d} />
    <path d="M48 176V96h9v8h9v-8h9v8h9v-8h9v28h14V66l14-26 14 26v58h14V96h9v8h9v-8h9v80z" fill={b} />
    <path d="M90 176v-20a14 14 0 0 1 28 0v20z" fill={d} /><rect x="117" y="76" width="8" height="16" rx="4" fill={d} />
  </>),
  planet: ({ a, b, d, on }) => (<>
    <rect width="200" height="200" fill={d} />
    <circle cx="100" cy="100" r="52" fill={a} />
    <path d="M51 82a52 52 0 0 1 96-4c-30 12-62 14-96 4z" fill={b} />
    <g transform="rotate(-22 100 100)"><path d="M12 100c0 34 176 34 176 0-6 18-170 18-176 0z" fill={on} /></g>
    {[[24, 30], [170, 26], [36, 168], [176, 160], [122, 22]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill={on} />)}
  </>),
  leaf: ({ a, b, d }) => (<>
    <path d="M100 206V18" stroke={d} strokeWidth="5" />
    {range(5).map((i) => { const y = 188 - i * 33, w = 78 - i * 9; return (<React.Fragment key={i}>
      <path d={`M100 ${y}c${w * 0.2}-${w * 0.7} ${w * 0.7}-${w * 0.8} ${w}-${w * 0.7}-${w * 0.1} ${w * 0.5}-${w * 0.5} ${w * 0.8}-${w} ${w * 0.7}z`} fill={i % 2 ? b : a} />
      <path d={`M100 ${y}c-${w * 0.2}-${w * 0.7}-${w * 0.7}-${w * 0.8}-${w}-${w * 0.7} ${w * 0.1} ${w * 0.5} ${w * 0.5} ${w * 0.8} ${w} ${w * 0.7}z`} fill={i % 2 ? a : b} />
    </React.Fragment>); })}
  </>),
  heart: ({ a, b, d }) => [[1.12, d], [0.84, a], [0.5, b]].map(([k, c]) => <path key={k} transform={`translate(100 104) scale(${k})`} d="M0 78C-58 38-84 8-80-26c4-38 58-50 80-10 22-40 76-28 80 10C84 8 58 38 0 78z" fill={c} />),
  key: ({ a, b, d }) => (<>
    <circle cx="100" cy="62" r="78" fill={d} />
    <path fillRule="evenodd" d="M100 14a46 46 0 0 1 12 90.400v78h-24v-78A46 46 0 0 1 100 14zm0 26a20 20 0 1 0 0 40 20 20 0 0 0 0-40z" fill={a} />
    <path d="M112 134h28v14h-28zM112 160h38v14h-38z" fill={b} />
  </>),
  lamp: ({ a, b, d }) => (<>
    <path d="M70 84h60l70 116H0z" fill={a} opacity=".9" />
    <path d="M100 0v36" stroke={b} strokeWidth="5" />
    <path d="M100 32a48 48 0 0 1 48 52H52a48 48 0 0 1 48-52z" fill={b} />
    <circle cx="100" cy="88" r="13" fill={d} />
    <path d="M58 174l42 10 42-10v14l-42 10-42-10z" fill={d} />
  </>),
  wave: ({ a, b, d, s }) => (<>
    <circle cx="142" cy="50" r="30" fill={a} />
    {[[78, s], [106, b], [134, a], [162, d]].map(([y, c], i) => <path key={y} transform={`translate(${-i * 22} 0)`} d={`M-20 ${y}q25-30 50 0t50 0 50 0 50 0 50 0 50 0V210H-20z`} fill={c} />)}
  </>),
  crown: ({ a, b, d }) => (<>
    <rect y="138" width="200" height="62" fill={d} />
    <path d="M34 150L22 62l42 36 36-60 36 60 42-36-12 88z" fill={a} />
    <rect x="34" y="150" width="132" height="16" fill={b} />
    {[[22, 58], [100, 34], [178, 58]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="9" fill={b} />)}
  </>),
  flask: ({ a, b, d, on }) => (<>
    <circle cx="100" cy="118" r="82" fill={d} />
    <path d="M84 22h32v58l46 82a14 14 0 0 1-12 20H50a14 14 0 0 1-12-20l46-82z" fill={on} opacity=".9" />
    <path d="M64 116h72l26 46a14 14 0 0 1-12 20H50a14 14 0 0 1-12-20z" fill={a} />
    <rect x="76" y="14" width="48" height="12" rx="3" fill={b} />
    <circle cx="88" cy="150" r="9" fill={b} /><circle cx="114" cy="138" r="6" fill={b} /><circle cx="104" cy="98" r="5" fill={a} />
  </>),
  compass: ({ a, b, d, on }) => (<>
    <circle cx="100" cy="100" r="86" fill={d} /><circle cx="100" cy="100" r="72" fill="none" stroke={a} strokeWidth="3" strokeDasharray="2 9.300" />
    <polygon points={burst(100, 100, 50, 14, 4, 45)} fill={on} opacity=".55" />
    <polygon points={burst(100, 100, 78, 16, 4)} fill={a} />
    <path d="M100 100V22l11.300 66.700zM100 100h78l-66.700 11.300zM100 100v78l-11.300-66.700zM100 100H22l66.700-11.300z" fill={b} />
  </>),
};

export function Art({ id, look }) {
  const c = { a: look.accent, b: look.second, d: look.deep, s: look.soft, on: look.on, h: look.h };
  const draw = ART[artId(id)] || ABSTRACT[look.h % ABSTRACT.length];
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="200" height="200" fill={look.base} />
      {draw(c)}
    </svg>
  );
}

const FACES = ["f-jost", "f-serif", "f-gothic"];

// Decorative by default: whatever wraps a cover carries the accessible name.
export const Cover = memo(function Cover({ book, genres, className = "" }) {
  const look = bookLook(book, genres);
  const title = book.title || "Untitled";
  const band = (look.h >>> 7) % 3; // title on cover colour, on the accent, or on paper
  const bg = band === 0 ? look.base : band === 1 ? look.accent : "#f6f4ef";
  const fg = band === 0 ? look.on : band === 1 ? look.onAccent : "#16161a";
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const n = title.length;
  const size = n > 44 ? "xs" : n > 22 || longest > 12 ? "s" : n > 15 || longest > 9 ? "m" : n > 9 ? "l" : "xl";
  return (
    <span className={`cover ${FACES[(look.h >>> 11) % 3]} size-${size} ${(look.h >>> 14) % 2 ? "flip" : ""} ${className}`} aria-hidden="true">
      <span className="cover-in">
        <span className="cover-band" style={{ background: bg, color: fg }}>
          <b>{title}</b>
          <i>{book.author || ""}</i>
        </span>
        <span className="cover-art"><Art id={book.icon} look={look} /></span>
      </span>
    </span>
  );
});

export function spineSize(book, pagesPerMinute = 1.5) {
  const pages = book.format === "audible" ? (book.totalMinutes || 0) * pagesPerMinute : book.totalPages || 0;
  const h = bookLook(book).h;
  return { width: Math.round(Math.max(36, Math.min(78, 22 + pages / 13))), height: 178 + (h % 6) * 8 };
}

export const Spine = memo(function Spine({ book, genres, pagesPerMinute, onClick }) {
  const look = bookLook(book, genres);
  const { width, height } = spineSize(book, pagesPerMinute);
  const style = { width, height, background: look.base, color: look.on, "--a": look.accent, "--b": look.second };
  return (
    <span className="slot"><button className={`spine ${FACES[(look.h >>> 11) % 3]} deco-${(look.h >>> 16) % 4} ${width >= 46 ? "two-line" : book.title.length > 17 ? "tight" : ""}`} style={style} onClick={() => onClick(book)} aria-label={`${book.title} by ${book.author || "unknown author"}`} title={`${book.title}, ${book.author || ""}`}>
      <span>{book.title}</span>
    </button></span>
  );
});
