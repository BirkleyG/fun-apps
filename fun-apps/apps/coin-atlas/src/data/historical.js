// Issuers that no longer exist. Each is drawn as a hatched variant over today's territory.
// The ids are stored on entries (entityId), so never rename one.
const h = (id, name, years, applies, home) => ({ id, name, years, applies, home: home ?? applies[0] });

export const HISTORICAL = [
  h("soviet-union", "Soviet Union", "1922–1991", [643, 804, 398, 860, 31, 268, 440, 428, 233, 112, 51, 762, 417, 498, 795]),
  h("russian-empire", "Russian Empire", "1721–1917", [643, 804, 112, 616, 246, 233, 428, 440, 268, 51, 31, 398]),
  h("yugoslavia", "Yugoslavia", "1918–2003", [688, 191, 705, 70, 807, 499]),
  h("czechoslovakia", "Czechoslovakia", "1918–1992", [203, 703]),
  h("east-germany", "East Germany", "1949–1990", [276]),
  h("west-germany", "West Germany", "1949–1990", [276]),
  h("weimar", "Weimar Republic", "1919–1933", [276]),
  h("german-reich", "German Reich", "1933–1945", [276]),
  h("german-empire", "German Empire", "1871–1918", [276]),
  h("prussia", "Kingdom of Prussia", "1701–1918", [276]),
  h("austro-hungarian", "Austria-Hungary", "1867–1918", [40, 348, 203, 703, 705, 191, 70]),
  h("ottoman-empire", "Ottoman Empire", "1299–1922", [792, 368, 400, 760, 422, 376, 275]),
  h("roman-empire", "Roman Empire", "27 BC – AD 476", [380, 300, 724, 250, 788]),
  h("byzantine-empire", "Byzantine Empire", "395–1453", [792, 300]),
  h("british-india", "British India", "1858–1947", [356, 586, 50]),
  h("french-indochina", "French Indochina", "1887–1954", [704, 418, 116]),
  h("dutch-east-indies", "Netherlands East Indies", "1816–1949", [360]),
  h("straits-settlements", "Straits Settlements", "1826–1946", [702, 458]),
  h("malaya", "Malaya & British Borneo", "1939–1967", [458, 702, 96]),
  h("ceylon", "Ceylon", "1815–1972", [144]),
  h("burma", "Burma", "1948–1989", [104]),
  h("south-vietnam", "South Vietnam", "1955–1975", [704]),
  h("british-east-africa", "British East Africa", "1897–1966", [404, 834, 800]),
  h("british-west-africa", "British West Africa", "1907–1968", [566, 288, 694, 270]),
  h("french-west-africa", "French West Africa", "1895–1958", [686, 466, 562, 854, 384, 204, 324, 478]),
  h("rhodesia", "Rhodesia", "1965–1979", [716]),
  h("rhodesia-nyasaland", "Rhodesia & Nyasaland", "1953–1963", [716, 894, 454]),
  h("zaire", "Zaire", "1971–1997", [180]),
  h("belgian-congo", "Belgian Congo", "1908–1960", [180]),
  h("south-arabia", "South Arabia", "1962–1967", [887]),
  h("ussr-coins", "USSR", "1922–1991", [643]),
];
export const HIST_BY_ID = new Map(HISTORICAL.map((x) => [x.id, x]));
