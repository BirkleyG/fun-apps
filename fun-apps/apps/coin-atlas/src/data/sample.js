import { BY_A2 } from "./countries";
import { HIST_BY_ID } from "./historical";

/* The sample cabinet. Real issues, drawn rather than photographed, so the app can be explored without signing in. */

const S = (issuer, face, year, metal, extra = {}) => ({ issuer, face, year, metal, ...extra });
const PIECES = [
  S("NO", "1 Krone", "1997", "nickel", { hole: 1, d: 21, g: 4.35, v: [0.1, 0.5], blurb: "The hole returned to Norway's one krone in 1997, reviving the pierced coins of the 1920s to 1950s. One side carries the crowned royal monogram of King Harald V, the other a bird and scrollwork." }),
  S("DK", "25 Øre", "1972", "nickel", { hole: 1, d: 23, g: 4.3, v: [0.1, 0.5], blurb: "Danish coins have used the centre hole since the 1920s so that similar denominations could be told apart by touch." }),
  S("SE", "1 Krona", "1984", "nickel", { d: 25, g: 7, v: [0.1, 0.5], blurb: "Carl XVI Gustaf appears with his motto, För Sverige i tiden: for Sweden, with the times." }),
  S("IS", "10 Krónur", "1984", "nickel", { d: 27.5, g: 8, v: [0.1, 0.5], blurb: "Four capelin swim across the reverse. Every modern Icelandic coin shows marine life, and the obverse carries the four guardian spirits of the island." }),
  S("IE", "1 Punt", "1990", "nickel", { d: 31, g: 10, v: [1, 4], blurb: "A red deer stag stands on the pound coin Ireland introduced in 1990, extending the animal series begun in 1928 under a committee chaired by W. B. Yeats." }),
  S("FR", "10 Francs", "1988", "nickel", { ring: "brass", d: 23, g: 6.5, v: [0.5, 2], blurb: "The winged Spirit of Liberty from the July Column in Paris, on one of the bimetallic coins that opened a new era for French coinage." }),
  S("FR", "1 Franc", "1960", "nickel", { d: 24, g: 6, v: [0.1, 0.5], blurb: "Oscar Roty's Sower first strode across French silver in 1897. She came back in 1960 for the new franc." }),
  S("IT", "500 Lire", "1982", "brass", { ring: "nickel", d: 25.8, g: 6.8, v: [0.5, 2], blurb: "The first bimetallic coin of the modern era made for everyday circulation. It also gives its value in Braille." }),
  S("IT", "100 Lire", "1956", "nickel", { d: 27.8, g: 8, v: [0.2, 3], blurb: "Minerva stands beside an olive tree. The coin circulated almost unchanged for decades." }),
  S("DE", "1 Mark", "1990", "nickel", { d: 23.5, g: 5.5, v: [0.6, 1.5], blurb: "The Bundesbank still exchanges Deutsche Marks for euros, with no end date." }),
  S("hist:east-germany", "1 Mark", "1982", "aluminium", { d: 25, g: 2.5, v: [0.5, 3], blurb: "Struck in aluminium, and light enough to be nicknamed the aluminium chip. The hammer and compass ring of the East German arms fills the obverse." }),
  S("hist:soviet-union", "1 Ruble", "1964", "nickel", { d: 27, g: 7.5, v: [0.5, 4], blurb: "The rouble of the 1961 reform, when one new rouble replaced ten old ones." }),
  S("hist:soviet-union", "15 Kopeks", "1961", "nickel", { d: 19.6, g: 2.5, v: [0.1, 1] }),
  S("hist:yugoslavia", "10 Dinara", "1978", "nickel", { d: 28, g: 9.8, v: [0.2, 1], blurb: "Six torches burn as one flame in the arms, one for each republic of the federation." }),
  S("hist:rhodesia", "5 Cents", "1975", "nickel", { d: 19.5, g: 2.3, v: [0.5, 3], blurb: "The flame lily, a national flower that outlasted the name of the country: it is still Zimbabwe's emblem." }),
  S("CH", "1/2 Franc", "1968", "nickel", { d: 18.2, g: 2.2, v: [0.55, 1.5], blurb: "Helvetia has stood on this design since 1875. Coins from the 1960s can still turn up in Swiss pockets." }),
  S("ES", "25 Pesetas", "1992", "brass", { hole: 1, d: 19.5, g: 4.25, v: [0.1, 1] }),
  S("PT", "200 Escudos", "1991", "brass", { ring: "nickel", d: 28, g: 9.8, v: [0.5, 2] }),
  S("GR", "10 Drachmai", "1982", "nickel", { d: 26, g: 7.5, v: [0.2, 1], blurb: "Democritus of Abdera on one side, and the atom he argued for on the other." }),
  S("PL", "10 Złotych", "1975", "nickel", { d: 25, g: 7.7, v: [0.2, 1] }),
  S("TR", "1 Lira", "2009", "nickel", { ring: "brass", d: 26, g: 8.2, v: [0.05, 0.5] }),
  S("EG", "5 Piastres", "1984", "brass", { d: 23, g: 4.9, v: [0.1, 0.5], blurb: "The pyramids of Giza, dated in both the Islamic and the Gregorian calendars." }),
  S("MA", "1 Dirham", "1987", "nickel", { d: 24, g: 6, v: [0.1, 0.5] }),
  S("KE", "1 Shilling", "1980", "nickel", { d: 27.8, g: 8, v: [0.2, 1] }),
  S("ZA", "2 Rand", "1989", "nickel", { d: 23, g: 5.5, v: [0.2, 1], blurb: "The greater kudu, on the coin that took over from the two rand note in 1989." }),
  S("ZA", "1 Cent", "1970", "bronze", { d: 19, g: 3, v: [0.05, 0.5], blurb: "A pair of Cape sparrows on a branch." }),
  S("IN", "1 Rupee", "1985", "nickel", { d: 26, g: 6, v: [0.1, 1] }),
  S("IN", "10 Rupees", "2011", "nickel", { ring: "brass", d: 27, g: 7.7, v: [0.15, 1] }),
  S("SG", "1 Dollar", "1988", "brass", { d: 22.4, g: 6.3, v: [0.75, 1.5], blurb: "The periwinkle, inside an eight-sided frame struck into a round coin." }),
  S("JP", "5 Yen", "1994", "brass", { hole: 1, d: 22, g: 3.75, v: [0.05, 0.2], blurb: "The rice, the water and the gear stand for farming, fishing and industry. Go-en also sounds like the word for a good connection, so it is a favourite offering at shrines." }),
  S("JP", "50 Yen", "1975", "nickel", { hole: 1, d: 21, g: 4, v: [0.35, 0.6] }),
  S("JP", "100 Yen", "1964", "silver", { d: 22.6, g: 4.8, v: [3, 8], blurb: "Silver, with the Olympic flame and rings, for the Tokyo Games of 1964." }),
  S("KR", "100 Won", "1983", "nickel", { d: 24, g: 5.4, v: [0.08, 0.3], blurb: "Admiral Yi Sun-sin, who held off the Japanese fleet in the 1590s with turtle ships." }),
  S("CN", "1 Yuan", "1995", "nickel", { d: 25, g: 6.1, v: [0.15, 1] }),
  S("TH", "10 Baht", "1994", "brass", { ring: "nickel", d: 26, g: 8.5, v: [0.3, 0.6], blurb: "The spires of Wat Arun, the Temple of Dawn, across the river in Bangkok." }),
  S("hist:french-indochina", "10 Cents", "1941", "nickel", { d: 24, g: 4.5, v: [1, 6] }),
  S("AU", "50 Cents", "1977", "nickel", { d: 31.5, g: 15.6, v: [0.35, 2] }),
  S("AU", "1 Dollar", "1984", "brass", { d: 25, g: 9, v: [0.65, 2], blurb: "Five kangaroos, on the coin that replaced Australia's dollar note in 1984." }),
  S("NZ", "20 Cents", "1990", "nickel", { d: 28.6, g: 11.3, v: [0.1, 1] }),
  S("FJ", "20 Cents", "1981", "nickel", { d: 28.5, g: 11.3, v: [0.2, 1], blurb: "A tabua, a polished whale's tooth given to seal promises, marriages and apologies." }),
  S("CA", "1 Dollar", "1987", "brass", { d: 26.5, g: 7, v: [0.75, 2], blurb: "The loonie was meant to show a voyageur canoe. The master dies were lost on the way to Winnipeg, and the loon took its place." }),
  S("CA", "25 Cents", "1973", "nickel", { d: 23.9, g: 5.1, v: [0.2, 1], blurb: "Issued for the centenary of the Mounted Police." }),
  S("CA", "5 Cents", "1964", "nickel", { d: 21.2, g: 4.5, v: [0.05, 0.5] }),
  S("CA", "10 Cents", "1957", "silver", { d: 18, g: 2.3, v: [1.5, 4], blurb: "Eighty percent silver, with the schooner Bluenose under full sail." }),
  S("MX", "1 Peso", "1984", "nickel", { d: 24.5, g: 6, v: [0.1, 1] }),
  S("MX", "20 Centavos", "1974", "nickel", { d: 20, g: 3, v: [0.05, 0.5] }),
  S("BR", "1 Real", "2002", "nickel", { ring: "brass", d: 27, g: 7, v: [0.2, 1] }),
  S("AR", "50 Centavos", "1994", "brass", { d: 25.2, g: 5.8, v: [0.05, 0.5] }),
  S("PE", "1 Sol", "1971", "brass", { d: 21, g: 3.3, v: [0.2, 1], blurb: "The sol de oro, which inflation retired in 1985." }),
  S("CL", "100 Pesos", "1984", "bronze", { d: 27, g: 9.2, v: [0.1, 0.5] }),
  S("hist:czechoslovakia", "100 Korun", "1961", "", { kind: "bill", v: [1, 6] }),
  S("EG", "10 Pounds", "2005", "", { kind: "bill", v: [0.5, 3] }),
  S("VN", "5000 Dong", "1991", "", { kind: "bill", v: [0.2, 1] }),
  ...["1967", "1971", "1977", "1983", "1988", "1996", "1998", "2008", "2012", "2015", "2016"].map((y, i) => S("GB", ["1 Penny", "2 Pence", "5 Pence", "1 Pound", "20 Pence", "50 Pence", "2 Pounds", "1 Penny", "10 Pence", "2 Pounds", "1 Pound"][i], y, i % 4 === 0 || i === 1 ? "bronze" : i % 4 === 3 ? "brass" : "nickel", { v: [0.05 + i * 0.1, 0.5 + i * 0.4] })),
];
const STATES = "Delaware Pennsylvania New_Jersey Georgia Connecticut Massachusetts Maryland South_Carolina New_Hampshire Virginia New_York North_Carolina Rhode_Island Vermont Kentucky Tennessee Ohio Louisiana Indiana Mississippi Illinois Alabama Maine Missouri Arkansas Michigan Florida Texas Iowa Wisconsin California Minnesota Oregon Kansas West_Virginia Nevada Nebraska Colorado North_Dakota South_Dakota Montana Washington Idaho Wyoming Utah Oklahoma New_Mexico Arizona Alaska Hawaii".split(" ");
STATES.forEach((s, i) => PIECES.push(S("US", "1/4 Dollar", String(1999 + Math.floor(i / 5)), "nickel", { title: `Quarter Dollar, ${s.replace("_", " ")}`, d: 24.3, g: 5.67, v: [0.25, 1], blurb: i ? "" : "Caesar Rodney rides through a thunderstorm to cast Delaware's vote for independence. This was the first of the fifty State Quarters, released in the order the states joined the Union." })));

