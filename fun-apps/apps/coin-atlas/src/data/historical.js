// Issuers that no longer exist. Each is drawn as a hatched variant over today's territory.
// The ids are stored on entries (entityId), so never rename one.
// `paint` is an index into PIGMENTS. `part` names a cut in PARTS (globe/world.js) for states that held only part of a country.
const h = (id, name, years, applies, paint, part) => ({ id, name, years, applies, home: applies[0], paint, part });

export const HISTORICAL = [
  h("soviet-union", "Soviet Union", "1922–1991", [643, 804, 398, 860, 31, 268, 440, 428, 233, 112, 51, 762, 417, 498, 795], 0),
  h("russian-empire", "Russian Empire", "1721–1917", [643, 804, 112, 616, 246, 233, 428, 440, 268, 51, 31, 398], 3),
  h("yugoslavia", "Yugoslavia", "1918–2003", [688, 191, 705, 70, 807, 499], 1),
  h("czechoslovakia", "Czechoslovakia", "1918–1992", [203, 703], 2),
  h("east-germany", "East Germany", "1949–1990", [276], 6, "east"),
  h("west-germany", "West Germany", "1949–1990", [276], 4, "west"),
  h("weimar", "Weimar Republic", "1919–1933", [276], 4),
  h("german-reich", "German Reich", "1933–1945", [276], 7),
  h("german-empire", "German Empire", "1871–1918", [276], 4),
  h("prussia", "Kingdom of Prussia", "1701–1918", [276], 1),
  h("austro-hungarian", "Austria-Hungary", "1867–1918", [40, 348, 203, 703, 705, 191, 70], 2),
  h("ottoman-empire", "Ottoman Empire", "1299–1922", [792, 368, 400, 760, 422, 376, 275], 5),
  h("roman-empire", "Roman Empire", "27 BC – AD 476", [380, 300, 724, 250, 788], 0),
  h("byzantine-empire", "Byzantine Empire", "395–1453", [792, 300], 4),
  h("british-india", "British India", "1858–1947", [356, 586, 50], 6),
  h("french-indochina", "French Indochina", "1887–1954", [704, 418, 116], 1),
  h("dutch-east-indies", "Netherlands East Indies", "1816–1949", [360], 3),
  h("straits-settlements", "Straits Settlements", "1826–1946", [702, 458], 0),
  h("malaya", "Malaya & British Borneo", "1939–1967", [458, 702, 96], 0),
  h("ceylon", "Ceylon", "1815–1972", [144], 3),
  h("burma", "Burma", "1948–1989", [104], 7),
  h("south-vietnam", "South Vietnam", "1955–1975", [704], 3, "south-vietnam"),
  h("british-east-africa", "British East Africa", "1897–1966", [404, 834, 800], 6),
  h("british-west-africa", "British West Africa", "1907–1968", [566, 288, 694, 270], 0),
  h("french-west-africa", "French West Africa", "1895–1958", [686, 466, 562, 854, 384, 204, 324, 478], 1),
  h("rhodesia", "Rhodesia", "1965–1979", [716], 2),
  h("rhodesia-nyasaland", "Rhodesia & Nyasaland", "1953–1963", [716, 894, 454], 2),
  h("zaire", "Zaire", "1971–1997", [180], 3),
  h("belgian-congo", "Belgian Congo", "1908–1960", [180], 3),
  h("south-arabia", "South Arabia", "1962–1967", [887], 0, "south-yemen"),
  h("serbia-montenegro", "Serbia and Montenegro", "2003–2006", [688, 499], 1),
  h("united-arab-republic", "United Arab Republic", "1958–1971", [818, 760], 2),
  h("palestine-mandate", "Palestine (British Mandate)", "1920–1948", [376, 275], 3),
  h("french-equatorial-africa", "French Equatorial Africa", "1910–1958", [178, 266, 148, 140], 4),
  h("siam", "Siam", "1782–1939", [764], 2),
  h("british-honduras", "British Honduras", "1862–1973", [84], 6),
  h("british-guiana", "British Guiana", "1831–1966", [328], 0),
];
// The first Coin Atlas listed the Soviet Union twice.
export const SAME_AS = { "ussr-coins": "soviet-union" };
export const HIST_BY_ID = new Map(HISTORICAL.map((x) => [x.id, x]));
