// Reads a list of footnotes, splits each into its sources, and follows "ibid" and "(n 5)" back to
// the source they stand for. A reference that leads nowhere is reported, never dropped.
import { checkForm, clauseOf, repeatPin, runsOf, shortOf, signalOf } from "./aglc.js";
import { parseCitation, readPinpoint, splitCitations } from "./citation.js";
import { sameWords } from "./forms.js";
import { nearestName } from "./search.js";

const NUMBERED = /^\s*(?:\[?(\d{1,4})[\].)]?|([\u00b9\u00b2\u00b3\u2070-\u2079]+))\s+(?=\S)/;
const SUPERSCRIPT = "⁰¹²³⁴⁵⁶⁷⁸⁹";

/** One footnote a line, "proposition | citation" when there is a proposition. Lines may carry their own numbers. */
export function readFootnotes(text) {
  const lines = String(text).split("\n").map((line) => line.trim()).filter(Boolean);
  const numbers = lines.map((line) => { const found = line.match(NUMBERED); return found && Number(found[1] || [...found[2]].map((digit) => SUPERSCRIPT.indexOf(digit)).join("")); });
  const numbered = numbers[0] && numbers.filter(Boolean).length * 2 >= lines.length;
  const notes = [];
  lines.forEach((line, i) => {
    // In a numbered list, a line with no number carries on the footnote above it.
    if (numbered && !numbers[i]) { notes.at(-1).raw += ` ${line}`; return; }
    notes.push({ number: numbered ? numbers[i] : notes.length + 1, raw: numbered ? line.replace(NUMBERED, "") : line });
  });
  for (const note of notes) {
    const bar = note.raw.search(/(?<!\|)\|(?!\|)[^|]*$/);
    note.claim = bar < 0 ? "" : note.raw.slice(0, bar).trim();
    note.raw = note.raw.slice(bar + 1).trim();
  }
  return notes;
}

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
 * :param notes: From readFootnotes().
 * :return: {sources, notes: [text]}. Each source is {number, raw, claim, cite, form, link}. link is
 *   null for a full citation, or {to, label, broken, expanded}: the footnote it leads to, or why
 *   it leads nowhere, and the full citation it stands for.
 */
export function resolve(footnotes) {
  const italicsShown = footnotes.some(({ raw }) => /\*[^*]+\*|<(?:i|em)>/i.test(raw));
  const stops = footnotes.filter(({ raw }) => /[.?!]$/.test(raw)).length * 2 > footnotes.length;
  const sources = [];
  const seen = [];
  const remarks = [];
  footnotes.forEach((note, at) => {
    const previous = footnotes[at - 1];
    if (previous && note.number !== previous.number + 1) remarks.push(note.number <= previous.number ? `Footnote ${note.number} comes after footnote ${previous.number}.` : `Footnote ${previous.number + 1}${note.number > previous.number + 2 ? ` to ${note.number - 1} are` : " is"} missing.`);
    note.sources = splitCitations(note.raw).map((raw, index, all) => {
      const cite = parseCitation(raw, { italicsShown });
      const source = { number: note.number, index, raw, claim: /^(?:but|cf)/i.test(cite.signal) ? "" : note.claim, cite, note, seen: seen.length };
      if (cite.category === "ibid") Object.assign(source, ibid(source, previous, index));
      else if (cite.category === "again") Object.assign(source, again(source, footnotes.slice(0, at), seen, previous));
      else if (cite.category === "within") Object.assign(source, { form: within(cite), link: null });
      else {
        source.form = checkForm(cite);
        source.link = null;
        source.names = namesOf(cite, source.form);
        const core = (source.form.core || "").replace(/(?:,? (?:ss?|regs?|rr?|arts?|cls?) .*|, [\d[].*)$/, "");
        const before = core.length > 12 && seen.find((other) => other.identity === core && other.number !== note.number);
        if (before) source.form.issues.push({ level: "check", rule: "1.4.1", message: `Already cited in full in footnote ${before.number}. A later reference can be “${before.names.full} (n ${before.number})”.` });
        source.identity = core;
        if (source.form.applies) seen.push(source);
      }
      if (stops && index === all.length - 1 && !/[.?!]$/.test(note.raw)) source.form?.issues.push({ level: "fix", rule: "1.1.4", message: "End the footnote with a full stop." });
      return source;
    });
    sources.push(...note.sources);
  });
  return { sources, remarks };
}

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