const resolve = (code) => {
  if (code.startsWith("hist:")) {
    const h = HIST_BY_ID.get(code.slice(5));
    return { name: h.name, fields: { isHistorical: true, countryId: null, entityId: h.id, entityName: h.name, appliesTo: h.applies } };
  }
  const c = BY_A2.get(code);
  return { name: c.name, fields: { isHistorical: false, countryId: c.id, entityId: null, entityName: c.name, appliesTo: [] } };
};
const METAL = { nickel: "Copper-nickel", brass: "Aluminium bronze", bronze: "Bronze", silver: "Silver", aluminium: "Aluminium", copper: "Copper" };
export const artFor = (p) => ({ kind: p.kind || "coin", face: p.face, year: p.year, metal: p.metal, ring: p.ring, hole: p.hole, legend: resolve(p.issuer).name });
const photo = (p, side) => ({ side, sample: artFor(p) });

export function sampleEntries() {
  return PIECES.map((p, i) => ({
    id: `sample-${i}`, date: new Date(Date.UTC(2026, 10, 1 + (i % 28), 12, i % 60)).toISOString(),
    contributorId: i % 3 ? "you" : "dad", contributorName: i % 3 ? "You" : "Dad", ...resolve(p.issuer).fields, photos: [],
    items: [{
      id: "a", type: p.kind || "coin", denomination: p.title || p.face, year: p.year, circa: false,
      metal: p.kind === "bill" ? "Cotton paper" : p.ring ? `Bimetallic: ${METAL[p.metal].toLowerCase()} centre, ${METAL[p.ring].toLowerCase()} ring` : METAL[p.metal],
      weight: p.g ?? null, diameter: p.d ?? null, blurb: p.blurb || "", notes: i === 0 ? "Dad's trip, 1998" : "",
      value: p.v ? { low: p.v[0], high: p.v[1], basis: "collector estimate", confidence: "low" } : null,
      photos: i % 17 === 8 ? [photo(p, "front")] : [photo(p, "front"), photo(p, "back")],
    }],
  }));
}

