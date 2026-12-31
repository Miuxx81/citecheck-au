// Reads an Australian legal citation, typed the way people really type them, into parts.
// It never guesses: what it cannot read comes back as type "unknown".

export const JURISDICTIONS = {
  Cth: ["cth", "commonwealth", "c'th", "c’th", "clth", "federal"],
  ACT: ["act", "a.c.t."],
  NSW: ["nsw", "n.s.w.", "new south wales"],
  NT: ["nt", "n.t.", "northern territory"],
  Qld: ["qld", "queensland", "q'ld"],
  SA: ["sa", "s.a.", "south australia"],
  Tas: ["tas", "tas.", "tasmania"],
  Vic: ["vic", "vic.", "victoria"],
  WA: ["wa", "w.a.", "western australia"],
};

// Unit words as people write them, mapped to the AGLC4 rule 3.1.4 abbreviation.
const UNIT_WORDS = {
  "sub-section": "sub-s", "sub-sections": "sub-ss", subsection: "sub-s", subsections: "sub-ss",
  "sub-ss": "sub-ss", "sub-s": "sub-s", subs: "sub-s",
  sections: "ss", section: "s", secs: "ss", sec: "s", ss: "ss", s: "s", "§": "s",
  "sub-division": "sub-div", subdivision: "sub-div", "sub-div": "sub-div", subdiv: "sub-div",
  divisions: "divs", division: "div", divs: "divs", div: "div",
  parts: "pts", part: "pt", pts: "pts", pt: "pt",
  chapters: "chs", chapter: "ch", chs: "chs", ch: "ch",
  schedules: "schs", schedule: "sch", schs: "schs", sch: "sch", sched: "sch",
  clauses: "cls", clause: "cl", cls: "cls", cl: "cl",
  regulations: "regs", regulation: "reg", regs: "regs", reg: "reg",
  rules: "rr", rule: "r", rr: "rr", r: "r",
  articles: "arts", article: "art", arts: "arts", art: "art",
  items: "items", item: "item",
};
const SINGULAR = { ss: "s", "sub-ss": "sub-s", divs: "div", pts: "pt", chs: "ch", schs: "sch", cls: "cl", regs: "reg", rr: "r", arts: "art", items: "item" };
const PLURAL = Object.fromEntries(Object.entries(SINGULAR).map(([many, one]) => [one, many]));
export const singular = (unit) => SINGULAR[unit] || unit;
export const plural = (unit) => PLURAL[unit] || unit;

const UNIT_PATTERN = Object.keys(UNIT_WORDS).sort((a, b) => b.length - a.length)
  .map((word) => word.replace(/[-§]/g, "\\$&")).join("|");
const NUMBER = "(?:\\d+[A-Z]{0,4}(?:\\.\\d+[A-Z]{0,3})*|[IVXLC]+[A-Z]{0,3}|[A-Z])";
const SUBS = "(?:\\s?\\([0-9]{1,3}[A-Z]{0,3}\\)|\\s?\\([a-zA-Z]{1,5}\\))";

const INSTRUMENT = /\b(Act|Acts|Regulations?|Rules?|Code|Ordinance|Determination|Order|Standards?|Instrument|Principles|Bill|By-?laws?|Declaration|Notice)\b/i;

/** Remove italic markup and note where it was, so AGLC checks can use it. */
function readItalics(raw) {
  const spans = [];
  const plain = raw.replace(/<(i|em)>(.*?)<\/\1>|\*([^*]+)\*|_([^_]+)_/gi, (_all, _tag, html, star, under) => {
    const text = html ?? star ?? under;
    spans.push(text.trim());
    return text;
  });
  return { plain, spans };
}

/** Split one footnote into its citations. AGLC separates sources with semicolons. */
export function splitCitations(text) {
  return text.split(/;\s*/).map((part) => part.trim()).filter(Boolean);
}

