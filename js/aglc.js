// Checks a citation against the Australian Guide to Legal Citation (4th ed, 2018) and writes
// the corrected form. Each issue names its rule. "fix" is a change made in the corrected form.
// "check" marks what only the writer can see. Form says nothing about whether the source exists.
import { COUNTRY_RULE, COURTS, SERIES } from "../data/aglc.js";
import { formatPin, inBrackets, plural, singular } from "./citation.js";
import { WRITERS, dates, pages, sameWords } from "./forms.js";
import { nearestName } from "./search.js";

const meant = (typed, names) => { const near = nearestName(typed, names); return near ? ` Did you mean “${near}”?` : ""; };
const key = (text) => text.toLowerCase().replace(/&/g, "and").replace(/[‘’',.]/g, "").replace(/\s+/g, " ").trim();
const sameName = (a, b) => key(a) === key(b);
const plain = (text) => text.replace(/\*/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, " ").trim();

const collect = () => {
  const issues = [];
  const add = (rule, message, level = "fix") => { if (!issues.some((other) => other.message === message)) issues.push({ level, rule, message }); };
  return { issues, add };
};

/** Cut text with *italics* into pieces for the page. */
export const runsOf = (text) => text.split(/(\*[^*]+\*)/).filter(Boolean).map((piece) => (/^\*.+\*$/.test(piece) ? { text: piece.slice(1, -1), italic: true } : { text: piece, italic: false }));

/**
 * :param known: What the Register says of a Commonwealth law: {name}.
 * :return: {applies, issues, core, corrected, runs}. core is the source alone. corrected adds its
 *   signal and short title. Italics stand between asterisks. {braces} hold what is missing.
 */
export function checkForm(cite, known = null) {
  const { issues, add } = collect();
  const write = cite.type === "case" ? cases[cite.form] : cite.type === "legislation" ? (cite.constitution ? constitution : legislation) : WRITERS[cite.category];
  if (!write || cite.type === "unknown" || cite.type === "empty") return { applies: false, issues: [], core: null, corrected: null, runs: null };
  const core = write(cite, add, known).replace(/\s+/g, " ").replace(/\*\s*\*/g, " ").trim();
  // Nothing is changed in silence.
  if (plain(core) !== plain(cite.text) && !issues.some((issue) => issue.level === "fix")) add("1.6", "Spacing or punctuation corrected.");
  if (/\.\.\.|…/.test(cite.text) && /\.\.\./.test(cite.text)) add("1.5.3", "Use the ellipsis character (…), with a space on each side.");
  const corrected = `${signalOf(cite, add)}${core}${clauseOf(cite, add)}${shortOf(cite, add)}`.replace(/\.\.\./g, "…");
  return { applies: true, issues, core, corrected, runs: runsOf(corrected) };
}

const cases = { neutral, reported, court: unreported, us: american };
const SIGNALS = ["See, eg,", "See also", "See especially", "See generally", "But see", "See", "Cf"];
export function signalOf({ signal }, add) {
  if (!signal) return "";
  const form = /e\.?g|for example/i.test(signal) ? "See, eg," : SIGNALS.find((one) => one.toLowerCase() === signal.toLowerCase().replace(/\./g, ""));
  if (!form) { add("1.2", `“${signal}” is not an AGLC4 signal. Use See, See also, See especially, See generally, Cf or But see.`, "check"); return `${signal} `; }
  if (form !== signal) add("1.2", `Write the signal as “${form}”.`);
  return `${form} `;
}

export const clauseOf = ({ clause }, add) => {
  if (!clause) return "";
  const form = /^(?:my|own)|^emphasis (?:mine|ours|supplied)/i.test(clause) ? "emphasis added" : clause.toLowerCase();
  if (form !== clause) add("1.5.7", `Write “(${form})”.`);
  return ` (${form})`;
};

const ITALIC_SHORT = new Set(["reported", "unreported", "act", "stateAct", "delegated", "foreignLaw", "foreignCase", "book", "report", "treaty", "icj", "tribunal"]);
export function shortOf({ short, category }, add) {
  if (!short) return "";
  if (short.lead) add("1.4.4", "Leave out “hereinafter” before a short title.");
  if (!/[‘']/.test(short.mark)) add("1.4.4", "Put the short title in single quotation marks inside the brackets.");
  return ` (‘${ITALIC_SHORT.has(category) ? `*${short.title}*` : short.title}’)`;
}

function pinpoints(cite, add) {
  const merged = cite.written.find((one) => one.merged);
  if (merged) add("3.1.4", `Put subsections and paragraphs straight after the number: “${merged.unit} ${merged.number}${inBrackets(merged.subs)}”.`);
  for (const [index, { merged: part, unitWord, dot, gap, unit, number, subsRaw, dash, to, joiner }] of cite.written.entries()) {
    if (part) continue;
    if (unitWord && unitWord !== unit) add("3.1.4", `Write “${unit}”, not “${unitWord}”.`);
    if (dot) add("3.1.4", `No full stop after “${unit}”.`);
    if (unitWord && !gap && number) add("3.1.4", `Put a space between “${unit}” and the number.`);
    if (/^sub-ss?$/.test(unit || "") && number) add("3.1.4", `Use the highest level cited: “s ${number}${subsRaw.replace(/\s/g, "")}”.`);
    if (/\s\(/.test(subsRaw || "")) add("3.1.4", "No space inside a pinpoint: “s 6(1)(a)”.");
    if (joiner) add("3.1.5", `Separate pinpoints with a comma, not “${joiner}”.`);
    if (dash && to && dash !== "–") add("3.1.5", "Use an en dash (–) for a span.");
    const next = cite.written[index + 1];
    const several = Boolean(to || (next && !next.unit && !next.merged));
    if (several && unit && singular(unit) === unit) add("3.1.5", `Use the plural “${plural(unit)}” for more than one.`);
    if (!several && unit && singular(unit) !== unit) add("3.1.4", `Use the singular “${singular(unit)}” for one.`);
  }
  if (/^,/.test(cite.pinRaw)) add("3.1.4", "No comma before the pinpoint.");
  if (cite.pinLeftover) add("3.1.4", `Not readable: “${cite.pinLeftover}”.`, "check");
  return writePins(cite);
}

function writePins({ pins, pinLeftover, definition }) {
  if (!pins.length) return pinLeftover ? ` ${pinLeftover}` : "";
  const groups = [];
  for (const pin of pins) {
    const group = groups.at(-1);
    if (group?.[0].unit === pin.unit && JSON.stringify(group[0].within) === JSON.stringify(pin.within)) group.push(pin);
    else groups.push([pin]);
  }
  const out = groups.map((group) => {
    if (group.length === 1) return formatPin(group[0]);
    const lead = formatPin({ ...group[0], subs: [], to: null }).replace(/\S+ \S+$/, "");
    const items = group.map((pin, i) => {
      const before = group[i - 1];
      const repeat = before?.number === pin.number && pin.subs.length;
      // "ss 180(1)(a), (b)": leave out what the item before already said.
      let shared = 0;
      while (repeat && shared < pin.subs.length - 1 && before.subs[shared] === pin.subs[shared]) shared += 1;
      return `${repeat ? "" : pin.number}${inBrackets(pin.subs.slice(shared))}${pin.to ? `–${pin.to.number || ""}${inBrackets(pin.to.subs)}` : ""}`;
    });
    return `${lead}${plural(group[0].unit)} ${items.join(", ")}`;
  });
  return ` ${out.join(", ")}${definition ? ` (definition of ‘${definition.term}’${definition.subs.length ? ` para ${inBrackets(definition.subs)}` : ""})` : ""}`;
}

const withHistory = ({ history, text }, add) => {
  if (!history) return "";
  if (/^as amended$/i.test(history)) { add("3.8", "“As amended” is taken as read. Leave it out unless the history matters."); return ""; }
  if (!/,\s*$/.test(text.split(history)[0])) add("3.8", "Put a comma before the history of the provision.");
  return `, ${dates(history, add).replace(/([A-Z][\w\s(),’'-]*? Act (?:\(No \d+\) )?\d{4})/g, "*$1*")}`;
};

function constitution(cite, add) {
  if (cite.covering) {
    if (!/ Act\b/.test(cite.title)) add("3.6", "A covering clause is in the Act of 1900 that enacts the Constitution, not in the Constitution. Cite that Act.");
    else if (!/63 & 64 Vict, c 12/.test(cite.text)) add("3.6", "Give the Act’s regnal year and chapter after “(Imp)”: 63 & 64 Vict, c 12.");
    const pins = pinpoints(cite, add);
    titleItalics(cite, "Commonwealth of Australia Constitution Act 1900", add, "3.6");
    return `*Commonwealth of Australia Constitution Act 1900* (Imp) 63 & 64 Vict, c 12,${pins}${withHistory(cite, add)}`;
  }
  const long = /Commonwealth of Australia/.test(cite.title);
  const title = long ? "Australian Constitution" : cite.title.replace(/^The\s+/, "");
  if (/^The\s/.test(cite.title)) add("3.6", "Leave out “The” before the title.");
  if (!long && /\((?:Cth|Commonwealth)\)/i.test(cite.text)) add("3.6", "Leave out “(Cth)”. The Constitution takes no jurisdiction.");
  if (long) add("3.6", "Cite as “Australian Constitution”, or “Constitution” when it is clear which one.");
  const pins = pinpoints(cite, add);
  titleItalics(cite, cite.title, add, "3.6");
  return `*${title}*${pins}${withHistory(cite, add)}`;
}

function legislation(cite, add, known) {
  const raw = `${cite.title} ${cite.year || "{year}"}`;
  const typed = raw.replace(/\bNo\.\s*(?=\d)/g, "No ");
  if (typed !== raw) add("1.6.1", "Write “No”, with no full stop.");
  const title = known?.name && sameName(known.name, typed) ? known.name.replace(/\bNo\.\s*(?=\d)/g, "No ") : typed.replace(/^The\s+(?=.*\b(?:Act|Regulations?|Rules)\b)/, () => { add("3.1.1", "Leave out “The” before the title."); return ""; });
  if (cite.code) add("3.1.4", `The ${cite.code} is a schedule to an Act. Cite it through that Act.`);
  if (cite.pinpointFirst) add("3.1.4", "Put the pinpoint after the jurisdiction, not before the title.");
  if (cite.yearMissing) add("3.1.2", "Add the year the Act was passed.");
  if (known?.name && title !== typed) add("3.1.1", `The Register's title is “${title}”.`);
  if (cite.wrappedYear) add("3.1.2", "The year is part of the title. Do not put it in brackets.");
  const jurisdiction = cite.jurisdiction || (known ? "Cth" : null);
  const rule = cite.country ? `${COUNTRY_RULE[cite.country] || "26"}` : "3.1.3";
  if (!cite.jurisdiction) add("3.1.3", `Add the jurisdiction after the year: “(${jurisdiction || "NSW"})”.`);
  else if (cite.looseJurisdiction) add("3.1.3", `Put the jurisdiction in brackets: “(${jurisdiction})”.`);
  else if (cite.jurisdictionRaw !== jurisdiction) add(rule, `Write “(${jurisdiction})”, not “(${cite.jurisdictionRaw})”.`);
  const roman = ` (${jurisdiction || "{jurisdiction}"})${pinpoints(cite, add)}${withHistory(cite, add)}`;
  if (cite.isBill) {
    if (cite.italics.length) add("3.2", "Do not italicise a Bill's title or year.");
    return title + roman;
  }
  titleItalics(cite, title, add, "3.1.1–3.1.2");
  return `*${title}*${roman}`;
}

// Pasted text loses its italics, so this speaks only when it can see some.
function titleItalics({ italics: [marked], italicsShown, year }, title, add, rule) {
  if (!italicsShown) return;
  if (!marked) add(rule, year ? "Italicise the title and the year." : "Italicise the title.");
  else if (/\([A-Z][A-Za-z]{1,3}\)$/.test(marked)) add("3.1.3", "Do not italicise the jurisdiction.");
  else if (year && !marked.includes(year)) add("3.1.2", "Italicise the year as well as the title.");
  else if (!sameName(marked, title)) add(rule, "Italicise the whole title and year, and nothing else.");
}

/** The parties' names (r 2.1). */
function parties(cite, add) {
  let name = cite.name.replace(/,$/, "");
  const typed = name;
  const change = (pattern, to, rule, message) => { const next = name.replace(pattern, to).trim(); if (next !== name) { name = next; add(rule, message); } };
  change(/\s(?:vs\.?|v\.|V\.?|versus)\s/g, " v ", "2.1.11", "Write “v” between the parties, with no full stop.");
  change(/,?\s+(?:&|and)\s+(?:Anor|Ors|Another|Others)\b\.?/gi, "", "2.1.1", "Name only the first party on each side, without “& Anor” or “& Ors”.");
  change(/^In re\s|^In the matter of\s/i, "Re ", "2.1.8", "Write “Re”.");
  change(/\bex\.? parte\b/gi, "Ex parte", "2.1.9", "Write “Ex parte”.");
  change(/^(?:Regina|Rex|The (?:Queen|King)) v /, "R v ", "2.1.4", "Write “R” when the Crown is the first party.");
  change(/\bCommonwealth of Australia\b/g, "Commonwealth", "2.1.3", "Write “Commonwealth”, not “Commonwealth of Australia”.");
  change(/\b(?:The )?State of (?=New South Wales|Victoria|Queensland|South Australia|Western Australia|Tasmania)/g, "", "2.1.3", "Leave out “State of”.");
  change(/\bProprietary\b/g, "Pty", "2.1.2", "Shorten “Proprietary” to “Pty”.");
  change(/\bLimited\b/g, "Ltd", "2.1.2", "Shorten “Limited” to “Ltd”.");
  change(/\bIncorporated\b/g, "Inc", "2.1.2", "Shorten “Incorporated” to “Inc”.");
  change(/\bCompany(?= (?:Pty|Ltd|of)\b|$| v )/g, "Co", "2.1.2", "Shorten “Company” to “Co”.");
  change(/\b(Pty|Ltd|Inc|Co|No|Corp|Dr|Mr|Mrs)\./g, "$1", "1.6.1", "No full stops in abbreviations.");
  change(/\b(?:[A-Z]\.){2,}/g, (all) => all.replace(/\./g, ""), "1.6.1", "No full stops in abbreviations.");
  if (cite.nameComma) add("2.2.1", "No comma between the case name and the year.");
  if (!name) add("2.1.15", "The case name is missing. Leave it out only if your sentence gives it in full.", "check");
  if (cite.italicsShown && name) {
    if (!cite.italics.length) add("2.1.1", "Italicise the case name.");
    else if (!cite.italics.some((words) => sameWords(words, typed) || sameWords(words, name))) add("2.1.1", "Italicise the whole case name, including “v”, and nothing else.");
  }
  return name ? `*${name}* ` : "";
}

/** A case's pinpoint, judge and later history. */
function caseTail(cite, add, rule, { paragraphs = false, comma = true } = {}) {
  let pin = cite.pinRaw || "";
  let court = "";
  const bracket = pin.match(/^\(([^()\d]+)\)\s*/) || pin.match(/\s*\(([^()\d]+)\)$/);
  // "(Burge)" after Burge v Swarbrick is a short title without its quotation marks.
  if (bracket && !cite.short && cite.name.includes(bracket[1].trim())) {
    add("1.4.4", `Put a short title in quotation marks: (‘${bracket[1].trim()}’).`);
    return `${caseTail({ ...cite, pinRaw: pin.replace(bracket[0], "") }, add, rule, { paragraphs, comma })} (‘*${bracket[1].trim()}*’)`;
  }
  if (bracket) { court = ` (${bracket[1]})`; pin = pin.replace(bracket[0], ""); }
  if (pin) {
    if (comma && !/^,/.test(pin)) add(rule, "Put a comma before the pinpoint.");
    if (!comma && /^,/.test(pin)) add(rule, "No comma before the pinpoint.");
    pin = pages(pin.replace(/^[,\s]+/, ""), add);
    if (paragraphs && /^\d/.test(pin)) { add("1.1.6", "Put paragraph numbers in square brackets."); pin = pin.replace(/(\d+)–(\d+)/g, (_all, from, to) => `${from}–${to.length < from.length ? from.slice(0, from.length - to.length) + to : to}`).replace(/\d+/g, "[$&]"); }
    if (!paragraphs && /^\[/.test(pin)) { add("2.2.5", "A report has pages, so give the page. The paragraph can follow it: “346 [23]”."); pin = `{page} ${pin}`; }
    if (!pin) pin = "";
  }
  let judges = "";
  if (cite.judges) {
    const name = cite.judges.replace(/^per\s+/i, "").replace(/\bChief Justice (\w[\w’'-]*)/g, "$1 CJ").replace(/\bJustice (\w[\w’'-]*)/g, "$1 J").replace(/\b(CJ|JJ?A?|P)\./g, "$1").replace(/\s+&\s+/g, " and ");
    if (name !== cite.judges) add("2.4.1", "Name the judge in brackets after the pinpoint, without “per”: “(Mason CJ)”.");
    judges = ` (${name})`;
  }
  let later = "";
  if (cite.later) {
    const word = `${/^a/i.test(cite.later.word) ? "aff" : "rev"}${/ing$|g$/i.test(cite.later.word) ? (/^a/i.test(cite.later.word) ? "irming" : "ersing") : "d"}`;
    if (word !== cite.later.word) add("2.5", `Write “${word}”.`);
    later = `, ${word} ${laterCase(cite.later, add)}`;
  }
  if (cite.parallel) add("2.2.7", "Give one citation only. Parallel citations have been removed.");
  return `${court && cite.form === "neutral" ? court : ""}${pin ? `${comma ? "," : ""} ${pin}` : ""}${judges}${court && cite.form !== "neutral" ? court : ""}${later}`;
}

/** The other decision in a case's history, corrected like any case. Its name is left out when it is the same. */
function laterCase({ rest, cite }, add) {
  const write = cite.type === "case" && cases[cite.form];
  return write ? write(cite, (rule, message, level) => level !== "check" && add(rule, message, level)).trim() : rest;
}

function neutral(cite, add) {
  const { from } = COURTS[cite.court] || {};
  const name = parties(cite, add);
  if (cite.bracket !== "[") add("2.3.1", "Put the year of a neutral citation in square brackets.");
  if (cite.comma) add("2.3.1", "No comma after the year.");
  if (cite.typed !== cite.court) add("2.3.1", `Write the court as “${cite.court}”.`);
  if (!COURTS[cite.court]) add("2.3.1", `Court identifier not recognised: “${cite.court}”.${meant(cite.court, Object.keys(COURTS))}`, "check");
  if (from && cite.year < from) add("2.3.1", `${cite.court} has given its own neutral citations only since ${from}. Cite the report.`);
  else if (!cite.country) add("2.2.2", "If the case is reported, cite the report.", "check");
  return `${name}[${cite.year}] ${cite.court} ${cite.number}${caseTail(cite, add, "2.3.1", { paragraphs: true })}`;
}

function reported(cite, add) {
  const series = SERIES[cite.series];
  const name = parties(cite, add);
  const round = series?.byVolume || cite.bracket === "(";
  if (cite.typed !== cite.series) add("2.2.3", `Write the report series as “${cite.series}”.`);
  if (cite.comma) add("2.2.1", "No comma after the year.");
  if (cite.yearLast) add("2.2.1", "Put the year before the volume: “(1992) 175 CLR 1”.");
  if (series?.byVolume && cite.bracket === "[") add("2.2.1", `${cite.series} is numbered by volume, so the year goes in round brackets.`);
  if (series?.byVolume && !cite.volume) add("2.2.1", `Add the ${cite.series} volume number.`);
  if (series && !series.authorised && !series.country) add("2.2.2", `${cite.series} is not an authorised report. Use the authorised one if there is one.`, "check");
  if (!series) add("2.2.3", `Report series not recognised: “${cite.series}”.${meant(cite.series, Object.keys(SERIES))}`, "check");
  return `${name}${round ? `(${cite.year})` : `[${cite.year}]`} ${cite.volume ? `${cite.volume} ` : series?.byVolume ? "{volume} " : ""}${cite.series} ${cite.page}${caseTail(cite, add, "2.2.5")}`;
}

/** An unreported decision with no neutral citation (r 2.3.2). */
function unreported(cite, add) {
  const name = parties(cite, add);
  if (cite.comma) add("2.3.2", "No comma before the bracket.");
  const bare = cite.details.replace(/\bunreported\b,?\s*/i, "");
  if (bare !== cite.details) add("2.3.2", "Leave out “unreported”.");
  const details = dates(bare, add).replace(/,\s*$/, "");
  if (!/\b(?:CJ|J|JJ|JA|JJA|P|AJ|Judge|Member|Magistrate|Commissioner|Master|Registrar)\b/.test(details)) add("2.3.2", "Name the judge between the court and the date.", "check");
  if (!/\d{1,2} [A-Z][a-z]+ \d{4}/.test(details)) add("2.3.2", "Give the full date of the decision.");
  return `${name}(${details}${/\d{1,2} [A-Z][a-z]+ \d{4}/.test(details) ? "" : ", {full date}"})${caseTail(cite, add, "2.3.2", { comma: false })}`;
}

/** Brown v Board of Education, 347 US 483 (1954) (r 25.1). */
function american(cite, add) {
  const name = parties({ ...cite, name: cite.name.replace(/,$/, "") }, add).trim();
  const series = cite.series.replace(/\./g, "").replace(/\s+/g, " ").replace(/^F(\d)/, "F $1").replace(/Supp(\d)/, "Supp $1");
  if (!cite.comma) add("25.1.1", "Put a comma after the parties' names.");
  if (series !== cite.series || /\./.test(cite.court)) add("1.6.1", "No full stops in abbreviations.");
  const pin = cite.pin ? pages(cite.pin, add) : "";
  return `${name}, ${cite.volume} ${series} ${cite.page}${pin ? `, ${pin}` : ""} (${[cite.court.replace(/\./g, "").replace(/,$/, ""), cite.year].filter(Boolean).join(", ")})${cite.judges ? ` (${cite.judges})` : ""}`;
}

/** The pinpoint of a repeat reference, written as its source needs. Returns "" or " s 6(1)". */
export function repeatPin(cite, raw, add, readPin) {
  const text = raw.replace(/^[,\s]+/, "").replace(/^at\s+/i, "");
  if (!text) return "";
  if (cite?.type === "legislation") { const read = readPin(text); return read.pins.length ? pinpoints(read, add) : ` ${text}`; }
  if (cite?.form === "neutral") { const pin = pages(text, add); if (/^\d/.test(pin)) { add("1.1.6", "Put paragraph numbers in square brackets."); return ` ${pin.replace(/\d+/g, "[$&]")}`; } return ` ${pin}`; }
  if (cite?.category === "treaty") return ` ${text.replace(/^Articles?\b\.?|^Art\.?(?=\s)/i, (word) => { if (word !== "art") add("8.7", "Write “art” for an article."); return "art"; })}`;
  return ` ${pages(text, add)}`;
}

/** Built from the citation alone. AustLII is never opened. */
export function austliiLink(cite) {
  if (cite.type !== "case" || cite.country || !["neutral", "reported"].includes(cite.form)) return null;
  if (cite.form === "neutral" && !COURTS[cite.court]?.path) return null;
  if (cite.form === "neutral") return `https://www.austlii.edu.au/cgi-bin/viewdoc/au/cases/${COURTS[cite.court].path}/${cite.court}/${cite.year}/${cite.number}.html`;
  return `https://www.austlii.edu.au/cgi-bin/LawCite?cit=${encodeURIComponent(`(${cite.year}) ${cite.volume ? `${cite.volume} ` : ""}${cite.series} ${cite.page}`)}`;
}
