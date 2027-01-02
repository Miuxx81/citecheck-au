// Reads a list of footnotes, splits each into its sources, and follows "ibid" and "(n 5)" back to
// the source they stand for. A reference that leads nowhere is reported, never dropped.
import { checkForm, clauseOf, repeatPin, runsOf, shortOf, signalOf } from "./aglc.js";
import { parseCitation, readPinpoint } from "./citation.js";
import { namesNothing, separate, withoutBold } from "./extract.js";
import { sameWords } from "./forms.js";
import { ActNames, nearestName } from "./search.js";

const NUMBERED = /^\s*(?:\[?(\d{1,4})[\].)]?|([\u00b9\u00b2\u00b3\u2070-\u2079]+))\s+(?=\S)/;
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

const MARK = /\[(\d{1,4})\]|([\u00b9\u00b2\u00b3\u2070-\u2079]+)|(?<=[A-Za-z)]{2}[.,;:!?]|(?:18|19|20)\d\d[.,;:!?]|[”’"')])(\d{1,3})(?=\s|$)/g;
const figure = (text) => Number([...text].map((digit) => (SUPERSCRIPT.includes(digit) ? SUPERSCRIPT.indexOf(digit) : digit)).join(""));

/**
 * Footnotes, one a line, or running text, or a whole essay with its footnotes after it.
 * :return: [{number, raw, claim, body}]. body is true for a paragraph of text, which has no
 *   footnote number. "proposition | citation" sets a claim. In an essay, a footnote's claim is
 *   the sentence its number closes.
 */
export function readFootnotes(text) {
  // Markdown, as AI answers use it: bold, headings, bullets and quoted lines.
  // A line that is all in bold is a heading.
  const lines = withoutBold(String(text).replace(/\r/g, "").replace(/^[ \t]*\*\*([^*\n]+)\*\*:?[ \t]*$/gm, "# $1").replace(/\[\^(\d+)\]:?/g, "[$1]")).split("\n").map((line) => line.trim().replace(/^(?:>\s*)+/, ""));
  // Among headings and bullets, "1." opens an item of a list and not a footnote.
  const marked = lines.some((line) => BULLET.test(line)) && !lines.some((line) => /^\[\d+\]\s|[\u00b9\u00b2\u00b3\u2070-\u2079]|\w[.,;]?\[\d+\]/.test(line));
  const marks = [];
  const given = lines.map((line, i) => {
    const mark = line.match(BULLET) || (marked && line.match(/^\d{1,3}[.)]\s+(?=\S)/));
    marks[i] = mark ? (/^#/.test(mark[0]) ? "heading" : "item") : null;
    return mark ? line.slice(mark[0].length).replace(mark[0].startsWith("#") ? /^\d{1,3}[.)]\s+/ : /^$/, "") : line;
  });
  const numberOf = (line) => { const found = line.match(NUMBERED); return found ? figure(found[1] || found[2]) : 0; };
  // The footnotes start where the numbers start. What stands before them is the text.
  // Numbered headings can come earlier, so the last "1" is the one. Word writes "[1]".
  const square = given.some((line) => /^\[\d+\]\s/.test(line));
  const numbers = given.map((line, i) => (marks[i] || square && !/^\[/.test(line) ? 0 : numberOf(line)));
  const ones = numbers.lastIndexOf(1);
  const first = ones >= 0 && !numbers.slice(0, ones).some((number) => number > 1 && square) ? ones : numbers.findIndex(Boolean);
  const counted = numbers.filter(Boolean).length;
  // "s / 8 of the Act": a line that starts with a figure can also be the rest of a broken line.
  const opens = first > 0 && (square || !given[first - 1] || /[.!?:)”’"]$/.test(given[first - 1]) || /^(?:foot|end)?notes$|^(?:references|sources|bibliography|citations|authorities)$/i.test(given[first - 1])) && (numbers[first] === 1 || numbers.slice(first + 1).includes(numbers[first] + 1));
  const numbered = first >= 0 && (opens || first === 0) && (opens || counted * 2 >= given.filter(Boolean).length);
  const notes = [];
  const paragraphs = [];
  let broken = true;
  for (const [i, line] of given.entries()) {
    if (!line) { broken = true; continue; }
    const number = numbered && i >= first && !marks[i] ? numbers[i] : 0;
    const row = ROW.test(line);
    if (number) notes.push({ number, ...rowsOf({ raw: line.replace(NUMBERED, "") })[0], body: false });
    else if (marks[i]) paragraphs.push({ raw: line, mark: marks[i] });
    else if (numbered && i > first) notes.at(-1).raw += ` ${line}`;
    // A line cut short by a PDF goes on in the next one.
    else if (!row && !broken && paragraphs.length && /^[a-z(\d]/.test(line) && (!/[.!?;:|]["”’)]*$/.test(paragraphs.at(-1).raw) || /\b(?:ss?|secs?|cl|regs?|rr?|pt|sch|No)\.$/i.test(paragraphs.at(-1).raw))) paragraphs.at(-1).raw = paragraphs.at(-1).raw.replace(/-$/, "") + (/-$/.test(paragraphs.at(-1).raw) ? "" : " ") + line;
    else paragraphs.push({ raw: line });
    broken = false;
  }
  const claims = new Map();
  if (notes.length) for (const paragraph of paragraphs) {
    paragraph.raw = paragraph.raw.replace(MARK, (all, square, raised, plain, at, whole) => {
      const number = figure(square || raised || plain);
      if (!notes.some((note) => note.number === number)) return all;
      const before = whole.slice(0, at);
      const sentence = before.replace(/["”’)\s]+$/, "").slice(0, -1).split(/(?<=[a-z\d)”’"]{2}[.!?]["”’)]*(?:\[\d+\]|[\u00b9\u00b2\u00b3\u2070-\u2079]+|\d{1,3})?)\s+(?=[A-Z‘“"])/).at(-1);
      const clause = sentence.split(MARK_ANY).at(-1);
      if ((sentence.match(/[A-Za-z]{2,}/g) || []).length > 2) claims.set(number, `${(clause.match(/[A-Za-z]{2,}/g) || []).length > 3 ? clause : sentence.replace(MARK_ALL, "")}`.replace(/^[\s,;:–—-]+|[\s.,;:]+$/g, "").replace(/^(?:and|but|while|whereas) (?=\S)/, ""));
      return "";
    });
  }
  for (const [i, paragraph] of paragraphs.entries()) {
    const other = paragraphs[i + 1];
    const turned = other && SAID.test(paragraph.raw) && CITED.test(other.raw);
    if (!turned && !(other && CITED.test(paragraph.raw) && SAID.test(other.raw))) continue;
    const [cite, said] = turned ? [other.raw, paragraph.raw] : [paragraph.raw, other.raw];
    paragraphs.splice(i, 2, { raw: cite.replace(CITED, ""), claim: said.replace(SAID, "").replace(/[\s.;]+$/, ""), row: true, stated: true });
  }
  const body = paragraphs.flatMap((paragraph) => rowsOf(paragraph)).map((paragraph) => ({ ...paragraph, number: null, body: true }));
  const all = [...body, ...notes];
  for (const note of all) {
    if (note.claim !== undefined) continue;
    const bar = note.raw.search(/(?<!\|)\|(?!\|)[^|]*$/);
    note.stated = bar >= 0;
    note.claim = bar < 0 ? claims.get(note.number) || "" : note.raw.slice(0, bar).trim();
    note.raw = note.raw.slice(bar + 1).trim();
  }
  return all;
}
const BULLET = /^(?:(?:#{1,6}|[-*•·▪◦–])\s+(?=\S)|\((?:[a-z]|[ivx]{1,4})\)\s+(?=[A-Z]))/;
// "Provision: …" on one line and "Summary: …" on the next.
const CITED = /^(?:provision|citation|authority|source|law|reference|引用|法条|依据|条文)s?\s*[:：]\s*(?=\S)/i;
const SAID = /^(?:summary|proposition|claim|statement|explanation|effect|meaning|what it says|relevance|content|description|说法|说明|命题|内容)\s*[:：]\s*(?=\S)/i;
const PIN_ONLY = /^(?:(?:ss?|sections?|regs?|rr?|cls?|arts?|sch|pt)\.?\s*)?\d+[A-Z]*(?:[.-]\d+[A-Z]*)?(?:\([\dA-Za-z]+\))*(?:\s*(?:[,–-]|and)\s*(?:ss?\s*)?[\d(][\w()]*)*$/i;
const ROW = /\|.*\||\|\||\t/;
const CITES = /\b(?:Acts?|Regulations?|Rules|Constitution|Code|Standards?|Determination|Instrument|Ordinance|Principles|Bill)\b|[([](?:18|19|20)\d\d[)\]]/;
const says = (cell) => (cell.match(/[A-Za-z]{2,}|[\u4e00-\u9fff]{2}/g) || []).length;
/** A row of a table, from Markdown, Word or an AI answer: the citation, then the column beside it that says something. */
function rowsOf(paragraph) {
  const cells = paragraph.raw.split(/\s*\|+\s*|\t+/).map((cell) => cell.trim());
  // "proposition | citation" has one bar.
  if (cells.length < 2 || (cells.length < 3 && !/\|\||\t/.test(paragraph.raw))) return [paragraph];
  if (cells.every((cell) => /^[:\s-]*$/.test(cell))) return [];
  const cites = (cell) => CITES.test(cell) && !namesNothing(cell) && !/[.!?]\s+[A-Z]/.test(cell.replace(/\b(?:No|Pty|Ltd|v)\.\s/g, " ")) && says(cell) < 40;
  const exact = cells.findIndex((cell) => cites(cell) && (parseCitation(cell).type === "case" || parseCitation(cell).pins?.length));
  const at = exact < 0 ? cells.findIndex(cites) : exact;
  // A row of headings, or a cell of running text.
  if (at < 0) return [{ raw: cells.filter(Boolean).join(". "), ...(cells.some((cell) => CITES.test(cell)) ? {} : { row: true, empty: true, claim: "" }) }];
  // The Act in one column and its section in the next.
  const pin = parseCitation(cells[at]).type === "legislation" && !parseCitation(cells[at]).pins.length ? cells.findIndex((cell, i) => PIN_ONLY.test(cell) && (i === at + 1 || /^[a-z]/i.test(cell))) : -1;
  if (pin >= 0) { cells[at] += ` ${/^\d/.test(cells[pin]) ? "s " : ""}${cells[pin]}`; cells[pin] = ""; }
  const claim = [...cells.slice(at + 1), ...cells.slice(0, at).reverse()].find((cell) => says(cell) > 2) || "";
  return [{ raw: cells[at], claim: claim.replace(/[\s.;]+$/, ""), row: true, stated: true }];
}
const MARK_ALL = /\[\d{1,4}\]|[\u00b9\u00b2\u00b3\u2070-\u2079]+/g;
const MARK_ANY = /\[\d{1,4}\]|[\u00b9\u00b2\u00b3\u2070-\u2079]+|(?<=[A-Za-z)]{2}[.,;:!?]|(?:18|19|20)\d\d[.,;:!?]|[”’"')])\d{1,3}(?=\s|$)/;

const surname = (name) => name.replace(/\s*\((?:eds?)\)$/, "").split(/\s+/).at(-1);

/** The names a later footnote may use for a source, best first. */
function namesOf(cite, form) {
  const plain = (form.core || cite.text).replace(/\*/g, "");
  const short = cite.short?.title;
  if (cite.type === "legislation") { const title = `${cite.title}${cite.year ? ` ${cite.year}` : ""}`; return { short, full: title, all: [short, title, cite.title] }; }
  if (cite.type === "case") { const name = form.core.match(/^\*([^*]+)\*/)?.[1] || cite.name; return { short, full: name, all: [short, name, cite.name, name.split(" v ")[0]] }; }
  const title = plain.match(/‘(.+)’/)?.[1] || form.core?.match(/\*([^*]+)\*/)?.[1] || plain;
  const who = /^[^‘*]+?,\s(?=[‘*])/.exec(form.core || "")?.[0].replace(/,\s$/, "").replace(/\s\(eds?\)$/, "") || "";
  const people = who && !/\b(?:Commission|Department|Office|Court|Council|Committee|Commonwealth|University|Association|Institute|Bureau|Parliament|Attorney-General)\b/.test(who) ? who.replace(/ et al$/, "").split(/, | and /).map(surname) : [];
  const author = people.length > 1 ? `${people.slice(0, -1).join(", ")} and ${people.at(-1)}` : `${people[0] || ""}${/ et al$/.test(who) ? " et al" : ""}`;
  return { short, author, full: author || short || title, all: [short, author, who, people[0], title, title.split(/[:(]/)[0]] };
}
const matches = (source, name) => source.names.all.some((one) => one && (sameWords(one, name) || (name.length > 4 && one.toLowerCase().startsWith(name.toLowerCase()))));

/**
 * :param given: From readFootnotes().
 * :param names: An ActNames, to recognise Acts in running text.
 * :return: {sources, remarks: [text], text}. Each source is {number, place, raw, claim, cite,
 *   form, match, name, link}. place is its footnote or paragraph. match says how an untidy name
 *   was read, and name is the Act. text is true when the input was running text. link is
 *   null for a full citation, or {to, label, broken, expanded}: the footnote it leads to, or why
 *   it leads nowhere, and the full citation it stands for.
 */
export function resolve(given, names = NO_NAMES) {
  const read = inContext(given.map((note) => ({ ...note, ...separate(note.raw, names) })), names);
  const unread = (note) => note.parts.length === 1 && !note.parts[0].name && namesNothing(note.parts[0].clean);
  // Lines with no numbers are footnotes, unless one of them is running text.
  const loose = read.filter((note) => note.body);
  const isText = read.length > loose.length || loose.some((note) => note.row) || loose.some((note) => note.text || (loose.length > 1 && CHINESE.test(note.raw) && unread(note))) || (loose.length > 0 && loose.every((note) => unread(note) && wordy(note.raw) && !note.claim));
  const footnotes = isText ? read : read.map((note, i) => ({ ...note, number: note.number ?? i + 1, body: false }));
  // Italics in the text around the citations say nothing about the citations.
  const italicsShown = footnotes.some((note) => !unread(note) && note.parts.some(({ raw }) => /\*[^*]+\*|<(?:i|em)>/i.test(raw)));
  const numbered = footnotes.filter((note) => !note.body);
  const stops = numbered.filter(({ raw }) => /[.?!]$/.test(raw)).length * 2 > numbered.length;
  const sources = [];
  const seen = [];
  const remarks = [];
  let paragraph = 0;
  let quiet = 0;
  let row = 0;
  for (const note of footnotes) {
    if (note.row && !note.empty) row += 1; else if (note.body) paragraph += 1;
    if (note.empty) { note.sources = []; continue; }
    if (note.strays.length) remarks.push(`Not checked, no law is named beside it: ${[...new Set(note.strays)].map((one) => `“${one}”`).join(", ")}.`);
    if (note.body && (!note.parts.length || unread(note))) { quiet += 1; note.sources = []; continue; }
    const earlier = numbered.slice(0, numbered.indexOf(note));
    const previous = note.body ? null : earlier.at(-1);
    if (previous && note.number !== previous.number + 1) remarks.push(note.number <= previous.number ? `Footnote ${note.number} comes after footnote ${previous.number}.` : `Footnote ${previous.number + 1}${note.number > previous.number + 2 ? ` to ${note.number - 1} are` : " is"} missing.`);
    note.sources = note.parts.map(({ raw, clean, claim, match, name, known }, index, all) => {
      const cite = parseCitation(clean, { italicsShown, law: known && /\d$/.test(name) ? name : null });
      const source = { number: note.number, place: !note.body ? String(note.number) : note.row ? `Row ${row}` : `¶${paragraph}`, index, raw, claim: (note.stated && note.claim) || claim || (/^(?:but|cf)/i.test(cite.signal) ? "" : note.claim), cite, note, match, name, seen: seen.length };
      if (cite.category === "ibid") Object.assign(source, ibid(source, previous, index));
      else if (cite.category === "again") Object.assign(source, again(source, earlier, seen, previous));
      else if (cite.category === "within") Object.assign(source, { form: within(cite), link: null });
      else {
        source.form = checkForm(cite, name ? { name } : null);
        source.link = null;
        if (READ_AS[match]) source.form.issues.unshift({ level: "fix", rule: "3.1.1", message: READ_AS[match](name), read: true });
        source.names = namesOf(cite, source.form);
        const core = (source.form.core || "").replace(/(?:,? (?:ss?|regs?|rr?|arts?|cls?) .*|, [\d[].*)$/, "");
        const before = core.length > 12 && seen.find((other) => other.identity === core && other.number !== note.number);
        if (before && !note.body) source.form.issues.push({ level: "check", rule: "1.4.1", message: `Already cited in full in footnote ${before.number}. A later reference can be “${before.names.full} (n ${before.number})”.` });
        source.identity = core;
        if (source.form.applies && !note.body) seen.push(source);
      }
      if (/[\uff01-\uff5e《》【】]/.test(note.raw)) source.form?.issues.push({ level: "fix", rule: "1.6", message: "Write brackets and punctuation in half-width characters." });
      if (stops && !note.body && index === all.length - 1 && !/[.?!]$/.test(note.raw)) source.form?.issues.push({ level: "fix", rule: "1.1.4", message: "End the footnote with a full stop." });
      return source;
    });
    sources.push(...note.sources);
  }
  if (quiet) remarks.push(`${quiet} ${quiet === 1 ? "paragraph has" : "paragraphs have"} no citation.`);
  return { sources, remarks, text: isText };
}
/**
 * "s 181" names no law. It is read under the Act in the heading of its list, or under the only
 * law that the whole text names. When neither is certain it is reported as not checked.
 */
function inContext(read, names) {
  const lawOf = ({ name, clean }) => { const cite = parseCitation(clean); return cite.type !== "legislation" || (!name && namesNothing(clean)) ? null : cite.constitution ? "Australian Constitution" : name && /\d$/.test(name) ? name : `? ${cite.title}`; };
  const laws = [...new Set(read.flatMap((note) => note.parts.map(lawOf)).filter(Boolean))];
  const schedules = [...new Set(read.flatMap((note) => note.parts.flatMap(({ clean }) => parseCitation(clean).pins?.map((pin) => pin.within?.sch || "") || [])))];
  const only = laws.length === 1 && !laws[0].startsWith("?") && schedules.length < 2 ? laws[0] : null;
  const inside = schedules[0] ? ` sch ${schedules[0]}` : "";
  let heading = null;
  return read.map((note) => {
    const [part] = note.parts;
    const alone = note.parts.length === 1 && !part.claim && !parseCitation(part.clean).pins?.length && lawOf(part);
    if (alone && note.body && note.raw.length < part.raw.length + 12) { heading = alone.startsWith("?") ? "" : alone; return note; }
    if (note.mark !== "item") heading = null;
    // In an essay with footnotes, the footnotes cite the law for the text.
    const law = heading ?? (note.body && !note.mark && read.some((other) => !other.body) ? null : only);
    if (!law || !/\b[Ss](?:s|ections?)?\s*\d|条/.test(note.raw)) return note;
    const again = separate(note.raw, names, { law, inside: heading ? "" : inside });
    return again.parts.length > note.parts.length || (again.parts.some((one) => one.match === "context") && !note.parts.some((one) => one.match)) || note.strays.length > again.strays.length ? { ...note, ...again } : note;
  });
}

const NO_NAMES = new ActNames([]);
const CHINESE = /(?:[\u4e00-\u9fff][^\u4e00-\u9fff]{0,3}){4}/;
const wordy = (raw) => (raw.match(/\b[a-z]{3,}\b/g) || []).length > 4;
const READ_AS = {
  spelling: (name) => `Read as “${name}”. No other Act of that year has a name this close.`,
  "no year": (name) => `Read as “${name}”, the only Act with this name.`,
  constitution: () => "Cite as “Australian Constitution”.",
  context: (name) => `No law is named beside the pinpoint. Read as “${name}”, the law the text is about. Name it here.`,
  "short name": (name) => `Read as “${name}”. Write the title in full.`,
};

const collect = () => { const issues = []; return { issues, add: (rule, message, level = "fix") => { if (!issues.some((one) => one.message === message)) issues.push({ level, rule, message }); } }; };
const finish = (cite, core, issues, add) => {
  const corrected = `${signalOf(cite, add)}${core}${clauseOf(cite, add)}${shortOf({ ...cite, category: "again" }, add)}`;
  return { applies: true, issues, core, corrected, runs: runsOf(corrected) };
};
/** The full citation at the end of a chain, with the pinpoint in force there. */
const end = (source) => (source.link ? source.link.source && { source: source.link.source, pin: source.link.pin } : { source, pin: pinOf(source) });
const pinOf = ({ cite, form }) => (cite.type === "legislation" ? form.core.replace(/^\*[^*]+\*(?: \([^()]*\))?/, "") : (form.core.match(/(?:, |\) |\d )(\[?\d[\d–, [\]]*)$/)?.[1] ? ` ${form.core.match(/(?:, |\) |\d )(\[?\d[\d–, [\]]*)$/)[1]}` : ""));
const labelOf = ({ number, names, cite }) => `${names?.full || cite.text} (footnote ${number})`;

/** What a repeat reference to a Commonwealth law stands for, so that its content can be checked. */
const expand = (source, pin) => (source.cite.type === "legislation" && !source.cite.isBill ? `${source.form.core.replace(/\*/g, "").match(/^.*?\((?:Cth|[A-Za-z ]+)\)|^(?:Australian |Commonwealth )?Constitution/)?.[0] || source.cite.text}${pin}` : null);

function ibid({ cite, index, number }, previous, place) {
  const { issues, add } = collect();
  const [, word, stop, comma, rest] = cite.text.match(/^(ibid(?:em)?|id)\b(\.?)(,?)\s*(.*)$/i);
  const want = cite.signal || place ? "ibid" : "Ibid";
  if (word !== want) add("1.4.3", /^ibid$/i.test(word) ? `Write “${want}” ${want === "Ibid" ? "at the start of a footnote" : "after a signal"}.` : "Write “Ibid”.");
  if (stop && rest) add("1.6.1", "No full stop after “Ibid”.");
  if (comma) add("1.4.3", "No comma after “Ibid”.");
  if (/^at\s/i.test(rest)) add("1.4.3", "Leave out “at” after “Ibid”.");
  const broken = (why, core) => ({ form: finish(cite, core, issues, add), link: { broken: why } });
  const typedPin = (target) => repeatPin(target?.cite, rest, add, readPinpoint);
  if (index > 0) { add("1.4.6", "“Ibid” refers to the footnote before, not to a source in the same footnote. Use “at” with the pinpoint."); return broken(`Footnote ${number} uses “ibid” after another source in the same footnote.`, `at${typedPin(null) || " {pinpoint}"}`); }
  if (!previous) { add("1.4.3", "There is no footnote before this one for “Ibid” to refer to. Give the full citation."); return broken("No footnote before this one.", `Ibid${typedPin(null)}`); }
  if (previous.sources.length !== 1) {
    add("1.4.3", `Footnote ${previous.number} has ${previous.sources.length} sources, so “Ibid” is unclear. Use the short title and “(n ${previous.number})”.`);
    return broken(`Footnote ${previous.number} has more than one source.`, `{short title} (n ${previous.number})${typedPin(previous.sources.at(-1))}`);
  }
  const found = end(previous.sources[0]);
  if (!found) { add("1.4.3", `“Ibid” refers to footnote ${previous.number}, which itself leads nowhere.`); return broken(`Footnote ${previous.number} does not lead to a source.`, `Ibid${typedPin(null)}`); }
  let pin = typedPin(found.source);
  if (pin && pin.trim() === found.pin.trim()) { add("1.4.3", "Same pinpoint as the footnote before, so leave it out."); pin = ""; }
  const inForce = pin || found.pin;
  return { form: finish(cite, `${want}${pin}`, issues, add), link: { to: found.source.number, label: labelOf(found.source), source: found.source, pin: inForce, expanded: expand(found.source, inForce) } };
}

const AGAIN = /^(.*?),?\s*(?:(\(\s*n\s*)(\d+)\s*\)|\b((?:above|supra)\s+(?:n|note|fn)\.?\s*)(\d+)|\b(n\.?\s+)(\d+)|\b((?:op|loc)\.?\s?cit)\b\.?)\s*(,?)\s*(.*)$/i;

function again({ cite, number }, earlier, seen, previous) {
  const { issues, add } = collect();
  const [, nameRaw, form1, n1, old, n2, loose, n3, latin, comma, rest] = cite.text.match(AGAIN);
  const typed = Number(n1 || n2 || n3) || null;
  let name = nameRaw.replace(/[,\s]+$/, "");
  if (old) add("1.4.1", `“${old.trim()} ${typed}” is the form of an earlier edition. AGLC4 writes “(n ${typed})”.`);
  if (loose) add("1.4.1", `Put the cross-reference in brackets: “(n ${typed})”.`);
  if (latin) add("1.4.1", `AGLC4 does not use “${latin}”. Write “(n 1)” with the number of the first footnote.`);
  if (form1 && !/^\(n $/.test(form1)) add("1.4.1", `Write “(n ${typed})”, with a space after “n”.`);
  if (comma) add("1.4.1", "No comma before the pinpoint.");
  if (/^at\s/i.test(rest)) add("1.4.1", "Leave out “at” before the pinpoint.");
  const before = seen.filter((source) => source.number < number);
  let named = name ? before.filter((source) => matches(source, name)) : [];
  if (name && !named.length) {
    const near = nearestName(name, [...new Set(before.flatMap((source) => source.names.all.filter(Boolean)))]);
    const meant = near && before.filter((source) => source.names.all.includes(near));
    if (meant?.length) { add("1.4.1", `“${name}” is spelt “${near}” in footnote ${meant[0].number}.`); name = near; named = before.filter((source) => matches(source, near)); }
  }
  const note = earlier.find((one) => one.number === typed);
  const inNote = note ? note.sources.map((source) => ({ source, last: end(source)?.source })).filter(({ last }) => last && (!name || matches(last, name))) : [];
  let target = null;
  let why = "";
  if (inNote.length === 1 || (inNote.length > 1 && name)) {
    target = inNote[0].last;
    if (target.number !== typed) add("1.4.1", `Footnote ${typed} is itself a repeat reference. Point to footnote ${target.number}, where the source is cited in full.`);
  } else if (inNote.length > 1) why = `Footnote ${typed} has more than one source. Add a name or short title.`;
  else if (new Set(named.map((source) => source.identity)).size === 1) {
    [target] = named;
    if (typed) add("1.4.1", typed >= number ? `Footnote ${typed} does not come before this one. The source is in footnote ${target.number}.` : note ? `Footnote ${typed} cites something else. The source is in footnote ${target.number}.` : `There is no footnote ${typed}. The source is in footnote ${target.number}.`);
  } else if (named.length) why = `“${name}” matches more than one source. Add a short title.`;
  else if (!typed) why = `No earlier footnote cites “${name}”.`;
  else if (typed >= number) why = `Footnote ${typed} does not come before footnote ${number}.`;
  else if (!note) why = `There is no footnote ${typed}.`;
  else why = `Footnote ${typed} does not cite ${name ? `“${name}”` : "a source that could be read"}.`;
  if (!target) {
    add("1.4.1", why);
    return { form: finish(cite, `${name || "{surname or short title}"} (n ${typed || "{number}"})${repeatPin(null, rest, add, readPinpoint)}`, issues, add), link: { broken: why } };
  }
  const { names } = target;
  const works = new Set(seen.filter((source) => source.number < number && names.author && source.names.author === names.author).map((source) => source.identity));
  const italic = ["case", "legislation"].includes(target.cite.type) || ["book", "treaty", "report", "icj"].includes(target.cite.category);
  const show = (title) => (italic ? `*${title}*` : title);
  let written = name;
  if (!name) { written = names.short ? show(names.short) : names.author || show(names.full); add("1.4.1", "Start with the author's surname or the short title."); } else if (names.author) {
    if (sameWords(name, names.author)) written = names.author;
    else if (names.short && sameWords(name, names.short)) written = show(names.short);
    else if (!name.toLowerCase().startsWith(names.author.toLowerCase())) { written = names.author; add("1.4.1", "Use the author's surname alone."); }
    if (works.size > 1 && sameWords(written, names.author)) add("1.4.1", `More than one work by ${names.author} is cited. Add the short title after the surname.`, "check");
  } else if (names.short) {
    written = show(names.short);
    if (!sameWords(name, names.short)) add("1.4.4", `Use the short title given in footnote ${target.number}: “${names.short}”.`);
  } else {
    written = show(name);
    if (!sameWords(name, names.full)) add("1.4.4", `Give the short title in footnote ${target.number}: (‘${name}’).`, "check");
  }
  const pin = repeatPin(target.cite, rest, add, readPinpoint);
  const last = previous?.sources.length === 1 ? end(previous.sources[0]) : null;
  if (last?.source === target && !(last.pin && !pin)) add("1.4.3", "The footnote before cites the same source, so “Ibid” is enough.", "check");
  return { form: finish(cite, `${written} (n ${target.number})${pin}`, issues, add), link: { to: target.number, label: labelOf(target), source: target, pin, expanded: expand(target, pin) } };
}

/** "See above n 5 and accompanying text" points into the writer's own text (r 1.4.2). */
function within(cite) {
  const { issues, add } = collect();
  if (!cite.signal) add("1.4.2", "Start with “See above” or “See below”.");
  const text = cite.text.replace(/^(above|below)/i, (word) => word.toLowerCase()).replace(/\bnotes?\b\.?\s*(?=\d)/i, (word) => (/s/i.test(word.slice(-3)) ? "nn " : "n "));
  if (text !== cite.text) add("1.4.2", "Write “n” for a footnote and “nn” for several.");
  return finish({ ...cite, signal: cite.signal || "See" }, text, issues, add);
}
