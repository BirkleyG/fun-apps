/*
  The money each country uses today: code, the first year of the present unit, its names, then its small change with
  how many make one. A piece from before that year, or named in another unit, is old money and has no exchange rate.
  "cent…" is always a hundredth. Names are matched from the start of a word, without accents.
  Left out: the US dollar and countries that use it, and units too recently replaced to be told apart (Syria, Zimbabwe).
*/
const EURO = "AD AT BE BG HR CY EE FI FR DE GR IE IT XK LV LT LU MT MC ME NL PT SM SK SI ES VA";
const ROWS = `
AF AFN 2003 afghani pul:100
AL ALL 1965 lek qind:100
DZ DZD 1964 dinar
AO AOA 1999 kwanza
AR ARS 1992 peso
AM AMD 1993 dram luma:100
AU KI NR TV:AUD 1966 dollar
AW AWG 1986 florin
AZ AZN 2006 manat qepik|qapik|gapik:100
BS BSD 1966 dollar
BH BHD 1965 dinar fils:1000
BD BDT 1972 taka poisha|paisa:100
BB BBD 1973 dollar
BY BYN 2009 rubl|rouble|ruble kope|kape:100
BZ BZD 1973 dollar
BJ BF CI GW ML NE SN TG:XOF 1959 franc
CM CF TD CG GQ GA:XAF 1973 franc
BT BTN 1974 ngultrum chhertum|chetrum:100
BO BOB 1987 boliviano
BA BAM 1998 mark|convertible fening|pfenn|pfen:100
BW BWP 1976 pula thebe:100
BR BRL 1994 real|reais
BN BND 1967 dollar|ringgit sen:100
BI BIF 1964 franc
KH KHR 1980 riel
CA CAD 1935 dollar
CV CVE 1977 escudo
KY KYD 1972 dollar
CL CLP 1975 peso
CN CNY 1955 yuan jiao:10 fen:100
CO COP 1970 peso
KM KMF 1981 franc
CD CDF 1998 franc
CR CRC 1970 colon
CU CUP 1961 peso
CW SX:XCG 2025 guilder|gulden|florin
CZ CZK 1993 korun haler|halir|halere:100
DK GL FO:DKK 1945 kron ore|oyru:100
DJ DJF 1949 franc
DO DOP 1947 peso
EG EGP 1960 pound pia|qirsh:100 millieme|millim:1000
ER ERN 1997 nakfa
SZ SZL 1974 lilangeni|emalangeni
ET ETB 1976 birr santim:100
FJ FJD 1969 dollar
GM GMD 1971 dalasi butut:100
GE GEL 1995 lari tetri:100
GH GHS 2007 cedi pesewa:100
GT GTQ 1950 quetzal
GN GNF 1986 franc
GY GYD 1965 dollar
HT HTG 1979 gourde|goud santim:100
HN HNL 1950 lempira
HK HKD 1960 dollar
HU HUF 1946 forint filler:100
IS ISK 1981 kron aur|eyrir:100
IN INR 1957 rupee pais:100
ID IDR 1965 rupiah sen:100
IR IRR 1979 rial
IQ IQD 1959 dinar fils:1000
IL ILS 1985 shekel|sheqel|new agor:100
JM JMD 1969 dollar
JP JPY 1946 yen
JO JOD 1950 dinar pia|qirsh:100 fils:1000
KZ KZT 1993 tenge tiyn|tiyin:100
KE KES 1966 shilling
KP KPW 2009 won chon|jeon:100
KR KRW 1962 won
KW KWD 1961 dinar fils:1000
KG KGS 1993 som tyiyn|tyin:100
LA LAK 1979 kip
LB LBP 1964 livre|pound|lira pia:100
LS LSL 1980 loti|maloti sente|lisente:100
LR LRD 1960 dollar
LY LYD 1971 dinar dirham:1000
CH LI:CHF 1968 fran rappen:100
MO MOP 1952 pataca avo:100
MG MGA 2005 ariary
MW MWK 1971 kwacha tambala:100
MY MYR 1967 ringgit|dollar sen:100
MV MVR 1983 rufiya laari:100
MR MRU 2018 ouguiya khoums:5
MU MUR 1967 rupee
MX MXN 1992 peso
MD MDL 1992 leu|lei ban:100
MN MNT 1925 togrog|tugrik|tugrug|tughrik|tukhrik mong:100
MA MAD 1960 dirham santim:100
MZ MZN 2006 metica
MM MMK 1989 kyat pya:100
NA NAD 1993 dollar
NP NPR 1960 rupee|rupaya pais:100
NZ CK NU:NZD 1967 dollar
NI NIO 1991 cordoba
NG NGN 1973 naira kobo:100
MK MKD 1993 denar deni:100
NO NOK 1951 kron ore:100
OM OMR 1972 rial bais|baiz:1000
PK PKR 1961 rupee pais:100
PA PAB 1953 balboa
PG PGK 1975 kina toea:100
PY PYG 1944 guarani
PE PEN 1991 sol|nuevo
PH PHP 1967 peso|piso sentim:100
PL PLN 1994 zlot|zloty grosz:100
QA QAR 1973 riyal|rial dirham:100
RO RON 2005 leu|lei ban:100
RU RUB 1997 rubl|rouble|ruble kope|kopek:100
RW RWF 1964 franc|amafranga
WS WST 1967 tala|dollar sene:100
ST STN 2018 dobra
SA SAR 1961 riyal halala:100 qirsh|ghirsh:20
RS RSD 2003 dinar para:100
SC SCR 1967 rupee
SL SLE 2022 leone
SG SGD 1967 dollar
SB SBD 1977 dollar
SO SOS 1962 shilling
ZA ZAR 1961 rand
SS SSP 2011 pound
LK LKR 1951 rupee
SD SDG 2006 pound pia|qirsh:100
SR SRD 2004 dollar
SE SEK 1952 kron ore:100
TW TWD 1949 dollar|yuan jiao:10
TJ TJS 1999 somoni diram:100
TZ TZS 1966 shilling|shilingi senti:100
TH THB 1946 baht satang:100
TO TOP 1967 paanga seniti:100
TT TTD 1964 dollar
TN TND 1960 dinar millim:1000
TR TRY 2005 lira|new kurus:100
TM TMT 2009 manat tenne|tenge:100
UG UGX 1987 shilling
UA UAH 1992 hryv|hriv kop|shah:100
AE AED 1973 dirham fils:100
GB IM JE GG:GBP 1971 pound pence|penny|new:100
GI GIP 1971 pound pence|penny:100
FK FKP 1971 pound pence|penny:100
SH SHP 1971 pound pence|penny:100
UY UYU 1993 peso
UZ UZS 1994 som|sum|soum tiyin|tiyn:100
VU VUV 1981 vatu
VE VES 2021 bolivar
VN VND 1985 dong hao:10 xu:100
YE YER 1993 rial|riyal
ZM ZMW 2012 kwacha ngwee:100
AG DM GD KN LC VC AI MS:XCD 1965 dollar
PF NC WF:XPF 1945 franc
BM BMD 1970 dollar`;