export function parseCitation(input) {
  const raw = String(input ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const { plain, spans } = readItalics(raw);
  let text = plain.trim();
  const footnote = text.match(/^(\d{1,4})\.?\s+(?=[A-Z‘'“"])/);
  if (footnote) text = text.slice(footnote[0].length);
  const signal = text.match(/^(See,? (?:eg|also|especially|generally),?|See|Cf|But see|Contra)\s+/i);
  if (signal) text = text.slice(signal[0].length);
  const endsWithStop = /\.$/.test(text);
  text = text.replace(/\.$/, "");
  // A short title introduced in brackets: ('Privacy Act').
  const short = text.match(/\s*\(\s*[‘'“"]([^’'”"]+)[’'”"]\s*\)\s*$/);
  if (short && !/definition of/i.test(short[0])) text = text.slice(0, short.index);
  const base = { raw, text, italics: spans, endsWithStop, shortTitle: short ? short[1] : null };
  if (!text) return { ...base, type: "empty" };
  const turned = turnAround(text);
  if (turned) {
    text = turned;
    base.text = turned;
    base.pinpointFirst = true;
  }
  return readConstitution(text, base) || readNeutralCase(text, base) || readReportedCase(text, base)
    || readLegislation(text, base) || { ...base, type: "unknown" };
}

/** "Section 6(1) of the Privacy Act 1988 (Cth)" becomes "Privacy Act 1988 (Cth) Section 6(1)". */
function turnAround(text) {
  const match = text.match(new RegExp(`^((?:${UNIT_PATTERN})\\.?\\s*${NUMBER}.*?)\\s+(?:of|in|under)\\s+(?:the\\s+)?(.*(?:Act|Regulations?|Rules?|Code|Constitution)\\b.*)$`, "i"));
  return match ? `${match[2]} ${match[1]}` : null;
}

function readConstitution(text, base) {
  const match = text.match(/^((?:Australian |Commonwealth )?Constitution|Commonwealth of Australia Constitution Act(?: 1900)?(?: \((?:Cth|Imp)\))?)(?=$|[\s,])\s*(.*)$/);
  if (!match) return null;
  return { ...base, type: "legislation", constitution: true, title: match[1], year: null, jurisdictionRaw: null, jurisdiction: "Cth", ...readPinpoint(match[2]) };
}

function readLegislation(text, base) {
  // The year that belongs to the title is the one followed by a jurisdiction, a pinpoint or the end.
  const pattern = new RegExp(`^(.+?)[,\\s]+((?:18|19|20)\\d\\d)(\\s*[,(\\s].*)?$`);
  const match = text.match(pattern);
  if (!match) return readYearless(text, base);
  if (!INSTRUMENT.test(match[1])) return null;
  let title = match[1].trim();
  let year = match[2];
  let rest = (match[3] || "").trim();
  const wrappedYear = /\($/.test(title);
  title = title.replace(/[,(\s]+$/, "");
  let jurisdictionRaw = null;
  let jurisdiction = null;
  const bracket = rest.match(/^,?\s*\(([^()]{1,30})\)\s*/);
  if (bracket) {
    const code = toJurisdiction(bracket[1]);
    if (code) {
      jurisdictionRaw = bracket[1];
      jurisdiction = code;
      rest = rest.slice(bracket[0].length);
    }
  }
  const isBill = /\bBill\b/.test(title);
  const isAct = /\bActs?\b|\bCode\b/.test(title);
  return { ...base, type: "legislation", constitution: false, title, year, wrappedYear, isBill, isAct, jurisdictionRaw, jurisdiction, ...readPinpoint(rest) };
}

/** "Privacy Act (Cth) s 6": the Act is named but its year is missing. */
function readYearless(text, base) {
  const match = text.match(/^((?:[\w'’(),&-]+\s+){0,12}?(?:Act|Regulations?|Rules?|Code))\b(?:\s*\(([^()]{1,30})\))?\s*(.*)$/i);
  if (!match || /\sv\s/.test(match[1])) return null;
  const code = match[2] ? toJurisdiction(match[2]) : null;
  if (match[2] && !code) return null;
  return { ...base, type: "legislation", constitution: false, title: match[1].trim(), year: null, yearMissing: true, isBill: false, isAct: true, jurisdictionRaw: code ? match[2] : null, jurisdiction: code, ...readPinpoint(match[3]) };
}

export function toJurisdiction(text) {
  const key = text.trim().toLowerCase();
  for (const [code, names] of Object.entries(JURISDICTIONS)) {
    if (names.includes(key) || names.includes(key.replace(/\./g, ""))) return code;
  }
  return null;
}

/**
 * Read "s 6(1)(a)", "ss 5–7", "sch 2 s 18", "pt IIIC div 2", "s 6(1) (definition of 'x')".
 * Returns pins, each with the containers it sits in, and what could not be read.
 */
export function readPinpoint(input) {
  const pinRaw = input.trim();
  let rest = pinRaw.replace(/^,\s*/, "");
  let definition = null;
  const defined = rest.match(/\s*\(\s*definitions? of [‘'“"](.+?)[’'”"](?:\s*para\s*((?:\([0-9A-Za-z]+\))+))?\s*\)?\s*$/i);
  if (defined) {
    definition = { term: defined[1], subs: defined[2] ? toSubs(defined[2]) : [] };
    rest = rest.slice(0, defined.index);
  }
  const pins = [];
  const written = [];
  const context = { sch: null, ch: null, pt: null, div: null, "sub-div": null };
  let last = null;
  let guard = 0;
  while (rest && guard++ < 40) {
    const token = rest.match(new RegExp(`^(?:,\\s*|;\\s*)?(?:(and|&|or)\\s+)?(?:at\\s+)?(?:(${UNIT_PATTERN})(\\.?)(\\s*))?(${NUMBER})?((?:${SUBS})*)(?:\\s*([–—-]|to)\\s*(${NUMBER})?((?:${SUBS})*))?(?=$|[\\s,;])`, "i"));
    if (!token || (!token[5] && !token[6])) break;
    const [all, joiner, unitWord, dot, gap, numberRaw, subsRaw, dash, toNumber, toSubsRaw] = token;
    let unit = unitWord ? UNIT_WORDS[unitWord.toLowerCase()] : null;
    let number = numberRaw ? numberRaw.toUpperCase() : null;
    let to = toNumber || toSubsRaw ? { number: toNumber ? toNumber.toUpperCase() : null, subs: toSubs(toSubsRaw) } : null;
    // "s 6-5" is one section number in Acts such as the ITAA 1997; "ss 5-7" is a span.
    if (dash === "-" && to && to.number && unit && singular(unit) === unit && number) {
      number = `${number}-${to.number}`;
      const joined = { subs: to.subs };
      to = null;
      token.joinedSubs = joined.subs;
    }
    const one = unit ? singular(unit) : last?.unit || null;
    if (!one) break;
    let subs = token.joinedSubs?.length ? token.joinedSubs : toSubs(subsRaw);
    if (!unitWord && !number && last) subs = inheritSubs(last.subs, subs);
    if (to?.number) to.full = fullNumber(number || last?.number, to.number);
    written.push({ all: all.trim(), joiner, unitWord, dot, gap, unit, number, subsRaw, dash, to });
    if (["sch", "ch", "pt", "div", "sub-div"].includes(one)) {
      const pin = { unit: one, number, subs, to, within: { ...context } };
      // A wider container clears the narrower ones: "pt III div 2".
      const order = ["sch", "ch", "pt", "div", "sub-div"];
      for (const key of order.slice(order.indexOf(one))) context[key] = null;
      context[one] = number;
      pin.container = true;
      pins.push(pin);
      last = pin;
    } else {
      const pin = { unit: one === "sub-s" ? "s" : one, number: number || last?.number || null, subs, to, within: { ...context } };
      if (one === "sub-s") pin.writtenAsSubsection = true;
      pins.push(pin);
      last = pin;
    }
    rest = rest.slice(all.length).trim();
  }
  // Containers that only say where a section sits are not pinpoints of their own.
  const specific = pins.filter((pin) => !pin.container);
  const containers = pins.filter((pin) => pin.container);
  const kept = specific.length ? specific : containers.slice(-1);
  return { pins: kept, written, definition, pinRaw, pinLeftover: rest || null };
}

/** After "s 180(1)(a)", a bare "(b)" means "(1)(b)"; after "s 6(1)", a bare "(2)" means "(2)". */
function inheritSubs(before, subs) {
  const roman = (sub) => /^[ivx]+$/.test(sub);
  if (before.length > 2 && roman(before.at(-1)) && roman(subs[0])) return [...before.slice(0, -1), ...subs];
  const digit = (sub) => /^\d/.test(sub);
  const level = before.findIndex((sub) => digit(sub) === digit(subs[0]));
  return level > 0 ? [...before.slice(0, level), ...subs] : level === 0 ? subs : [...before, ...subs];
}

/** "180–4" means 180 to 184. */
function fullNumber(from, to) {
  if (!from || !/^\d+$/.test(from) || !/^\d+$/.test(to) || to.length >= from.length) return to;
  return from.slice(0, from.length - to.length) + to;
}

function toSubs(text) {
  return [...String(text || "").matchAll(/\(([0-9A-Za-z]+)\)/g)].map((match) => match[1]);
}

/** Write a pin the AGLC4 way, for labels and suggestions. */
export function formatPin(pin) {
  const parts = [];
  for (const key of ["sch", "ch", "pt", "div", "sub-div"]) {
    if (pin.within?.[key] && key !== pin.unit) {
      // AGLC cites a section without its part, so only a schedule is needed for a section.
      if (key === "sch" || pin.container) parts.push(`${key} ${pin.within[key]}`);
    }
  }
  const subs = pin.subs.map((sub) => `(${sub})`).join("");
  if (pin.to) {
    const from = `${pin.number}${subs}`;
    const end = `${pin.to.number || ""}${pin.to.subs.map((sub) => `(${sub})`).join("")}`;
    parts.push(`${plural(pin.unit)} ${from}–${end}`);
  } else {
    parts.push(`${pin.unit} ${pin.number}${subs}`);
  }
  return parts.join(" ");
}

function readNeutralCase(text, base) {
  const match = text.match(/^(.+?)[,\s]*([[(])((?:19|20)\d\d)[\])]\s*([A-Z][A-Za-z]{1,9})\s+(\d{1,4})(?![\dA-Za-z])(.*)$/);
  if (!match || !COURTS[match[4]]) return null;
  return { ...base, type: "case", form: "neutral", name: match[1].trim(), bracket: match[2], year: Number(match[3]), court: match[4], number: Number(match[5]), pinRaw: match[6].trim() };
}

function readReportedCase(text, base) {
  const match = text.match(/^(.+?)[,\s]*([[(])((?:18|19|20)\d\d)[\])]\s*(?:(\d{1,3})\s+)?((?:[A-Z][A-Za-z]*\s?){1,4}?)\s+(\d{1,4})(?![\dA-Za-z])(.*)$/);
  if (!match || INSTRUMENT.test(match[5])) return null;
  const looksLikeCase = /\sv\.?\s|\svs\.?\s|^Re\s|^Ex parte\s|^In the matter/i.test(` ${match[1]} `) || SERIES[match[5].trim()];
  if (!looksLikeCase) return null;
  return { ...base, type: "case", form: "reported", name: match[1].trim(), bracket: match[2], year: Number(match[3]), volume: match[4] ? Number(match[4]) : null, series: match[5].trim(), page: Number(match[6]), pinRaw: match[7].trim() };
}

// path is the folder AustLII uses in its public URLs. from is the first year the court
// itself allocated neutral citations, where AGLC4 rule 2.3.1 gives one.
export const COURTS = {
  HCA: { name: "High Court of Australia", path: "cth", from: 1998 },
  HCASL: { name: "High Court of Australia, special leave dispositions", path: "cth", from: 2008 },
  FCA: { name: "Federal Court of Australia", path: "cth", from: 1999 },
  FCAFC: { name: "Full Court of the Federal Court of Australia", path: "cth", from: 2002 },
  FamCA: { name: "Family Court of Australia", path: "cth", from: 1998 },
  FamCAFC: { name: "Full Court of the Family Court of Australia", path: "cth", from: 2008 },
  ACTSC: { name: "Supreme Court of the ACT", path: "act", from: 1998 },
  ACTCA: { name: "ACT Court of Appeal", path: "act", from: 2002 },
  NSWSC: { name: "Supreme Court of New South Wales", path: "nsw", from: 1999 },
  NSWCA: { name: "New South Wales Court of Appeal", path: "nsw", from: 1999 },
  NSWCCA: { name: "New South Wales Court of Criminal Appeal", path: "nsw", from: 1999 },
  NTSC: { name: "Supreme Court of the Northern Territory", path: "nt", from: 1999 },
  NTCA: { name: "Northern Territory Court of Appeal", path: "nt", from: 2000 },
  NTCCA: { name: "Northern Territory Court of Criminal Appeal", path: "nt", from: 2000 },
  QSC: { name: "Supreme Court of Queensland", path: "qld", from: 1998 },
  QCA: { name: "Queensland Court of Appeal", path: "qld", from: 1998 },
  SASC: { name: "Supreme Court of South Australia", path: "sa", from: 1999 },
  SASCFC: { name: "Full Court of the Supreme Court of South Australia", path: "sa", from: 2010 },
  SASCA: { name: "South Australian Court of Appeal", path: "sa", from: null },
  TASSC: { name: "Supreme Court of Tasmania", path: "tas", from: 1999 },
  TASCCA: { name: "Tasmanian Court of Criminal Appeal", path: "tas", from: 2010 },
  TASFC: { name: "Full Court of the Supreme Court of Tasmania", path: "tas", from: 2010 },
  VSC: { name: "Supreme Court of Victoria", path: "vic", from: 1998 },
  VSCA: { name: "Victorian Court of Appeal", path: "vic", from: 1998 },
  WASC: { name: "Supreme Court of Western Australia", path: "wa", from: 1999 },
  WASCA: { name: "Western Australian Court of Appeal", path: "wa", from: 1999 },
  AATA: { name: "Administrative Appeals Tribunal", path: "cth", from: null },
  ARTA: { name: "Administrative Review Tribunal", path: "cth", from: null },
  NSWLEC: { name: "Land and Environment Court of New South Wales", path: "nsw", from: null },
};

// byVolume: the series numbers its volumes on, so the year goes in round brackets (rule 2.2.1).
export const SERIES = {
  CLR: { name: "Commonwealth Law Reports", byVolume: true, authorised: true },
  FCR: { name: "Federal Court Reports", byVolume: true, authorised: true },
  NSWLR: { name: "New South Wales Law Reports", byVolume: null, authorised: true },
  VR: { name: "Victorian Reports", byVolume: null, authorised: true },
  "Qd R": { name: "Queensland Reports", byVolume: null, authorised: true },
  SASR: { name: "South Australian State Reports", byVolume: null, authorised: true },
  WAR: { name: "Western Australian Reports", byVolume: null, authorised: true },
  ALR: { name: "Australian Law Reports", byVolume: true, authorised: false },
  ALJR: { name: "Australian Law Journal Reports", byVolume: true, authorised: false },
  FLR: { name: "Federal Law Reports", byVolume: true, authorised: false },
  ACSR: { name: "Australian Corporations and Securities Reports", byVolume: true, authorised: false },
  IPR: { name: "Intellectual Property Reports", byVolume: true, authorised: false },
  "A Crim R": { name: "Australian Criminal Reports", byVolume: true, authorised: false },
};
