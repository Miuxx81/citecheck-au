// Checks a citation against the Australian Guide to Legal Citation (4th ed, 2018) and writes
// the corrected form. Each issue names its rule. "check" marks what only the writer can see.
import { COURTS, SERIES, formatPin, inBrackets, plural, singular } from "./citation.js";

const key = (text) => text.toLowerCase().replace(/[‘’',.]/g, "").replace(/\s+/g, " ").trim();
const sameName = (a, b) => key(a) === key(b);

/** :return: {applies, issues, corrected, parts}. corrected has its italics between asterisks. */
export function checkForm(cite, known = null) {
  const issues = [];
  const add = (rule, message, level = "fix") => { if (!issues.some((other) => other.message === message)) issues.push({ level, rule, message }); };
  const make = cite.type === "case" ? (cite.form === "neutral" ? neutral : reported) : cite.type === "legislation" ? (cite.constitution ? constitution : legislation) : null;
  if (!make) return { applies: false, issues: [], corrected: null };
  const [italic, roman] = make(cite, add, known);
  return { applies: true, issues, corrected: italic ? `*${italic}*${roman}` : roman, parts: { italic, roman } };
}

function pinpoints(cite, add) {
  for (const [index, { unitWord, dot, gap, unit, number, subsRaw, dash, to, joiner }] of cite.written.entries()) {
    if (unitWord && unitWord !== unit) add("3.1.4", `Write “${unit}”, not “${unitWord}”.`);
    if (dot) add("3.1.4", `No full stop after “${unit}”.`);
    if (unitWord && !gap && number) add("3.1.4", `Put a space between “${unit}” and the number.`);
    if (/^sub-ss?$/.test(unit || "") && number) add("3.1.4", `Use the highest level cited: “s ${number}${subsRaw.replace(/\s/g, "")}”.`);
    if (/\s\(/.test(subsRaw || "")) add("3.1.4", "No space inside a pinpoint: “s 6(1)(a)”.");
    if (joiner) add("3.1.5", `Separate pinpoints with a comma, not “${joiner}”.`);
    if (dash && to && dash !== "–") add("3.1.5", "Use an en dash (–) for a span.");
    const next = cite.written[index + 1];
    const several = Boolean(to || (next && !next.unit));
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

function constitution(cite, add) {
  const long = /Commonwealth of Australia/.test(cite.title);
  if (long) add("3.6", "Cite as “Australian Constitution”, or “Constitution” when it is clear which one.", "check");
  const title = long ? "Australian Constitution" : cite.title;
  const pins = pinpoints(cite, add);
  titleItalics(cite, title, add, "3.6");
  return [title, pins];
}

function legislation(cite, add, known) {
  const typed = `${cite.title} ${cite.year || "(year?)"}`;
  const title = known?.name && sameName(known.name, typed) ? known.name : typed;
  if (cite.pinpointFirst) add("3.1.4", "Put the pinpoint after the jurisdiction, not before the title.");
  if (cite.yearMissing) add("3.1.2", "Add the year the Act was passed.");
  if (title !== typed) add("3.1.1", `The Register's title is “${title}”.`);
  if (cite.wrappedYear) add("3.1.2", "The year is part of the title. Do not put it in brackets.");
  const jurisdiction = cite.jurisdiction || (known ? "Cth" : null);
  if (!cite.jurisdiction) add("3.1.3", `Add the jurisdiction after the year: “(${jurisdiction || "NSW"})”.`);
  else if (cite.jurisdictionRaw !== jurisdiction) add("3.1.3", `Write “(${jurisdiction})”, not “(${cite.jurisdictionRaw})”.`);
  const roman = ` (${jurisdiction || "…"})${pinpoints(cite, add)}`;
  if (cite.isBill) {
    if (cite.italics.length) add("3.2", "Do not italicise a Bill's title or year.");
    return ["", title + roman];
  }
  titleItalics(cite, title, add, "3.1.1–3.1.2");
  return [title, roman];
}

// Pasted text loses its italics, so this speaks only when it can see some.
function titleItalics({ italics: [marked], year }, title, add, rule) {
  if (!marked) return;
  if (/\([A-Z][A-Za-z]{1,3}\)$/.test(marked)) add("3.1.3", "Do not italicise the jurisdiction.");
  else if (year && !marked.includes(year)) add("3.1.2", "Italicise the year as well as the title.");
  else if (!sameName(marked, title)) add(rule, "Italicise the whole title and year, and nothing else.", "check");
}

function parties(cite, add) {
  const name = cite.name.replace(/,$/, "").replace(/\s(vs\.?|v\.|V\.?)\s/g, () => { add("2.1", "Write “v” between the parties, with no full stop."); return " v "; });
  if (cite.italics.length && !sameName(cite.italics[0], name)) add("2.1", "Italicise the case name only.", "check");
  return name;
}

/** Tidy a case pinpoint. rule is where AGLC4 puts commas for this kind of citation. */
function casePin(cite, add, rule, write) {
  if (!cite.pinRaw) return "";
  if (!/^,/.test(cite.pinRaw)) add(rule, "Put a comma before the pinpoint.");
  if (/^,?\s*at\s/i.test(cite.pinRaw)) add(rule, "Leave out “at”.");
  if (/\d\]?\s*-\s*\[?\d/.test(cite.pinRaw)) add("1.1.7", "Use an en dash (–) for a span.");
  return `, ${write(cite.pinRaw.replace(/^,\s*/, "").replace(/^at\s+/i, "")).replace(/(\d\]?)\s*-\s*(\[?\d)/g, "$1–$2")}`;
}

function neutral(cite, add) {
  const { from } = COURTS[cite.court];
  const name = parties(cite, add);
  if (cite.bracket !== "[") add("2.2.1", "Put the year of a neutral citation in square brackets.");
  if (from && cite.year < from) add("2.3.1", `${cite.court} has given its own neutral citations only since ${from}. Cite the report.`);
  else add("2.2.2", "If the case is reported, cite the report.", "check");
  const pin = casePin(cite, add, "1.1.6", (text) => {
    const bare = text.replace(/^paras?\.?\s*/i, "");
    if (bare !== text) add("1.1.6", "Leave out “para”.");
    if (!/^\d/.test(bare)) return bare;
    add("1.1.6", "Put paragraph numbers in square brackets.");
    return bare.replace(/\d+/g, "[$&]");
  });
  return [name, ` [${cite.year}] ${cite.court} ${cite.number}${pin}`];
}

function reported(cite, add) {
  const series = SERIES[cite.series];
  const name = parties(cite, add);
  const round = series?.byVolume || cite.bracket === "(";
  if (series?.byVolume && cite.bracket === "[") add("2.2.1", `${cite.series} is numbered by volume, so the year goes in round brackets.`);
  if (series?.byVolume && !cite.volume) add("2.2.1", `Add the ${cite.series} volume number.`);
  if (series && !series.authorised) add("2.2.2", `${cite.series} is not an authorised report. Use the authorised one if there is one.`, "check");
  if (!series) add("2.2.2", `Report series not recognised: “${cite.series}”.`, "check");
  const pin = casePin(cite, add, "2.2.5", (text) => text);
  return [name, ` ${round ? `(${cite.year})` : `[${cite.year}]`} ${cite.volume ? `${cite.volume} ` : ""}${cite.series} ${cite.page}${pin}`];
}

/** Built from the citation alone. AustLII is never opened. */
export function austliiLink(cite) {
  if (cite.type !== "case") return null;
  if (cite.form === "neutral") return `https://www.austlii.edu.au/cgi-bin/viewdoc/au/cases/${COURTS[cite.court].path}/${cite.court}/${cite.year}/${cite.number}.html`;
  return `https://www.austlii.edu.au/cgi-bin/LawCite?cit=${encodeURIComponent(`(${cite.year}) ${cite.volume ? `${cite.volume} ` : ""}${cite.series} ${cite.page}`)}`;
}
