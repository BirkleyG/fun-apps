import { memo } from "react";

/* Five flat-colour places to fight in. Everything above HORIZON is sky. */
const PLACES = [
  { name: "The Meadow", sky: "#8fdcff", glow: "#c9f0ff", orb: "#ffe45c", far: "#79cf8a", mid: "#4fb86a", ground: "#7ddb62", spot: "#69c94f", cloud: "#ffffff", prop: "tree" },
  { name: "The Beach", sky: "#5fd0f5", glow: "#a8ecff", orb: "#fff1a8", far: "#2aa9e0", mid: "#1c8fd0", ground: "#ffdf94", spot: "#f6cb70", cloud: "#ffffff", prop: "palm" },
  { name: "The Desert", sky: "#ffb27a", glow: "#ffd3a1", orb: "#fff0c2", far: "#e8785a", mid: "#cf5b4c", ground: "#f7a95e", spot: "#ea9348", cloud: "#ffe2c4", prop: "cactus" },
  { name: "The Snow", sky: "#a9c8ff", glow: "#d5e4ff", orb: "#ffffff", far: "#8aa9ea", mid: "#6f90dc", ground: "#eef5ff", spot: "#d6e4fb", cloud: "#ffffff", prop: "pine" },
  { name: "The Moon", sky: "#2b2466", glow: "#43389a", orb: "#7fd0ff", far: "#8d86c9", mid: "#746cb4", ground: "#c9c3ee", spot: "#b2abdf", cloud: "#5c51b8", prop: "crater" },
];
export const placeFor = (round) => Math.floor((Math.max(1, round) - 1) / 2) % PLACES.length;
export const placeName = (i) => PLACES[i].name;

const Prop = ({ kind, x, y, k, p }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    {kind === "tree" && <><rect x="-6" y="-34" width="12" height="36" rx="4" fill="#8a5a3c" /><circle cx="0" cy="-58" r="32" fill="#2f9e58" /><circle cx="-20" cy="-42" r="20" fill="#2f9e58" /><circle cx="20" cy="-42" r="20" fill="#27894b" /></>}
    {kind === "palm" && <><path d="M-4 2Q4-44 18-78l9 3Q14-40 8 2Z" fill="#a8703f" /><g fill="#23a05f"><path d="M22-78Q-14-104-34-70 0-84 22-78Z" /><path d="M22-78Q58-108 78-74 44-86 22-78Z" /><path d="M22-78Q16-120 52-124 34-104 22-78Z" /><path d="M22-78Q-10-70-14-42 2-66 22-78Z" /></g></>}
    {kind === "cactus" && <g fill="#3a9a62"><rect x="-11" y="-84" width="22" height="86" rx="11" /><path d="M-11-34h-14q-10 0-10-10v-18h12v14h12Z" /><path d="M11-24h16q10 0 10-10v-22H25v18H11Z" /></g>}
    {kind === "pine" && <><rect x="-5" y="-14" width="10" height="16" fill="#7a5a4c" /><path d="M0-96 30-52H16L38-12H-38L-16-52H-30Z" fill="#2f7f7a" /><path d="M0-96 14-76Q0-66-14-76Z" fill="#fff" /></>}
    {kind === "crater" && <><ellipse rx="46" ry="13" fill={p.mid} /><ellipse cy="4" rx="38" ry="9" fill={p.far} /></>}
  </g>
);

const LAYOUT = [[60, 268, 0.95], [168, 256, 0.6], [640, 256, 0.65], [752, 272, 1.05]];

function Scene({ place = 0, className = "" }) {
  const p = PLACES[place];
  const moon = place === 4;
  return (
    <svg className={`scene ${className}`} viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="800" height="600" fill={p.sky} />
      <ellipse cx="400" cy="262" rx="520" ry="130" fill={p.glow} />
      <circle cx="560" cy="92" r="46" fill={p.orb} />
      {moon && <><path d="M526 78q30-16 44 8t30 4q6 24-14 38-14-22-34-14t-26-36Z" fill="#6fce7c" />{Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 137) % 800} cy={(i * 61) % 215} r={1.4 + (i % 3)} fill="#fff" opacity=".8" />)}</>}
      {!moon && <g fill={p.cloud} className="clouds">
        <path d="M238 104q4-28 32-24 14-24 40-12 24-8 30 16 26 0 24 20Z" />
        <path d="M430 168q2-18 22-16 10-16 28-8 18-4 20 12 18 0 16 12Z" opacity=".85" />
        <path d="M92 158q2-20 24-18 12-18 32-8 18-6 22 12 18 2 16 14Z" opacity=".85" />
      </g>}
      <path d="M0 240Q90 176 190 226T390 214 590 222 800 190V320H0Z" fill={p.far} />
      <path d="M0 262Q120 218 250 250T520 244 800 232V330H0Z" fill={p.mid} />
      <path d="M0 268Q400 246 800 268V600H0Z" fill={p.ground} />
      <g fill={p.spot}>
        <ellipse cx="400" cy="372" rx="210" ry="26" /><ellipse cx="130" cy="430" rx="90" ry="15" /><ellipse cx="690" cy="446" rx="96" ry="16" />
        <ellipse cx="330" cy="500" rx="130" ry="19" /><ellipse cx="560" cy="560" rx="150" ry="20" /><ellipse cx="90" cy="556" rx="110" ry="16" />
      </g>
      {LAYOUT.map(([x, y, k], i) => <Prop key={i} kind={p.prop} x={x} y={y + (moon ? 26 : 0)} k={k} p={p} />)}
    </svg>
  );
}
export default memo(Scene);
