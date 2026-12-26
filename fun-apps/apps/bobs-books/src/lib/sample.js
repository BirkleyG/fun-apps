import { addDays, today } from "./dates";
import { defaultSettings } from "./data";

// A made-up reading life for ?sample, always dated relative to today.
// title, author, genre, length, art, tags, start (days ago), days taken, rating, review
const B = [
  ["Moby-Dick", "Herman Melville", "Literary", 635, "wave", "classics, slow-burn", 24, 0, 0.62],
  ["The Time Machine", "H. G. Wells", "Science Fiction", 118, "planet", "classics", 5, 0, 0.55],
  ["The Hound of the Baskervilles", "Arthur Conan Doyle", "Mystery", 256, "moon", "page-turner", 9, 0, 0.36, "audible"],
  ["Dracula", "Bram Stoker", "Horror", 418, "castle", "classics", 52, 21, 4.5, "The diary format works far better than I expected. The Transylvania chapters are the best part by a mile."],
  ["Pride and Prejudice", "Jane Austen", "Romance", 432, "open-book", "favorite, re-read", 84, 25, 5, "Third time through and still the sharpest dialogue on the shelf."],
  ["The Art of War", "Sun Tzu", "Non-fiction", 112, "stack", "", 92, 5, 3],
  ["Treasure Island", "Robert Louis Stevenson", "Young Adult", 292, "compass", "page-turner", 112, 12, 4],
  ["Frankenstein", "Mary Shelley", "Horror", 280, "spark", "classics", 134, 17, 4.5],
  ["Alice's Adventures in Wonderland", "Lewis Carroll", "Children's", 176, "key", "gift", 146, 7, 4],
  ["Leaves of Grass", "Walt Whitman", "Poetry", 384, "leaf", "slow-burn", 190, 38, 3.5],
  ["The Count of Monte Cristo", "Alexandre Dumas", "Historical", 1276, "open-book", "favorite", 262, 66, 5, "Enormous, and I would not cut a page."],
  ["Walden", "Henry David Thoreau", "Non-fiction", 352, "open-book", "", 290, 22, 3],
  ["The War of the Worlds", "H. G. Wells", "Science Fiction", 192, "open-book", "classics", 306, 11, 4],
  ["The Prince", "Niccolò Machiavelli", "Biography", 140, "crown", "", -1],
  ["Middlemarch", "George Eliot", "Literary", 880, "open-book", "recommended", -1],
  ["The Turn of the Screw", "Henry James", "Thriller", 134, "lamp", "", -1],
  ["The Wonderful Wizard of Oz", "L. Frank Baum", "Fantasy", 260, "open-book", "", -1],
  ["Strange Case of Dr Jekyll and Mr Hyde", "Robert Louis Stevenson", "Thriller", 144, "flask", "borrowed", -1],
  ["Around the World in Eighty Days", "Jules Verne", "Historical", 252, "map", "", -1],
];

export function sampleData() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const now = today();
  const stamp = (day, h) => (day === now ? new Date(Date.now() - 1000 * sessions.length).toISOString() : new Date(`${day}T${String(h).padStart(2, "0")}:15`).toISOString());
  const books = [];
  const sessions = [];
  B.forEach(([title, author, genre, size, icon, tags, ago, took, last, extra], i) => {
    const id = `${"kqbxtmzd"[i % 8]}${i}sample`;
    const audio = extra === "audible";
    const total = audio ? 390 : size;
    books.push({
      id, title, author, genre, icon, tags, emoji: "",
      format: audio ? "audible" : "paged",
      totalPages: audio ? 0 : total,
      totalMinutes: audio ? total : 0,
      rating: took ? last : null,
      review: took && extra ? extra : "",
      createdAt: new Date(`${addDays(now, -Math.max(ago, 0) - 40 + i)}T12:00`).toISOString(),
    });
    if (ago < 0) return;
    const span = took || ago + 1;
    const goal = took ? total : Math.round(total * last);
    const days = [];
    for (let d = 0; d < span; d++) if (d === 0 || d === span - 1 || rnd() < 0.68) days.push(d);
    const weights = days.map(() => 0.5 + rnd());
    const all = weights.reduce((a, b) => a + b, 0);
    let acc = 0;
    days.forEach((d, k) => {
      acc += weights[k];
      const endValue = k === days.length - 1 ? goal : Math.round((goal * acc) / all);
      sessions.push({ id: `${id}s${k}`, bookId: id, date: stamp(addDays(now, d - ago), 19 + (k % 3)), endValue, durationMinutes: rnd() < 0.5 ? 20 + Math.round(rnd() * 50) : null, isCorrection: false });
    });
  });
  return {
    books, sessions,
    goals: [
      { id: "asample", name: "Winter reading", startDate: addDays(now, -55), endDate: addDays(now, 34), type: "pages", target: 1900 },
      { id: "csample", name: "Fifteen books in a year", startDate: addDays(now, -310), endDate: addDays(now, 54), type: "books", target: 15 },
    ],
    settings: defaultSettings(),
  };
}