/* ---- the sample tray: new pieces to scan, with the answers an agent would give ---- */

const TRAY = [
  S("NL", "2½ Gulden", "1980", "nickel", { c: 0.97, v: [1, 3], d: 29, g: 10, blurb: "The rijksdaalder, a Dutch denomination with roots in the 1580s, in its last guilder form." }),
  S("BE", "20 Francs", "1981", "brass", { c: 0.95, v: [0.3, 1], d: 25.7, g: 8.5 }),
  S("AT", "10 Schilling", "1974", "nickel", { c: 0.96, v: [0.7, 1.5], d: 26, g: 6.2, blurb: "A woman in a Wachau bonnet. Austria still redeems schilling coins for euros without a deadline." }),
  S("HU", "10 Forint", "1985", "brass", { c: 0.94, v: [0.2, 1], d: 28, g: 8.8 }),
  S("hist:czechoslovakia", "1 Koruna", "1962", "brass", { c: 0.93, v: [0.2, 1], d: 23, g: 4, blurb: "A kneeling woman plants a linden tree. Marie Uchytilová's design stayed in use for more than thirty years." }),
  S("ID", "100 Rupiah", "1978", "nickel", { c: 0.92, v: [0.1, 1], d: 28.5, g: 7 }),
  S("PH", "1 Peso", "1985", "nickel", { c: 0.91, v: [0.1, 1], d: 28.5, g: 9.5 }),
  S("TN", "1 Dinar", "1990", "nickel", { c: 0.62, v: [0.3, 2], doubt: "The date is worn. Check the last two digits.", circa: true, alt: [["1 Dinar", "TN", "1988", "Smaller date under the portrait"], ["1 Dinar", "DZ", "1987", "Algerian legend, star and crescent"]] }),
  S("JM", "1 Dollar", "1994", "nickel", { c: 0.95, v: [0.05, 0.5], d: 18.5, g: 2.9 }),
  S("GH", "50 Pesewas", "1967", "nickel", { c: 0.71, v: [0.5, 3], doubt: "Two similar issues. Compare the size.", alt: [["50 Pesewas", "GH", "1979", "Brass rather than copper-nickel"], ["20 Pesewas", "GH", "1967", "Noticeably smaller"]] }),
  S("MN", "50 Möngö", "1970", "nickel", { c: 0.93, v: [0.5, 2] }),
  S("SA", "50 Halala", "1987", "nickel", { c: 0.55, v: [0.1, 1], doubt: "Date is in the Hijri calendar and partly worn.", circa: true, alt: [["50 Halala", "SA", "1980", "Hijri date 1400"], ["50 Fils", "KW", "1985", "Shows a dhow under sail"]] }),
  S("hist:soviet-union", "10 Rubles", "1961", "", { kind: "bill", c: 0.96, v: [0.5, 3], blurb: "Lenin in profile on the red ten of the 1961 reform. It stayed in use almost until the Soviet Union itself was gone." }),
  S("hist:yugoslavia", "1000 Dinara", "1981", "", { kind: "bill", c: 0.93, v: [0.3, 2] }),
  S("FI", "5 Markkaa", "1993", "brass", { c: 0.97, v: [0.9, 2], d: 24.5, g: 5.5, blurb: "A Saimaa ringed seal, one of the rarest seals in the world, found only in one Finnish lake system." }),
  S("MN", "10,000 Tögrög", "2021", "", { kind: "bill", c: 0.96, v: [3, 6], blurb: "Genghis Khan has been on Mongolia's larger notes since 1993. Under Soviet influence his name could barely be spoken in public; three years after the peaceful revolution of 1990 he was back, on the money itself." }),
  S("ID", "50,000 Rupiah", "2016", "", { kind: "bill", c: 0.94, v: [3, 6], blurb: "I Gusti Ngurah Rai led Bali's resistance to the returning Dutch. In 1946 he and his men fought to the last at Marga, a death the Balinese call puputan. The island's airport carries his name." }),
  S("hist:soviet-union", "10 Rubles", "1961", "", { kind: "bill", c: 0.95, v: [0.5, 3], blurb: "The note of Khrushchev's 1961 reform, when ten old rubles became one new one. It stayed in use until the Soviet Union itself was nearly gone." }),
  S("VN", "20,000 Đồng", "2014", "", { kind: "bill", c: 0.93, v: [1, 2] }),
  S("hist:yugoslavia", "1000 Dinara", "1981", "", { kind: "bill", c: 0.92, v: [0.3, 2] }),
  S("KE", "200 Shillings", "2019", "", { kind: "bill", c: 0.95, v: [2, 4], blurb: "Kenya's 2010 constitution banned portraits from the money, so the 2019 notes dropped the presidents who had been on them since independence." }),
];
export const notesArt = () => TRAY.slice(15).map(artFor);
export const noteArt = () => artFor(TRAY[15]);
export const trayArt = () => TRAY.slice(0, 14).map(artFor);
export const oneArt = () => artFor(TRAY[14]);

export const sampleGuess = (i) => {
  const p = TRAY[((i % TRAY.length) + TRAY.length) % TRAY.length];
  return {
    kind: p.kind || "coin", name: p.face, issuer_code: p.issuer.replace("hist:", ""), issuer_name: resolve(p.issuer).name,
    year: p.year, year_is_approximate: !!p.circa, metal: p.kind === "bill" ? "Cotton paper" : METAL[p.metal], weight_g: p.g ?? null, diameter_mm: p.d ?? null,
    blurb: p.blurb || "", value_low_usd: p.v[0], value_high_usd: p.v[1], value_basis: "collector estimate", value_confidence: "low",
    confidence: p.c, doubt: p.doubt || "",
    alternatives: (p.alt || []).map(([name, code, year, reason]) => ({ name, issuer_code: code, issuer_name: BY_A2.get(code).name, year, reason })),
  };
};
