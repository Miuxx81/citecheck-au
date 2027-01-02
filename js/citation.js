// Reads a citation into parts. classify.js says what kind of source it is. Legislation and cases
// are taken apart here; forms.js reads the other kinds as it writes them.
import { CODES, COUNTRIES, COURTS, SERIES, US_SERIES } from "../data/aglc.js";
import { classify } from "./classify.js";

const JURISDICTIONS = { Cth: "cth|commonwealth|c'th|clth|cwlth|federal", ACT: "act", NSW: "nsw|new south wales", NT: "nt|northern territory", Qld: "qld|queensland|q'ld", SA: "sa|south australia", Tas: "tas|tasmania", Vic: "vic|victoria", WA: "wa|western australia" };
// AGLC4 r 3.1.4: one, many, then how people write them.
const UNITS = ["s ss section sections sec secs §", "sub-s sub-ss subsection subsections sub-section sub-sections subs", "sub-div sub-divs subdivision subdivisions sub-division subdiv", "div divs division divisions", "pt pts part parts", "ch chs chapter chapters", "sch schs schedule schedules sched", "cl cls clause clauses", "reg regs regulation regulations", "r rr rule rules", "art arts article articles", "item items", "app apps appendix appendices", "para paras paragraph paragraphs", "ord ords", "sub-cl sub-cls subclause subclauses sub-clause sub-clauses", "sub-reg sub-regs subregulation subregulations", "sub-r sub-rr subrule subrules"].map((line) => line.split(" "));
const CONTAINERS = ["sch", "ch", "pt", "div", "sub-div"];
export const singular = (unit) => UNITS.find(([, many]) => many === unit)?.[0] || unit;
export const plural = (unit) => UNITS.find(([one]) => one === unit)?.[1] || unit;
const UNIT_OF = Object.fromEntries(UNITS.flatMap(([one, many, ...others]) => [[one, one], [many, many], ...others.map((word) => [word, /s$/.test(word) && word !== "subs" ? many : one])]));
const UNIT = Object.keys(UNIT_OF).sort((a, b) => b.length - a.length).join("|").replace(/[-§]/g, "\\$&");
const NUMBER = "(?:\\d+[A-Z]{0,8}(?:\\.\\d+[A-Z]{0,3})*|[IVXLC]+[A-Z]{0,3}|[A-Z])";
// "s 9-5" is one section of the GST Act. In "ss 9-5–9-10" the longer dash makes the span.
const HYPHENED = "\\d+-\\d+[A-Z]{0,3}";
const SUBS = "(?:\\s?\\([0-9]{1,3}[A-Z]{0,3}\\)|\\s?\\([a-zA-Z]{1,5}\\))";
const TOKEN = new RegExp(`^(?:[,;]\\s*)?(?:(and|&|or)\\s+)?(?:at\\s+)?(?:(${UNIT})(\\.?)(\\s*))?(${HYPHENED}(?=(?:${SUBS})*\\s*(?:[–—-]|to\\b))|${NUMBER})?((?:${SUBS})*)(?:\\s*([–—-]|to)\\s*(${HYPHENED}|${NUMBER})?((?:${SUBS})*))?(?=$|[\\s,;])`, "i");
const TURNED = new RegExp(`^((?:${UNIT})(?:\\.?\\s+|\\.|(?=\\d))${NUMBER}(?![a-z]{2}).*?)\\s+(?:of|in|under)\\s+(?:the\\s+)?(.*(?:Act|Regulations?|Rules?|Code|Constitution)\\b.*)$`, "i");
const INSTRUMENT = /\b(Acts?|Regulations?|Rules?|Code|Ordinance|Determination|Order|Standards?|Instrument|Principles|Bill|By-?laws?|Declaration|Notice)\b/i;

