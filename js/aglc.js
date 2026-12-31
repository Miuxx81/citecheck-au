// Checks a citation's form against AGLC4 (Australian Guide to Legal Citation, 4th ed, 2018)
// and writes it out the way the guide asks. Rule numbers follow the guide.
import { COURTS, SERIES, formatPin, plural, singular } from "./citation.js";

const fix = (rule, message) => ({ level: "fix", rule, message });
const look = (rule, message) => ({ level: "check", rule, message });

/**
 * :param cite: From parseCitation().
 * :param known: What the Register says: {name, jurisdiction}, when it was found.
 * :return: {applies, issues, corrected, html}. corrected marks italics with *asterisks*.
 */
export function checkForm(cite, known = null) {
  if (cite.type === "legislation") return cite.constitution ? constitution(cite) : legislation(cite, known);
  if (cite.type === "case") return cite.form === "neutral" ? neutral(cite) : reported(cite);
  return { applies: false, issues: [], corrected: null, html: null };
}

const done = (issues, italic, roman) => ({
  applies: true,
  issues,
  corrected: `*${italic}*${roman}`,
  parts: { italic, roman },
});

function pinpointIssues(cite) {
  const issues = [];
  const add = (issue) => { if (!issues.some((other) => other.message === issue.message)) issues.push(issue); };
  for (const [index, item] of cite.written.entries()) {
    const { unitWord, dot, gap, unit, number, subsRaw, dash, joiner } = item;
    if (unitWord && unitWord !== unit) add(fix("3.1.4", `Write “${unit}”, not “${unitWord}”.`));
    if (dot) add(fix("3.1.4", `No full stop after “${unit}”.`));
    if (unitWord && !gap && number) add(fix("3.1.4", `Put a space between “${unit}” and the number.`));
    if (/^sub-ss?$/.test(unit || "") && number) add(fix("3.1.4", `Use the highest level cited: “s ${number}${subsRaw.replace(/\s/g, "")}”.`));
    if (/\s\(/.test(subsRaw || "")) add(fix("3.1.4", "No space inside a pinpoint: “s 6(1)(a)”."));
    if (joiner) add(fix("3.1.5", `Separate pinpoints with a comma, not “${joiner}”.`));
    if (dash && item.to && dash !== "–") add(fix("3.1.5", "Use an en dash (–) for a span."));
    const next = cite.written[index + 1];
    const several = Boolean(item.to) || (next && !next.unit);
    if (several && unit && singular(unit) === unit) add(fix("3.1.5", `Use the plural “${plural(unit)}” for more than one.`));
    if (!several && unit && singular(unit) !== unit) add(fix("3.1.4", `Use the singular “${singular(unit)}” for one.`));
  }
  if (/^,/.test(cite.pinRaw)) add(fix("3.1.4", "No comma before the pinpoint."));
  if (cite.pinLeftover) add(look("3.1.4", `This page could not read “${cite.pinLeftover}”.`));
  return issues;
}

function writePins(cite) {
  if (!cite.pins.length) return cite.pinLeftover ? ` ${cite.pinLeftover}` : "";
  const groups = [];
  for (const pin of cite.pins) {
    const group = groups.at(-1);
    if (group && group[0].unit === pin.unit && JSON.stringify(group[0].within) === JSON.stringify(pin.within)) group.push(pin);
    else groups.push([pin]);
  }
  const subsOf = (subs) => subs.map((sub) => `(${sub})`).join("");
  const out = groups.map((group) => {
    if (group.length === 1) return formatPin(group[0]);
    const lead = formatPin({ ...group[0], subs: [], to: null }).replace(/\S+ \S+$/, "");
    const items = group.map((pin, i) => {
      const repeat = i > 0 && group[i - 1].number === pin.number && pin.subs.length;
      const end = pin.to ? `–${pin.to.number || ""}${subsOf(pin.to.subs)}` : "";
      // "ss 180(1)(a), (b)": leave out what the item before already said.
      let shared = 0;
      while (repeat && shared < pin.subs.length - 1 && group[i - 1].subs[shared] === pin.subs[shared]) shared += 1;
      return `${repeat ? "" : pin.number}${subsOf(pin.subs.slice(shared))}${end}`;
    });
    return `${lead}${plural(group[0].unit)} ${items.join(", ")}`;
  });
  const definition = cite.definition ? ` (definition of ‘${cite.definition.term}’${cite.definition.subs.length ? ` para ${subsOf(cite.definition.subs)}` : ""})` : "";
  return ` ${out.join(", ")}${definition}`;
}

function constitution(cite) {
  const issues = pinpointIssues(cite);
  let title = cite.title;
  if (/Commonwealth of Australia Constitution Act/.test(title)) {
    issues.unshift(look("3.6", "AGLC4 cites the Constitution as “Australian Constitution”, or “Constitution” when it is clear which one."));
    title = "Australian Constitution";
  }
  italics(cite, title, issues, "3.6");
  return done(issues, title, writePins(cite));
}

function legislation(cite, known) {
  const issues = [];
  const typed = `${cite.title} ${cite.year || "(year?)"}`;
  if (cite.pinpointFirst) issues.push(fix("3.1.4", "Put the pinpoint after the jurisdiction, not before the title."));
  if (cite.yearMissing) issues.push(fix("3.1.2", "Add the year the Act was passed."));
  const title = known?.name && sameName(known.name, typed) ? known.name : typed;
  if (known?.name && title === known.name && title !== typed) issues.push(fix("3.1.1", `The Register's title is “${title}”.`));
  if (cite.wrappedYear) issues.push(fix("3.1.2", "The year is part of the title. Do not put it in brackets."));
  let jurisdiction = cite.jurisdiction;
  if (!jurisdiction) {
    jurisdiction = known ? "Cth" : null;
    issues.push(fix("3.1.3", known ? "Add the jurisdiction after the year: “(Cth)”." : "Add the jurisdiction after the year, such as “(Cth)” or “(NSW)”."));
  } else if (cite.jurisdictionRaw !== jurisdiction) {
    issues.push(fix("3.1.3", `Write “(${jurisdiction})”, not “(${cite.jurisdictionRaw})”.`));
  }
  issues.push(...pinpointIssues(cite));
  if (cite.isBill) {
    if (cite.italics.length) issues.push(fix("3.2", "Do not italicise a Bill's title or year."));
    const roman = `${title} (${jurisdiction || "…"})${writePins(cite)}`;
    return { applies: true, issues, corrected: roman, parts: { italic: "", roman } };
  }
  italics(cite, title, issues, "3.1.1–3.1.2");
  return done(issues, title, `${jurisdiction ? ` (${jurisdiction})` : " (…)"}${writePins(cite)}`);
}

function italics(cite, title, issues, rule) {
  if (!cite.italics.length) {
    issues.push(look(rule, "Pasted text loses its italics. In your document, italicise the title and year, not the jurisdiction or pinpoint."));
    return;
  }
  const marked = cite.italics[0];
  if (/\([A-Z][A-Za-z]{1,3}\)$/.test(marked)) issues.push(fix("3.1.3", "Do not italicise the jurisdiction."));
  else if (cite.year && !marked.includes(cite.year)) issues.push(fix("3.1.2", "Italicise the year as well as the title."));
  else if (!sameName(marked, title)) issues.push(look(rule, "Italicise the whole title and year, and nothing else."));
}

const sameName = (a, b) => key(a) === key(b);
const key = (text) => text.toLowerCase().replace(/[‘’']/g, "'").replace(/\bno\.\s*/g, "no ").replace(/[,.]/g, "").replace(/\s+/g, " ").trim();

function parties(name, issues) {
  let fixed = name;
  if (/\s(vs?\.|vs|V\.?)\s/.test(name)) {
    issues.push(fix("2.1", "Write “v” between the parties, with no full stop."));
    fixed = fixed.replace(/\s(vs?\.|vs|V\.?)\s/g, " v ");
  }
  if (/,$/.test(name)) fixed = fixed.replace(/,$/, "");
  return fixed;
}

function neutral(cite) {
  const issues = [];
  const court = COURTS[cite.court];
  const name = parties(cite.name, issues);
  if (cite.bracket !== "[") issues.push(fix("2.2.1", "Put the year of a neutral citation in square brackets."));
  if (court.from && cite.year < court.from) {
    issues.push(fix("2.3.1", `${cite.court} has allocated its own neutral citations only since ${court.from}. This one was added later by a database, so AGLC4 asks for the reported version instead.`));
  } else {
    issues.push(look("2.2.2", "If the case is in a law report, cite the report instead."));
  }
  let pin = "";
  if (cite.pinRaw) {
    const paragraphs = cite.pinRaw.replace(/^,\s*/, "").replace(/^at\s+/i, "").replace(/^paras?\.?\s*/i, "");
    if (!/^,/.test(cite.pinRaw)) issues.push(fix("1.1.6", "Put a comma before the pinpoint."));
    if (/^,?\s*at\s/i.test(cite.pinRaw)) issues.push(fix("1.1.6", "Leave out “at”."));
    if (/para/i.test(cite.pinRaw)) issues.push(fix("1.1.6", "Give the paragraph number in square brackets, without “para”."));
    if (/^\d/.test(paragraphs)) issues.push(fix("1.1.6", "Put paragraph numbers in square brackets."));
    pin = `, ${/^\d/.test(paragraphs) ? paragraphs.replace(/\d+/g, "[$&]") : paragraphs}`;
    if (/\]\s*-\s*\[/.test(pin) || /\]\s*-\s*\d/.test(pin)) issues.push(fix("1.1.7", "Use an en dash (–) for a span."));
    pin = pin.replace(/\]\s*-\s*\[/g, "]–[");
  }
  return done(caseItalics(cite, name, issues), name, ` [${cite.year}] ${cite.court} ${cite.number}${pin}`);
}

function reported(cite) {
  const issues = [];
  const name = parties(cite.name, issues);
  const series = SERIES[cite.series];
  let open = cite.bracket;
  if (series?.byVolume && cite.bracket === "[") {
    issues.push(fix("2.2.1", `${cite.series} is numbered by volume, so the year goes in round brackets.`));
    open = "(";
  }
  if (series?.byVolume && !cite.volume) issues.push(fix("2.2.1", `Add the ${cite.series} volume number.`));
  if (series && !series.authorised) issues.push(look("2.2.2", `${series.name} is not the authorised report. Use the authorised one if there is one.`));
  if (!series) issues.push(look("2.2.2", `This page does not know the report series “${cite.series}”. Check its abbreviation.`));
  let pin = "";
  if (cite.pinRaw) {
    if (/^,?\s*at\s/i.test(cite.pinRaw)) issues.push(fix("2.2.5", "Leave out “at”."));
    if (!/^,/.test(cite.pinRaw)) issues.push(fix("2.2.5", "Put a comma before the pinpoint."));
    pin = `, ${cite.pinRaw.replace(/^,\s*/, "").replace(/^at\s+/i, "").replace(/(\d)\s*-\s*(\d)/g, "$1–$2")}`;
    if (/\d\s*-\s*\d/.test(cite.pinRaw)) issues.push(fix("1.1.7", "Use an en dash (–) for a span."));
  }
  const close = open === "(" ? ")" : "]";
  return done(caseItalics(cite, name, issues), name, ` ${open}${cite.year}${close} ${cite.volume ? `${cite.volume} ` : ""}${cite.series} ${cite.page}${pin}`);
}

function caseItalics(cite, name, issues) {
  if (!cite.italics.length) issues.push(look("2.1", "In your document, italicise the case name only."));
  else if (!sameName(cite.italics[0], name)) issues.push(look("2.1", "Italicise the case name only."));
  return issues;
}

/**
 * Build a link to look a case up on AustLII. The link is made from the citation alone:
 * this page never opens AustLII, so it does not know whether the page exists.
 */
export function austliiLink(cite) {
  if (cite.type !== "case") return null;
  if (cite.form === "neutral") {
    const court = COURTS[cite.court];
    return `https://www.austlii.edu.au/cgi-bin/viewdoc/au/cases/${court.path}/${cite.court}/${cite.year}/${cite.number}.html`;
  }
  const text = `(${cite.year}) ${cite.volume ? `${cite.volume} ` : ""}${cite.series} ${cite.page}`;
  return `https://www.austlii.edu.au/cgi-bin/LawCite?cit=${encodeURIComponent(text)}`;
}