const words = (s) => new RegExp(`^(?:${s})`);
const CURRENCY = new Map(EURO.split(" ").map((a2) => [a2, { code: "EUR", since: 1999, unit: words("euro"), small: [] }]));
ROWS.trim().split("\n").forEach((row) => {
  const [, who, code, since, unit, rest] = /^(.+?)[: ]([A-Z]{3}) (\d{4}) (\S+)(.*)$/.exec(row);
  const small = rest.trim().split(" ").filter(Boolean).map((s) => { const [w, n] = s.split(":"); return [words(w), Number(n)]; });
  who.split(" ").forEach((a2) => CURRENCY.set(a2, { code, since: Number(since), unit: words(unit), small }));
});

const fold = (s) => s.toLowerCase().replace(/[øöő]/g, "o").replace(/ł/g, "l").replace(/đ/g, "d").replace(/ı/g, "i").replace(/ə/g, "e").replace(/æ/g, "ae").replace(/[’'ʻ`]/g, "")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const COUNT = { quarter: 0.25, half: 0.5, one: 1, two: 2, three: 3, five: 5, ten: 10, twenty: 20, "twenty-five": 25, fifty: 50, hundred: 100, thousand: 1000 };
const PART = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅕": 0.2, "⅒": 0.1 };

/** "10,000 Tögrög" → [10000, ["togrog"]]: the first amount in a name and the words after it. */
function read(name) {
  let s = fold(name).replace(/(\d)[ ,.\u00a0\u202f](?=\d{3}(?!\d))/g, "$1").replace(/(\d),(\d)/g, "$1.$2");
  let m = /(\d+)\s*\/\s*(\d+)/.exec(s);
  if (m) return [Number(m[1]) / Number(m[2]), s.slice(m.index + m[0].length)];
  m = /(\d+(?:\.\d+)?)?\s*([½¼¾⅕⅒])/.exec(s);
  if (m) return [Number(m[1] || 0) + PART[m[2]], s.slice(m.index + m[0].length)];
  m = /\d+(?:\.\d+)?/.exec(s);
  if (m) {
    s = s.slice(m.index + m[0].length);
    const more = /^\s*(hundred|thousand|million)\b/.exec(s);
    return more ? [Number(m[0]) * ({ hundred: 100, thousand: 1e3, million: 1e6 })[more[1]], s.slice(more[0].length)] : [Number(m[0]), s];
  }
  const list = s.split(/[^a-z-]+/).filter(Boolean);
  let n = 0;
  let k = list.findIndex((w) => COUNT[w]);
  if (k < 0) return null;
  for (; COUNT[list[k]]; k += 1) n = COUNT[list[k]] >= 100 && n ? n * COUNT[list[k]] : n + COUNT[list[k]];
  return [n, list.slice(k).join(" ")];
}

/** What a piece says it is worth, in money that is still in use: { code, amount }, or null. */
export function faceOf({ name, year, issuer }) {
  const c = issuer?.type === "country" && CURRENCY.get(issuer.a2);
  const got = c && read(name || "");
  if (!got || !(got[0] > 0)) return null;
  const y = Number(/\d{4}/.exec(year || "")?.[0]);
  // Undated is fine only where the money has not been replaced within living memory.
  if (y ? y < c.since : c.since > 1970) return null;
  const said = got[1].split(/[^a-z]+/).filter(Boolean).slice(0, 4);
  if (said.some((w) => /^cent(?!enn|ra|ur)/.test(w))) return { code: c.code, amount: got[0] / 100 };
  for (const w of said) {
    const small = c.small.find(([r]) => r.test(w));
    if (small) return { code: c.code, amount: got[0] / small[1] };
    if (c.unit.test(w)) return { code: c.code, amount: got[0] };
  }
  return null;
}