const bare = (text) => text.toLowerCase().replace(/[.\s'’]/g, "");
const REPORTS = new Map(Object.entries(SERIES).flatMap(([code, { name }]) => [[bare(code), code], [bare(name), code]]));
const COURT_CODES = new Map(Object.keys(COURTS).map((code) => [bare(code), code]));
const loose = (codes) => codes.sort((a, b) => b.length - a.length).map((code) => code.replace(/[()]/g, "\\$&").replace(/ /g, "\\.?\\s?").replace(/([A-Z])(?=[A-Z])/g, "$1\\.?")).join("|");
const PARALLEL = new RegExp(`\\s*[;,=]?\\s*(?:[([](?:18|19|20)\\d\\d[)\\]]\\s*(?:\\d{1,3}\\s+)?|\\d{1,3}\\s+)(?:${loose([...Object.keys(SERIES), ...Object.keys(COURTS)])})\\.?\\s+\\d{1,5}(?![\\d])`, "g");
const US = new RegExp(`^(.+?)(,?)\\s+(\\d+)\\s+(${loose([...US_SERIES])})\\.?\\s+(\\d+)(?:,\\s*([\\d–-]+))?\\s*\\(([^()]*?)\\s*((?:17|18|19|20)\\d\\d)\\)\\s*(.*)$`);

/** A case's year, report and page, or year, court and number, anywhere in a text. */
export const CASE_AT = new RegExp(`[([](?:1[67]|18|19|20)\\d\\d[)\\]]\\s*(?:\\d{1,3}\\s+)?(?:${loose([...Object.keys(SERIES), ...Object.keys(COURTS)])})\\.?\\s+\\d{1,5}(?![\\dA-Za-z])`, "g");
/** A jurisdiction straight after a law's year: "(Cth)", "(New South Wales)", "Cth". */
export const JURISDICTION_AT = /^[\s,]*(?:\(\s*(Cth|C[’']th|Commonwealth|ACT|NSW|NT|Qld|SA|Tas|Vic|WA|Australian Capital Territory|New South Wales|Northern Territory|Queensland|South Australia|Tasmania|Victoria|Western Australia|UK|United Kingdom|NZ|New Zealand|US|Canada|Singapore|HK|Hong Kong|Imp|[A-Z][a-z]+(?: [A-Z][a-z]+)?)\.?\s*\)|\b(cth|NSW|Vic|Qld|SA|WA|Tas|ACT|NT)\b(?!\s+(?:Act|Court|Supreme)\b))/i;

const LATE_YEAR = new RegExp(`^(.+?),?\\s+(\\d{1,3})\\s+(${loose(Object.keys(SERIES))})\\.?\\s+(\\d+(?:,\\s*[\\d–-]+)?)\\s*\\(((?:18|19|20)\\d\\d)\\)(.*)$`);

/** AGLC separates the sources in one footnote with semicolons, and a new signal starts a sentence (r 1.1.3). */
export function splitCitations(text) {
  const masked = String(text).replace(/‘[^‘’]*(?:’\w[^‘’]*)*’|“[^”]*”|\([^()]*\)|<[^>]*>/g, (all) => all.replace(/;/g, "\u0001"));
  const parts = masked.split(/;(?!\s*Ex parte\b)|(?<=\w[\])’”>]*)(?<!^\s*\d{1,4})\.\s+(?=(?:See|But see|Cf)\b)/).map((part) => part.replace(/\u0001/g, ";").trim()).filter(Boolean);
  // "(1992) 175 CLR 1; [1992] HCA 23" is one case cited twice, not two sources.
  return parts.reduce((all, part) => (all.length && /^[([](?:18|19|20)\d\d[)\]]\s*(?:\d+\s+)?[A-Z]/.test(part) && /[([](?:18|19|20)\d\d[)\]]\s*(?:\d+\s+)?[A-Z]/.test(all.at(-1)) ? [...all.slice(0, -1), `${all.at(-1)}; ${part}`] : [...all, part]), []);
}

const SIGNAL = /^(See,?\s+for example,?|See,?\s+e\.?g\.?,?|See also|See especially|See generally|But see|But cf\.?|See|Cf\.?|Contra|Compare|Accord|E\.?g\.?,)\s+(?=\S)/i;
const CLAUSE = /\s*\(((?:my |own )?emphasis(?: [^()]*)?|(?:citations?|footnotes?) omitted)\)$/i;
const SHORT = /\s*\(\s*((?:here(?:in)?after|referred to as)\s*,?\s*)?([‘'“"]?)\*?([^()]{2,80}?)\*?[’'”"]?\s*\)$/i;

/** Take off what stands around a source: the footnote's number, a signal, a short title. */
export function unwrap(input) {
  const italics = [];
  const raw = String(input ?? "").replace(/\s+/g, " ").trim();
  let text = raw.replace(/<(i|em)>(.*?)<\/\1>|\*([^*]+)\*|(?<![\w/])_([^_]+)_(?![\w/])/gi, (_all, _tag, html, star, under) => { const words = html ?? star ?? under; italics.push(words.trim()); return words; }).trim()
    .replace(/^[\u00b9\u00b2\u00b3\u2070-\u2079]+\s*/, "").replace(/^\[?\d{1,4}[\].)]?\s+(?=[A-Z‘'“"]|ibid|https?:)(?!(?:USC|US|UNTS|LNTS|CLR|CFR|Stat|F|S Ct)\b)/, "");
  const signal = text.match(SIGNAL)?.[1] || "";
  text = text.slice(text.match(SIGNAL)?.[0].length || 0).replace(/\s*\.$/, "");
  let short = null;
  let clause = "";
  // A short title stands last, after any "(emphasis added)".
  for (let i = 0; i < 2; i += 1) {
    const added = text.match(CLAUSE);
    if (added) { clause = added[1]; text = text.slice(0, added.index); continue; }
    const titled = text.match(SHORT);
    if (!short && titled && (titled[1] || titled[2])) { short = { title: titled[3].trim(), lead: titled[1], mark: titled[2] }; text = text.slice(0, titled.index); }
  }
  return { raw, italics, signal, clause, short, text: text.replace(/\s*\.$/, "").trim() };
}

const HISTORY = /,?\s*\(?\b(as (?:amended|repealed|inserted|enacted|at)\b.*|(?:later )?amended by\b.*|(?:amending|repealing|inserting|repealed by|inserted by)\b.*)$/i;
const STATES = ["ACT", "NSW", "NT", "Qld", "SA", "Tas", "Vic", "WA"];

/**
 * :param law: The Act's name, when it is already known. Then its words are not read for
 *   anything else: the Senate (Quorum) Act 1991 is not a debate in the Senate.
 * :param italicsShown: True when the text around this citation shows italics, so that missing ones count.
 * :return: {type, category, text, signal, short, clause, ...}. type is "legislation", "case",
 *   "other", "unknown" or "empty".
 */
export function parseCitation(input, { italicsShown = false, law: known = null } = {}) {
  if (known) {
    const year = known.match(/\d{4}$/)?.[0] || "";
    const cite = parseCitation(String(input).replace(known, `Known Act ${year}`), { italicsShown });
    return { ...cite, raw: String(input), text: cite.text.replace(`Known Act ${year}`, known), title: cite.title === "Known Act" ? known.slice(0, -5) : cite.title };
  }
  const base = unwrap(input);
  let { text } = base;
  base.italicsShown = italicsShown || base.italics.length > 0;
  if (!text) return { ...base, type: "empty", category: "unclassified" };
  // "Rogers v Whitaker, 175 CLR 479 (1992)".
  const late = text.match(LATE_YEAR);
  if (late) { text = `${late[1]} (${late[5]}) ${late[2]} ${late[3]} ${late[4]}${late[6]}`; base.yearLast = true; }
  // "Section 6(1) of the Privacy Act 1988 (Cth)".
  const turned = text.match(TURNED);
  if (turned) { text = `${turned[2]} ${turned[1]}`; base.pinpointFirst = true; }
  // The Australian Consumer Law is a schedule to an Act, and is cited through it.
  const code = text.match(/^(?:the\s+)?(Australian Consumer Law|ACL|Criminal Code)\b(?:\s*\(Cth\)|(?=,?\s+(?:ss?|sections?|pt|ch)\b)),?/i);
  if (code && (code[1] !== "Criminal Code" || /\(Cth\)/.test(code[0]))) { base.code = /^(?:acl|aus)/i.test(code[1]) ? "Australian Consumer Law" : "Criminal Code"; text = `${CODES[base.code]}${text.slice(code[0].length)}`; }
  const category = classify(text);
  const law = () => {
    const history = text.match(HISTORY);
    const body = history ? text.slice(0, history.index) : text;
    const found = readConstitution(body) || readLegislation(body);
    if (!found) return null;
    const kind = found.constitution ? "constitution" : found.isBill ? "bill" : found.country ? "foreignLaw" : category === "delegated" ? "delegated" : STATES.includes(found.jurisdiction) ? "stateAct" : "act";
    return { ...found, category: kind, history: history ? (/^,?\s*\(/.test(history[0]) ? history[1].replace(/\)$/, "") : history[1]) : null };
  };
  const trial = () => { const found = readCase(text); return found && { ...found, category: found.country ? "foreignCase" : found.form === "reported" ? "reported" : "unreported" }; };
  const found = { act: law, stateAct: law, delegated: law, bill: law, constitution: law, foreignLaw: law, reported: trial, unreported: trial, foreignCase: trial, unclassified: () => (/[‘“"]/.test(text) ? null : trial() || law()) }[category]?.();
  return { ...base, text, ...(found || { type: category === "unclassified" ? "unknown" : "other", category }) };
}

function readConstitution(text) {
  const match = text.match(/^((?:The )?(?:Australian |Commonwealth )?Constitution(?! Act\b)|Commonwealth of Australia Constitution Act(?: 1900)?(?: \((?:Cth|Imp)\))?)(?=$|[\s,])\s*(?:\(Cth\)\s*)?(.*)$/);
  if (!match) return null;
  const [, title, after] = match;
  const pin = readPinpoint(after.replace(/^,?\s*63 (?:&|and) 64 Vict(?:oria)?\.?,?\s*(?:ch?\.?\s*12)?,?\s*/i, "").replace(/^covering\s+/i, ""));
  // Clauses 1 to 9 of the Act of 1900 are not sections of the Constitution, which is set out in clause 9.
  const covering = pin.pins.length > 0 && pin.pins.every((one) => !one.container && (one.unit === "cl" || (one.unit === "s" && /\(Imp\)/.test(title))) && /^[1-9]$/.test(one.number));
  return { type: "legislation", constitution: true, covering, title, year: null, jurisdiction: "Cth", ...pin, pins: covering ? pin.pins.map((one) => ({ ...one, covering })) : pin.pins };
}

function readLegislation(text) {
  // The year of the title is the one followed by a jurisdiction, a pinpoint or the end.
  const match = text.match(/^(.+?)[,\s]+((?:18|19|20)\d\d)(\s*[,(\s].*)?$/) || text.match(/^((?:[\w'’(),&-]+\s+){0,12}?(?:Act|Regulations?|Rules?|Code))\b()(.*)$/i);
  if (!match || !INSTRUMENT.test(match[1]) || (!match[2] && /\sv\s/.test(match[1]))) return null;
  let rest = (match[3] || "").trim();
  const bracket = rest.match(/^,?\s*\(([^()]{1,30})\)\s*/);
  const country = bracket ? toCountry(bracket[1]) : null;
  // "Evidence Act 1995 NSW s 138".
  const loose = bracket || !match[2] ? null : rest.match(/^(NSW|Vic|VIC|Qld|QLD|SA|WA|Tas|TAS|ACT|NT|Cth|CTH)\b(?=$|[\s,])\s*/);
  if (loose) rest = rest.slice(loose[0].length);
  const jurisdiction = bracket ? toJurisdiction(bracket[1]) || country : loose ? toJurisdiction(loose[1]) : null;
  if (jurisdiction && bracket) rest = rest.slice(bracket[0].length);
  else if (bracket && !match[2]) return null;
  return {
    type: "legislation", constitution: false, title: match[1].trim().replace(/[,(\s]+$/, ""), year: match[2] || null, yearMissing: !match[2],
    wrappedYear: /\($/.test(match[1].trim()), isBill: /\bBill\b/.test(match[1]), jurisdiction, jurisdictionRaw: jurisdiction && (bracket || loose)[1], looseJurisdiction: Boolean(loose), country: jurisdiction === country ? country : null, ...readPinpoint(rest),
  };
}

function toJurisdiction(text) {
  const key = text.trim().toLowerCase().replace(/\./g, "").replace(/’/g, "'");
  return Object.keys(JURISDICTIONS).find((code) => JURISDICTIONS[code].split("|").includes(key)) || null;
}

const toCountry = (text) => Object.keys(COUNTRIES).find((code) => COUNTRIES[code].includes(text.trim().toLowerCase().replace(/\./g, ""))) || null;

const JUDGE = "(?:CJ|ACJ|J|JJ|AJ|AJJ|JA|JJA|AJA|P|DCJ|SJ|LJ|LJJ|MR|CJ at CL|Lord \\w+|Lady \\w+|Baroness \\w+|Judge \\w+|for the Court|agreeing|dissenting)";
const JUDGES = new RegExp(`\\s*\\((?![^()]*\\d{4})((?:per\\s+)?[^()]*\\b${JUDGE}\\b\\.?[^()]*)\\)$`);
const PER = new RegExp(`,?\\s+per\\s+(.+?)(?:\\s+at\\s+([\\d\\[\\]–-]+))?$`, "i");

function readCase(text) {
  const common = { type: "case" };
  // "Smith v Jones (1998) 20 WAR 1, affd (1999) 200 CLR 2" (r 2.5).
  const later = text.match(/,?\s*\b(aff['’]?d|affirmed|affirming|aff['’]?g|rev['’]?d|reversed|reversing|rev['’]?g)\b\.?,?\s*(?:in\s+|by\s+|on appeal\s*)?(.*)$/i);
  if (later) { common.later = { word: later[1], rest: later[2], cite: parseCitation(later[2]) }; text = text.slice(0, later.index); }
  const judges = text.match(JUDGES);
  const per = judges ? null : text.match(PER);
  if (judges) { common.judges = judges[1]; text = text.slice(0, judges.index); } else if (per) { common.judges = `per ${per[1]}`; text = `${text.slice(0, per.index)}${per[2] ? `, ${per[2]}` : ""}`; }
  const american = text.match(US);
  if (american) {
    const [, name, comma, volume, series, page, pin, court, year, rest] = american;
    return { ...common, form: "us", country: "US", name, comma, volume, series, page, pin, court, year, rest };
  }
  const match = text.match(/^(?:(.+?)[,\s]*)??([[(])((?:1[67]|18|19|20)\d\d)[\])](,?)\s*(?:(\d{1,3})\s+)?([A-Za-z][A-Za-z.'’&]*(?:\s[A-Za-z][A-Za-z.'’&]*){0,5}?(?:\s?\((?:NSW|R)\))?)\s+(\d{1,5})(?![\dA-Za-z])\s*(.*)$/);
  if (match && !INSTRUMENT.test(match[6])) {
    const [, name = "", bracket, year, comma, volume, code, number, tail] = match;
    const court = COURT_CODES.get(bare(code));
    const series = REPORTS.get(bare(code));
    const looksNeutral = !volume && bracket === "[" && /^[A-Z][A-Za-z]*[A-Z]{2,}[A-Za-z0-9]*$/.test(code);
    const pinRaw = tail.replace(PARALLEL, "");
    Object.assign(common, { name: name.trim(), nameComma: Boolean(name) && /^,/.test(text.slice(text.indexOf(name) + name.length)), bracket, year: Number(year), comma, typed: code, parallel: pinRaw !== tail, pinRaw: pinRaw.trim() });
    if (court && !volume) return { ...common, form: "neutral", court, number: Number(number), country: COURTS[court].country };
    if (series || volume || !looksNeutral) {
      if (!series && !/\svs?\.?\s|^ Re\s|^ In re\s|^ Ex parte\s|^ In the matter/i.test(` ${name} `)) return null;
      return { ...common, form: "reported", volume: volume ? Number(volume) : null, series: series || code, page: Number(number), country: SERIES[series]?.country || null };
    }
    return { ...common, form: "neutral", court: code, number: Number(number), country: null };
  }
  // "Ross v Chambers (Supreme Court of the Northern Territory, Kriewaldt J, 5 April 1956) 77" (r 2.3.2).
  const court = text.match(/^(.+?)(,?)\s*\(([^()]*\b(?:Court|Tribunal|Commission)\b[^()]*)\)\s*(.*)$/i);
  return court && { ...common, form: "court", name: court[1].trim(), comma: court[2], details: court[3], pinRaw: court[4] };
}

const toSubs = (text) => [...String(text || "").matchAll(/\(([0-9A-Za-z]+)\)/g)].map((match) => match[1]);

/** Read "s 6(1)(a)", "ss 5–7", "sch 2 s 18", "pt IIIC div 2", "s 6(1) (definition of 'x')". */
export function readPinpoint(input) {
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
    let token = rest.match(TOKEN);
    // "s 340(1) – A person must not" and "s 13G – 5 years": words after a dash, not the end of a span.
    const dashed = token?.[7] && token[0].search(/\s[–—-]\s/);
    if (dashed > 0 && token[8] && /^\d/.test(token[5] || "") && (!/^\d/.test(token[8]) || (!/^(?:ss|regs|rr|cls|arts)$/i.test(token[2] || "") && /^\s+[a-z]{3,}/.test(rest.slice(token[0].length))))) token = rest.slice(0, dashed).match(TOKEN);
    if (!token || (!token[5] && !token[6])) break;
    const [all, joiner, unitWord, dot, gap, numberRaw, subsRaw, dash, toNumber, toRaw] = token;
    const unit = unitWord ? UNIT_OF[unitWord.toLowerCase()] : null;
    const one = unit ? singular(unit) : last?.unit;
    if (!one) break;
    // "s 5 cites nothing", "s 5, a court may": a word after a pinpoint is not another number.
    if (!unitWord && numberRaw && !/^\d/.test(numberRaw) && !(last?.container && /^[IVXLC]+[A-Z]*$/.test(numberRaw))) break;
    // "s 5B applies" is not "app lies", and "part is" has no number.
    if (unitWord && numberRaw && !/^\d/.test(numberRaw) && ((!gap && !dot) || !/^(?:[A-Z]{1,8}|[ivxlc]+[a-h]?)$/.test(numberRaw))) break;
    let number = numberRaw?.toUpperCase() || null;
    let subs = toSubs(subsRaw);
    let to = toNumber || toRaw ? { number: toNumber?.toUpperCase() || null, subs: toSubs(toRaw) } : null;
    // "s 6-5" is one section number in Acts such as the ITAA 1997; "ss 5-7" and "s 5B-5D" are spans.
    const letters = /^(\d+)[A-Z]+$/;
    if (dash === "-" && to?.number && unit === one && number && !(letters.test(number) && letters.test(to.number) && number.match(letters)[1] === to.number.match(letters)[1])) {
      number = `${number}-${to.number}`;
      if (to.subs.length) subs = to.subs;
      to = null;
    }
    // "s 6 subsection 1" and "s 6 paragraph (a)" are parts of s 6.
    if (unitWord && last && !last.container && !to && (one === "sub-s" || one === "para") && (number || subs.length)) {
      last.subs = [...last.subs, ...(number ? [/^\d/.test(number) ? number : number.toLowerCase()] : []), ...subs];
      written.push({ merged: true, unit: last.unit, number: last.number, subs: last.subs });
      rest = rest.slice(all.length).trim();
      continue;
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

const PIN_STARTS = new RegExp(`[,\\s]+(?:(?:${UNIT})\\.?\\s*(?:\\d|[IVX]+\\b)|\\((?:Cth|Commonwealth)\\)).*$`, "i");
/**
 * The name of a Commonwealth law in what is typed so far, and what follows it, or null when the
 * text is something else: a case, a title in quotation marks, another jurisdiction's law.
 */
export function nameTyped(text) {
  const plain = text.replace(/[*_]/g, "").replace(SIGNAL, "").trim();
  if (/\sv\.?\s|[‘’“”"<>]|https?:|^ibid|\(\s*n\s*\d/i.test(plain) || /[([](?:18|19|20)\d\d[)\]]/.test(plain)) return null;
  const other = plain.match(/\(([^()]{2,24})\)/g)?.some((one) => { const inside = one.slice(1, -1); return (toJurisdiction(inside) || "Cth") !== "Cth" || toCountry(inside); });
  if (other || /\b(?:18|19|20)\d\d\s+(?:NSW|Vic|Qld|SA|WA|Tas|ACT|NT)\b/.test(plain)) return null;
  if (/^(?:the )?(?:australian |commonwealth )?constitution\b/i.test(plain)) return null;
  const first = plain.match(/^((?:ss?|sections?)\.?\s*\d\S*)\s+(?:of\s+)?(?:the\s+)?(.+)$/i);
  if (first) return nameTyped(`${first[2]} ${first[1]}`);
  const pin = plain.match(PIN_STARTS);
  return { name: (pin ? plain.slice(0, pin.index) : plain).replace(/[,\s]+$/, "").replace(/^the\s+/i, ""), rest: pin ? pin[0].replace(/^[,\s]+/, "").replace(/^\((?:Cth|Commonwealth)\),?\s*/i, "") : "" };
}

/** A suggested Act as a citation. The Australian Consumer Law is schedule 2 of its Act. */
export const suggested = (name, { name: typed, rest }) => `${name} (Cth)${/^(?:acl|australian consumer law)\b/i.test(typed) && CODES["Australian Consumer Law"].startsWith(name) && !/^sch/i.test(rest) ? " sch 2" : ""}${rest ? ` ${rest}` : ""}`;
