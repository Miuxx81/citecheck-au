// Reads an Australian legal citation into parts. What it cannot read comes back as "unknown".
const JURISDICTIONS = { Cth: "cth|commonwealth|c'th|clth|cwlth|federal", ACT: "act", NSW: "nsw|new south wales", NT: "nt|northern territory", Qld: "qld|queensland|q'ld", SA: "sa|south australia", Tas: "tas|tasmania", Vic: "vic|victoria", WA: "wa|western australia" };
// AGLC4 r 3.1.4: one, many, then how people write them.
const UNITS = ["s ss section sections sec secs §", "sub-s sub-ss subsection subsections sub-section sub-sections subs", "sub-div sub-divs subdivision subdivisions sub-division subdiv", "div divs division divisions", "pt pts part parts", "ch chs chapter chapters", "sch schs schedule schedules sched", "cl cls clause clauses", "reg regs regulation regulations", "r rr rule rules", "art arts article articles", "item items"].map((line) => line.split(" "));
const CONTAINERS = ["sch", "ch", "pt", "div", "sub-div"];
export const singular = (unit) => UNITS.find(([, many]) => many === unit)?.[0] || unit;
export const plural = (unit) => UNITS.find(([one]) => one === unit)?.[1] || unit;
const UNIT_OF = Object.fromEntries(UNITS.flatMap(([one, many, ...others]) => [[one, one], [many, many], ...others.map((word) => [word, /s$/.test(word) && word !== "subs" ? many : one])]));
const UNIT = Object.keys(UNIT_OF).sort((a, b) => b.length - a.length).join("|").replace(/[-§]/g, "\\$&");
const NUMBER = "(?:\\d+[A-Z]{0,8}(?:\\.\\d+[A-Z]{0,3})*|[IVXLC]+[A-Z]{0,3}|[A-Z])";
const SUBS = "(?:\\s?\\([0-9]{1,3}[A-Z]{0,3}\\)|\\s?\\([a-zA-Z]{1,5}\\))";
const TOKEN = new RegExp(`^(?:[,;]\\s*)?(?:(and|&|or)\\s+)?(?:at\\s+)?(?:(${UNIT})(\\.?)(\\s*))?(${NUMBER})?((?:${SUBS})*)(?:\\s*([–—-]|to)\\s*(${NUMBER})?((?:${SUBS})*))?(?=$|[\\s,;])`, "i");
const TURNED = new RegExp(`^((?:${UNIT})\\.?\\s*${NUMBER}.*?)\\s+(?:of|in|under)\\s+(?:the\\s+)?(.*(?:Act|Regulations?|Rules?|Code|Constitution)\\b.*)$`, "i");
const INSTRUMENT = /\b(Acts?|Regulations?|Rules?|Code|Ordinance|Determination|Order|Standards?|Instrument|Principles|Bill|By-?laws?|Declaration|Notice)\b/i;

// The folder in AustLII's addresses, and the first year the court gave its own neutral citations (r 2.3.1).
export const COURTS = Object.fromEntries("HCA cth 1998,HCASL cth 2008,FCA cth 1999,FCAFC cth 2002,FamCA cth 1998,FamCAFC cth 2008,ACTSC act 1998,ACTCA act 2002,NSWSC nsw 1999,NSWCA nsw 1999,NSWCCA nsw 1999,NTSC nt 1999,NTCA nt 2000,NTCCA nt 2000,QSC qld 1998,QCA qld 1998,SASC sa 1999,SASCFC sa 2010,SASCA sa,TASSC tas 1999,TASCCA tas 2010,TASFC tas 2010,VSC vic 1998,VSCA vic 1998,WASC wa 1999,WASCA wa 1999,AATA cth,ARTA cth,NSWLEC nsw".split(",").map((line) => { const [code, path, from] = line.split(" "); return [code, { path, from: Number(from) || null }]; }));
// byVolume: numbered by volume, so the year takes round brackets (r 2.2.1).
const report = (names, byVolume, authorised) => names.split(",").map((name) => [name, { byVolume, authorised }]);
export const SERIES = Object.fromEntries([...report("CLR,FCR", true, true), ...report("NSWLR,VR,Qd R,SASR,WAR", false, true), ...report("ALR,ALJR,FLR,ACSR,IPR,A Crim R", true, false)]);

