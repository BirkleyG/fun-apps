/* Player names are always picked from here, never typed, so every name another
   player sees is one of ours. */
const FIRST = ["Soggy", "Turbo", "Sneaky", "Grumpy", "Cosmic", "Wobbly", "Spicy", "Tiny", "Mega", "Fancy", "Sleepy", "Feral", "Crunchy", "Royal", "Disco", "Haunted", "Salty", "Zesty", "Clumsy", "Mighty", "Secret", "Electric", "Dusty", "Bouncy"];
const LAST = [["🧇", "Waffle"], ["🥔", "Potato"], ["🥒", "Pickle"], ["🧦", "Sock"], ["🌮", "Taco"], ["🥐", "Croissant"], ["🦥", "Sloth"], ["🐧", "Penguin"], ["🦙", "Llama"], ["🥨", "Pretzel"], ["🧁", "Cupcake"], ["🦞", "Lobster"],
  ["🪿", "Goose"], ["🥟", "Dumpling"], ["🦕", "Dino"], ["🛼", "Skate"], ["🍌", "Banana"], ["🦔", "Hedgehog"], ["🧀", "Cheese"], ["🪩", "Disco Ball"], ["🐙", "Octopus"], ["🥑", "Avocado"], ["🦩", "Flamingo"], ["🍩", "Donut"]];

/** { name, e } for one of our names, or null for anything else. */
export function readName(name) {
  if (typeof name !== "string") return null;
  const cut = name.indexOf(" ");
  const last = LAST.find(([, n]) => n === name.slice(cut + 1));
  return FIRST.includes(name.slice(0, cut)) && last ? { name, e: last[0] } : null;
}
const shuffle = (list) => { const a = [...list]; for (let i = a.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** `n` names with nothing repeated between them. */
export const randomNames = (n) => { const f = shuffle(FIRST); return shuffle(LAST).slice(0, n).map(([e, l], i) => ({ e, name: `${f[i]} ${l}` })); };