/** AGLC separates the sources in one footnote with semicolons. */
export const splitCitations = (text) => text.split(";").map((part) => part.trim()).filter(Boolean);

export function parseCitation(input) {
  const italics = [];
  const raw = String(input ?? "").replace(/\s+/g, " ").trim();
  let text = raw.replace(/<(i|em)>(.*?)<\/\1>|\*([^*]+)\*|_([^_]+)_/gi, (_all, _tag, html, star, under) => { const words = html ?? star ?? under; italics.push(words.trim()); return words; }).trim()
    .replace(/^\d{1,4}\.?\s+(?=[A-Z‘'“"])/, "").replace(/^(See,? (?:eg|also|especially|generally),?|See|Cf|But see|Contra)\s+/i, "").replace(/\.$/, "");
  // A short title introduced in brackets: ('Privacy Act').
  const short = text.match(/\s*\(\s*[‘'“"][^’'”"]+[’'”"]\s*\)\s*$/);
  if (short && !/definition of/i.test(short[0])) text = text.slice(0, short.index);
  const base = { raw, italics };
  if (!text) return { ...base, type: "empty" };
  // "Section 6(1) of the Privacy Act 1988 (Cth)".
  const turned = text.match(TURNED);
  if (turned) { text = `${turned[2]} ${turned[1]}`; base.pinpointFirst = true; }
  const found = readConstitution(text) || readCase(text) || readLegislation(text) || { type: "unknown" };
  return { ...base, ...found };
}

function readConstitution(text) {
  const match = text.match(/^((?:Australian |Commonwealth )?Constitution|Commonwealth of Australia Constitution Act(?: 1900)?(?: \((?:Cth|Imp)\))?)(?=$|[\s,])\s*(?:\(Cth\)\s*)?(.*)$/);
  return match && { type: "legislation", constitution: true, title: match[1], year: null, jurisdiction: "Cth", ...readPinpoint(match[2]) };
}

function readLegislation(text) {
  // The year of the title is the one followed by a jurisdiction, a pinpoint or the end.
  const match = text.match(/^(.+?)[,\s]+((?:18|19|20)\d\d)(\s*[,(\s].*)?$/) || text.match(/^((?:[\w'’(),&-]+\s+){0,12}?(?:Act|Regulations?|Rules?|Code))\b()(.*)$/i);
  if (!match || !INSTRUMENT.test(match[1]) || (!match[2] && /\sv\s/.test(match[1]))) return null;
  let rest = (match[3] || "").trim();
  const bracket = rest.match(/^,?\s*\(([^()]{1,30})\)\s*/);
  const jurisdiction = bracket ? toJurisdiction(bracket[1]) : null;
  if (jurisdiction) rest = rest.slice(bracket[0].length);
  else if (bracket && !match[2]) return null;
  return {
    type: "legislation", constitution: false, title: match[1].trim().replace(/[,(\s]+$/, ""), year: match[2] || null, yearMissing: !match[2],
    wrappedYear: /\($/.test(match[1].trim()), isBill: /\bBill\b/.test(match[1]), jurisdiction, jurisdictionRaw: jurisdiction && bracket[1], ...readPinpoint(rest),
  };
}

function toJurisdiction(text) {
  const key = text.trim().toLowerCase().replace(/\./g, "").replace(/’/g, "'");
  return Object.keys(JURISDICTIONS).find((code) => JURISDICTIONS[code].split("|").includes(key)) || null;
}

function readCase(text) {
  const match = text.match(/^(.+?)[,\s]*([[(])((?:18|19|20)\d\d)[\])]\s*(?:(\d{1,3})\s+)?((?:[A-Z][A-Za-z]*\s?){1,4}?)\s+(\d{1,4})(?![\dA-Za-z])(.*)$/);
  if (!match || INSTRUMENT.test(match[5])) return null;
  const [, name, bracket, year, volume, code, number, pinRaw] = match;
  const series = code.trim();
  const common = { type: "case", name: name.trim(), bracket, year: Number(year), pinRaw: pinRaw.replace(/;.*$/, "").trim() };
  if (COURTS[series] && !volume) return { ...common, form: "neutral", court: series, number: Number(number) };
  if (!SERIES[series] && !/\svs?\.?\s|^ Re\s|^ Ex parte\s|^ In the matter/i.test(` ${name} `)) return null;
  return { ...common, form: "reported", volume: volume ? Number(volume) : null, series, page: Number(number) };
}

const toSubs = (text) => [...String(text || "").matchAll(/\(([0-9A-Za-z]+)\)/g)].map((match) => match[1]);

/** Read "s 6(1)(a)", "ss 5–7", "sch 2 s 18", "pt IIIC div 2", "s 6(1) (definition of 'x')". */
function readPinpoint(input) {
  const pinRaw = input.trim();
  let rest = pinRaw.replace(/^,\s*/, "");
  let definition = null;
  const defined = rest.match(/\s*\(\s*definitions? of [‘'“"](.+?)[’'”"](?:\s*para\s*((?:\([0-9A-Za-z]+\))+))?\s*\)?\s*$/i);
  if (defined) {
    definition = { term: defined[1], subs: toSubs(defined[2]) };
    rest = rest.slice(0, defined.index);
  }
  const pins = [];
  const written = [];
  const within = {};
  let last = null;
  while (rest && written.length < 40) {
    const token = rest.match(TOKEN);
    if (!token || (!token[5] && !token[6])) break;
    const [all, joiner, unitWord, dot, gap, numberRaw, subsRaw, dash, toNumber, toRaw] = token;
    const unit = unitWord ? UNIT_OF[unitWord.toLowerCase()] : null;
    const one = unit ? singular(unit) : last?.unit;
    if (!one) break;
    let number = numberRaw?.toUpperCase() || null;
    let subs = toSubs(subsRaw);
    let to = toNumber || toRaw ? { number: toNumber?.toUpperCase() || null, subs: toSubs(toRaw) } : null;
    // "s 6-5" is one section number in Acts such as the ITAA 1997; "ss 5-7" is a span.
    if (dash === "-" && to?.number && unit === one && number) {
      number = `${number}-${to.number}`;
      if (to.subs.length) subs = to.subs;
      to = null;
    }
    if (!unitWord && !number && last) subs = inheritSubs(last.subs, subs);
    if (to?.number) to.full = fullNumber(number || last?.number, to.number);
    written.push({ joiner, unitWord, dot, gap, unit, number, subsRaw, dash, to });
    const container = CONTAINERS.includes(one);
    last = { unit: one === "sub-s" ? "s" : one, number: number || (container ? null : last?.number) || null, subs, to, within: { ...within }, container };
    pins.push(last);
    if (container) {
      // A wider container clears the narrower ones: "pt III div 2".
      for (const key of CONTAINERS.slice(CONTAINERS.indexOf(one))) delete within[key];
      within[one] = number;
    }
    rest = rest.slice(all.length).trim();
  }
  // A container that only says where a section sits is not a pinpoint of its own.
  const specific = pins.filter((pin) => !pin.container);
  return { pins: specific.length ? specific : pins.slice(-1), written, definition, pinRaw, pinLeftover: rest || null };
}

/** After "s 180(1)(a)", a bare "(b)" means "(1)(b)"; after "s 6(1)", a bare "(2)" means "(2)". */
function inheritSubs(before, subs) {
  const roman = (sub) => /^[ivx]+$/.test(sub);
  if (before.length > 2 && roman(before.at(-1)) && roman(subs[0])) return [...before.slice(0, -1), ...subs];
  const level = before.findIndex((sub) => /^\d/.test(sub) === /^\d/.test(subs[0]));
  return [...(level < 0 ? before : before.slice(0, level)), ...subs];
}

/** "180–4" means 180 to 184. */
const fullNumber = (from, to) => (/^\d+$/.test(from) && /^\d+$/.test(to) && to.length < from.length ? from.slice(0, from.length - to.length) + to : to);
export const inBrackets = (subs) => subs.map((sub) => `(${sub})`).join("");

/** Write a pin the AGLC4 way. A section is cited without its part, so only a schedule leads it. */
export function formatPin({ unit, number, subs, to, within, container }) {
  const lead = CONTAINERS.filter((key) => within?.[key] && key !== unit && (key === "sch" || container)).map((key) => `${key} ${within[key]} `).join("");
  return `${lead}${to ? plural(unit) : unit} ${number}${inBrackets(subs)}${to ? `–${to.number || ""}${inBrackets(to.subs)}` : ""}`;
}
