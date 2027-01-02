// Writes secondary, international and other sources the AGLC4 way. Each writer reads the citation
// loosely, names every change with its rule, and returns the corrected text with its italics
// between asterisks. What a citation lacks is shown in braces, such as {publisher}: never filled in.
import { JOURNALS, NEWSPAPERS, NEWSPAPER_SHORT, SOCIAL, TREATY_SERIES } from "../data/aglc.js";
import { nearestName } from "./search.js";
import { BARE_PAPER, CATEGORIES, PUBLISHER } from "./classify.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTH = "(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?";
const monthOf = (word) => MONTHS.find((name) => name.slice(0, 3).toLowerCase() === word.slice(0, 3).toLowerCase());
const letters = (text) => text.toLowerCase().replace(/[^a-z&]/g, "");
export const sameWords = (a, b) => a.toLowerCase().replace(/[^a-z0-9]/g, "") === b.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Write every date in the text as "5 March 2024" (r 1.11.1). */
export function dates(text, add) {
  const write = (day, month, year) => `${day ? `${Number(day)} ` : ""}${month} ${year}`;
  const out = text
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (all, year, month, day) => (MONTHS[month - 1] ? write(day, MONTHS[month - 1], year) : all))
    .replace(/\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g, (all, day, month, year) => (MONTHS[month - 1] ? write(day, MONTHS[month - 1], year) : all))
    .replace(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "g"), (_all, month, day, year) => write(day, monthOf(month), year))
    .replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH},?\\s+(\\d{4})\\b`, "g"), (_all, day, month, year) => write(day, monthOf(month), year))
    .replace(new RegExp(`\\b${MONTH},?\\s+(\\d{4})\\b`, "g"), (_all, month, year) => write("", monthOf(month), year));
  if (out !== text) add("1.11.1", "Write a date as day, month in full, year: “5 March 2024”.");
  return out;
}
const DATE = `(?:\\d{1,2} )?(?:${MONTHS.join("|")}) \\d{4}`;

/** "121–127" is "121–7", and "111–114" is "111–14" (r 1.10.1). */
export function shortSpan(from, to) {
  const full = to.length < from.length ? from.slice(0, from.length - to.length) + to : to;
  if (full.length !== from.length || Number(full) <= Number(from)) return to;
  let same = 0;
  while (same < full.length - 1 && full[same] === from[same]) same += 1;
  const teen = full.length > 1 && full.at(-2) === "1";
  return full.slice(teen ? Math.min(same, full.length - 2) : same);
}

/** Tidy a pinpoint to pages and paragraphs (rr 1.1.6–1.1.7). */
export function pages(raw, add) {
  let text = raw.trim();
  const change = (pattern, to, rule, message) => { const next = text.replace(pattern, to); if (next !== text) { text = next; add(rule, message); } };
  change(/^at\s+(?=[\d[p])/i, "", "1.1.6", "Leave out “at” before a pinpoint.");
  change(/\b(?:pp?\.?|pages?)\s*(?=\d)/gi, "", "1.1.6", "Leave out “p” or “pp” before a page number.");
  change(/(?:\b(?:paras?\.?|paragraphs?)|¶)\s*\[?(\d+(?:\.\d+)*)\]?(?:\s*[–-]\s*\[?(\d+(?:\.\d+)*)\]?)?/gi, (_all, from, to) => `[${from}]${to ? `–[${to}]` : ""}`, "1.1.6", "Put paragraph numbers in square brackets, without “para”.");
  change(/\[(\d+)\s*[–-]\s*(\d+)\]/g, (_all, from, to) => `[${from}]–[${to.length < from.length ? from.slice(0, from.length - to.length) + to : to}]`, "1.1.7", "Give each paragraph in a span its own brackets: “[56]–[59]”.");
  change(/(\d\]?)\s*(?:-|\s–|–\s|\bto\b)\s*(\[?\d)/g, "$1–$2", "1.1.7", "Use an en dash (–), with no spaces, for a span.");
  change(/(\d\]?),?\s+(?:and|&)\s+(\[?\d)/g, "$1, $2", "1.1.6", "Separate pinpoints with a comma, not “and”.");
  change(/(?<![[\d.])\b(\d+)–(\d+)\b(?![\].\d])/g, (_all, from, to) => `${from}–${shortSpan(from, to)}`, "1.10.1", "Shorten the second number of a page span: “121–7”.");
  return text;
}

/** The first title in quotation marks, with what stands before and after it. */
export function quoted(text) {
  const open = text.search(/(?<=^|[\s,(])[‘'“"](?=\S)/);
  if (open < 0) return null;
  const double = /[“"]/.test(text[open]);
  const [opening, closing] = double ? [/[“"]/, /[”"]/] : [/[‘']/, /[’']/];
  let end = -1;
  for (let i = open + 1; i < text.length; i += 1) {
    if (closing.test(text[i]) && /\S/.test(text[i - 1]) && (i + 1 === text.length || /[\s,.;:)\]<]/.test(text[i + 1]))) end = i;
    else if (end > 0 && opening.test(text[i]) && /[\s(]/.test(text[i - 1])) break;
  }
  return end < 0 ? null : { lead: text.slice(0, open), before: text.slice(0, open).replace(/[,\s]+$/, ""), title: text.slice(open + 1, end), after: text.slice(end + 1), double };
}

// Articles, conjunctions and prepositions keep their small letter (r 1.7).
const SMALL = new Set("a an the and but or nor for so yet as at by from in into of off on onto over per than that to up upon via with within without about above across after against along amid among around before behind below beneath beside between beyond despite down during except inside like near outside past since through throughout till toward towards under until unless although because if when whether while where who which v de la le les du des der den van von et al el y und da di do e ex pro".split(" "));

export function titleCase(title, add) {
  let first = true;
  const out = title.split(/(\s+)/).map((word) => {
    if (/^\s*$/.test(word)) return word;
    const start = first;
    first = /[:?!—–]$/.test(word) || word === "-";
    return /^[“‘"'(]?[a-z][a-z'’]*(?:-[\w'’]+)*[)”’"',:;.?!]*$/.test(word) && (start || !SMALL.has(word.toLowerCase().replace(/[^a-z'’-]/g, ""))) ? word.replace(/[a-z]/, (letter) => letter.toUpperCase()) : word;
  }).join("");
  if (out !== title) add("1.7", "Capitalise the first word and the main words of a title.");
  return out;
}

/** A title in single quotation marks. */
function inQuotes(found, add, rule) {
  let { title } = found;
  if (found.double) { add(rule, "Use single quotation marks around the title."); title = title.replace(/[‘']([^’']+)[’'](?!\w)/g, "“$1”"); }
  if (/[,.]$/.test(title)) { add(rule, "Put the comma after the closing quotation mark."); title = title.replace(/[,.]$/, ""); }
  return `‘${titleCase(title.replace(/(\w)'/g, "$1’"), add)}’`;
}

const TITLES = /\b(?:Dr|Prof(?:essor)?|(?:Associate|Assistant|Emeritus|Adjunct) Prof(?:essor)?|Mr|Mrs|Ms|Miss|Mx|(?:The )?(?:Right )?Hon(?:ourable)?)\.?\s+(?=[A-Z])/g;
const AFTER_NAME = /,?\s+(?:AO|AC|AM|OAM|QC|KC|SC|PhD|LLB|LLM|MP|MLC|MLA|Esq)\b(?=,|\s+and\b|\s*$)/g;
const PERSON = /^(?:(?:Chief Justice|Justice|Sir|Dame|Lord|Lady|Baroness|Judge|President)\s)?(?:[A-Z][\w’'-]*\.?|[A-Z]\.(?:[A-Z]\.)*)(?:\s(?:[A-Z][\w’'-]*\.?|[A-Z]\.(?:[A-Z]\.)*|de|van|von|der|den|da|di|del|al|el|bin|ten|la|le)){1,4}$/;

/** Authors' names as they stand in a footnote (r 4.1). */
export function authors(raw, add) {
  let text = raw.replace(/[,\s]+$/, "").trim();
  if (!text) return "";
  const change = (pattern, to, rule, message) => { const next = text.replace(pattern, to); if (next !== text) { text = next; add(rule, message); } };
  let editors = "";
  const marked = text.match(/\s*\(\s*(eds?|editors?)\.?\s*\)$/i);
  if (marked) text = text.slice(0, marked.index);
  change(TITLES, "", "4.1.1", "Leave out titles such as “Dr” and “Professor”.");
  change(AFTER_NAME, "", "4.1.1", "Leave out letters after a name.");
  // "Smith, Jane and Brown, Amy" and "Smith J".
  const pair = text.match(TURNED_PAIR);
  if (pair) { text = `${pair[2]} ${pair[1]} and ${pair[4]} ${pair[3]}`; add("4.1.1", "In a footnote, put the given name before the surname."); }
  change(/^([A-Z][a-z’'-]*[a-z][\w’'-]*) ((?:[A-Z]\.?){1,3})$/, "$2 $1", "4.1.1", "Put the initials before the surname. For a judge, write “Justice” and the full name.");
  // "Smith, J., & Jones, K." and "Smith, Jane": a footnote puts the given name first.
  const turned = text.match(/^(?:[A-Z][\w’'-]+,\s*(?:[A-Z]\.?\s?-?){1,4}(?:,\s*|\s*(?:&|and)\s*|,\s*(?:&|and)\s*|$))+$/) || /^[A-Z][\w’'-]+,\s[A-Z][\w’'.-]*(?:\s[A-Z][\w’'.-]*)?$/.test(text);
  if (turned) {
    text = Array.isArray(turned) ? [...text.matchAll(/([A-Z][\w’'-]+),\s*((?:[A-Z]\.?\s?-?){1,4})(?=,|\s*&|\s*and\b|\s*$)/g)].map(([, last, given]) => `${given.trim()} ${last}`).join(", ").replace(/, ([^,]+)$/, " and $1") : text.replace(/^([^,]+),\s*(.+)$/, "$2 $1");
    add("4.1.1", "In a footnote, put the given name before the surname.");
  }
  change(/\s+&\s+/g, " and ", "4.1.2", "Write “and”, not “&”.");
  change(/,\s+and\s+/g, " and ", "4.1.2", "No comma before “and”.");
  change(/\bet\.?\s+al\.?/g, "et al", "1.6.1", "No full stops in “et al”.");
  change(/,\s+et al\b/g, " et al", "4.1.2", "No comma before “et al”.");
  change(/\b([A-Z])\.\s?(?=[A-Z]\b\.?)/g, "$1", "4.1.1", "Write initials without full stops or spaces: “JA Smith”.");
  change(/\b([A-Z]{1,4})\.(?=\s[A-Z])/g, "$1", "4.1.1", "Write initials without full stops or spaces: “JA Smith”.");
  change(/(?<=^|,\s|\band\s)((?:[A-Z] )+[A-Z])(?=\s[A-Z][a-z])/g, (all) => all.replace(/ /g, ""), "4.1.1", "Write initials without full stops or spaces: “JA Smith”.");
  const people = text.split(/,\s+|\s+and\s+/);
  if (people.length > 1 && people.length < 4 && !/ and /.test(text) && people.every((name) => PERSON.test(name))) { text = `${people.slice(0, -1).join(", ")} and ${people.at(-1)}`; add("4.1.2", "Write “and” before the last author."); }
  if (people.length > 3 && people.every((name) => PERSON.test(name))) { text = `${people[0]} et al`; add("4.1.2", "For more than three authors, name the first and add “et al”."); }
  if (marked) {
    const many = people.length > 1 || / et al$/.test(text);
    editors = many ? " (eds)" : " (ed)";
    if (marked[0].trim() !== editors.trim()) add("4.1.3", `Write “${editors.trim()}”.`);
  }
  return text + editors;
}

const TURNED_PAIR = /^([A-Z][\w’'-]+), ([A-Z][\w’'-]*\.?(?: [A-Z]\w*\.?)?),? (?:and|&) ([A-Z][\w’'-]+), ([A-Z][\w’'-]*\.?(?: [A-Z]\w*\.?)?)$/;

/** Split "Author, Title" where nothing marks the title. Two or more authors end with "and". */
export function splitAuthor(lead) {
  const parts = lead.split(/,\s+/);
  if (parts.length === 1) return ["", lead];
  const editors = lead.match(/^(.+?\((?:eds?|editors?)\.?\)),?\s+(.+)$/i);
  if (editors) return [editors[1], editors[2]];
  const names = (part) => part.replace(TITLES, "").replace(/,?\s+et\.? al\.?$/, "").split(/\s+(?:and|&)\s+/).every((name) => PERSON.test(name));
  if (parts.length > 3 && TURNED_PAIR.test(parts.slice(0, 3).join(", "))) return [parts.slice(0, 3).join(", "), parts.slice(3).join(", ")];
  // "Smith, Jane, Title".
  if (parts.length > 2 && /^[A-Z][\w’'-]+$/.test(parts[0]) && /^(?:[A-Z][\w’'-]*\.?|(?:[A-Z]\.\s?)+)(?:\s[A-Z][\w’'-]*\.?)?$/.test(parts[1])) return [`${parts[0]}, ${parts[1]}`, parts.slice(2).join(", ")];
  if (/\bet\.? al\b/.test(parts[0])) return [parts[0], parts.slice(1).join(", ")];
  // "G Williams, D Hume, Title": initials show that the second part is a person too.
  const initialled = (part) => /^(?:[A-Z]\.?[\s-]?){1,3}\s?[A-Z][\w’'-]+$/.test(part);
  const run = initialled(parts[0]) ? parts.findIndex((part) => !initialled(part)) : 0;
  if (run > 1) return [parts.slice(0, run).join(", "), parts.slice(run).join(", ")];
  if (names(parts[0])) for (let i = 1; i < parts.length - 1 && i < 8; i += 1) {
    if (!names(parts[i].replace(/^and\s/, ""))) break;
    if (/\s(?:and|&)\s|^and\s/.test(parts[i])) return [parts.slice(0, i + 1).join(", "), parts.slice(i + 1).join(", ")];
  }
  // "Standing Committee on Law, Parliament of Australia, Title".
  if (parts.length > 2 && /^(?:Parliament|Legislative|Senate|House of|Department|Government|University|Legislative)\b/.test(parts[1])) return [parts.slice(0, 2).join(", "), parts.slice(2).join(", ")];
  return [parts[0], parts.slice(1).join(", ")];
}

/** Take the web address out, and put it in angle brackets with no date of access (r 4.4). */
export function takeUrl(text, add) {
  const found = text.match(/<?\b((?:https?:\/\/|www\.)[^\s<>]+?)>?(?=[.,;)]*(?:\s|$))/i);
  let rest = found ? `${text.slice(0, found.index)} ${text.slice(found.index + found[0].length)}` : text;
  const opened = rest.replace(new RegExp(`[,;.]?\\s*[([]?\\b(?:last |date )?(?:accessed|viewed|retrieved|visited|cited)\\b(?:\\s*(?:on|at|from|:))*\\s*(?:\\d{1,2}[/.]\\d{1,2}[/.]\\d{4}|\\d{4}-\\d\\d-\\d\\d|\\d{1,2}(?:st|nd|rd|th)?\\s+\\w+,?\\s+\\d{4}|\\w+\\s+\\d{1,2},?\\s+\\d{4})?[)\\]]?`, "gi"), " ");
  if (opened !== rest) { add("4.4", "Leave out the date you opened the page."); rest = opened; }
  const bare = rest.replace(/[,.]?\s*\b(?:available (?:at|from)|url|at|from)\s*:?\s*[.,]*\s*$/i, "");
  if (found && bare !== rest) { add("4.4", "Leave out words such as “available at” before the URL."); rest = bare; }
  if (!found) return { rest: rest.trim(), url: "" };
  if (!found[0].startsWith("<")) add("4.4", "Put the URL in angle brackets.");
  const moved = rest.slice(found.index).replace(/[\s.,;)]/g, "");
  if (moved) add("4.4", "Put the URL last.");
  return { rest: rest.replace(/\s+/g, " ").replace(/[\s,.;]+$/, "").trim(), url: ` <${found[1]}>` };
}

/** Italics count only where the pasted text shows some. */
const italicCheck = (c, title, add, rule, what) => {
  if (!c.italicsShown) return;
  if (!c.italics.some((words) => sameWords(words, title))) add(rule, `Italicise ${what}, and nothing else.`);
};
const notItalic = (c, title, add, rule, what) => { if (c.italics.some((words) => sameWords(words, title.replace(/[‘’]/g, "")))) add(rule, `Do not italicise ${what}.`); };

const after = (text, add, rule) => {
  const pin = text.trim();
  if (!pin) return "";
  if (/^,/.test(pin)) add(rule, "No comma before the pinpoint.");
  const tidy = pages(pin.replace(/^[,\s]+/, ""), add);
  return tidy ? ` ${tidy}` : "";
};

const NO = (text, add) => {
  const out = text.replace(/\bNo\.\s*(?=\w)/gi, "No ").replace(/\bno\s(?=\d)/g, "No ");
  if (out !== text) add("1.6.1", "Write “No”, with no full stop.");
  return out;
};
const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
const WORDS = ["", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth"];
const EDITION = /\b(?:(\d+)(?:st|nd|rd|th)?|(First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth|Ninth|Tenth))\s+(rev(?:ised)?\.?\s+)?((?:Australian|International|New Zealand|student)\s+)?ed(?:ition|n|\.)?(?![a-z])\.?/i;
const CITIES = "Sydney|Melbourne|Brisbane|Canberra|Perth|Adelaide|Hobart|Darwin|London|Oxford|Cambridge|New York|Cheltenham|Abingdon|Leichhardt|Annandale|Chatswood|Pyrmont|Boston|Chicago|The Hague|Leiden|Berlin|Amsterdam|Toronto|Wellington|Auckland|Singapore|Hong Kong";

/** "Publisher, 2nd ed, 2014" (r 6.3). */
function imprint(raw, add, outside = null) {
  let text = raw;
  const edition = text.match(EDITION) || outside?.match(EDITION);
  const year = text.match(/\b((?:18|19|20)\d\d(?:[–-](?:\d{2,4})?)?)\s*$|\bforthcoming\b/i);
  if (edition && text.includes(edition[0])) {
    const before = text.slice(0, text.indexOf(edition[0])).replace(/[,\s]/g, "");
    if (!before && text.replace(edition[0], "").replace(year?.[0] || "", "").replace(/[,\s]/g, "")) add("6.3.2", "Put the publisher first, then the edition.");
    text = text.replace(edition[0], "");
  } else if (edition) add("6.3.2", "Put the edition in the brackets, after the publisher.");
  if (year) text = text.slice(0, text.lastIndexOf(year[0]));
  let publisher = text.split(/,\s*/).map((part) => part.trim()).filter(Boolean).join(", ").replace(/[,\s]+$/, "");
  const change = (pattern, to, message) => { const next = publisher.replace(pattern, to).trim(); if (next !== publisher) { publisher = next; add("6.3.1", message); } };
  change(new RegExp(`^(?:${CITIES}|[A-Z][\\w ]{2,18})\\s*:\\s*`), "", "Leave out the place of publication.");
  change(new RegExp(`,\\s*(?:${CITIES})$`), "", "Leave out the place of publication.");
  change(/^The\s+/, "", "Leave out “The” before the publisher.");
  change(/,?\s*\b(?:Pty\.?(?:\s+Ltd\.?)?|Ltd\.?|Limited|Inc\.?|& Co\.?|Co\.?)(?=$|[,\s])/g, "", "Leave out “Pty”, “Ltd”, “Co” and “Inc”.");
  let ed = "";
  if (edition) {
    ed = `${ordinal(Number(edition[1]) || WORDS.indexOf(edition[2].toLowerCase()))} ${edition[3] ? "rev " : ""}${edition[4] || ""}ed`;
    if (edition[0].trim() !== ed) add("6.3.2", `Write “${ed}”.`);
  }
  if (!publisher) { publisher = "{publisher}"; add("6.3.1", "Add the publisher."); }
  if (!year) add("6.3.4", "Add the year of publication.");
  return `(${[publisher, ed, year ? year[0].toLowerCase().replace("-", "–") : "{year}"].filter(Boolean).join(", ")})`;
}

// "London: Sweet & Maxwell", "Federation Press", "2nd edn, Routledge".
const PUBLISHER_LIKE = new RegExp(`${PUBLISHER.source}|^(?:${CITIES})\\b|:\\s*[A-Z]|${EDITION.source}`, "i");
const DETAILS = /^(.*?)\s*\(([^()]*(?:\b(?:18|19|20)\d\d|forthcoming)[^()]*)\)\s*(.*)$/i;
/** Split "Title (Publisher, Year) pinpoint", or the same parts set out with commas. */
function bookParts(text, add) {
  const found = text.match(DETAILS);
  if (found) return { lead: found[1].replace(/,$/, ""), details: found[2], rest: found[3], comma: /,$/.test(found[1]) };
  // "Title, 4th ed, Federation Press, 2012, p 33": the details start at the edition or publisher.
  const pieces = text.split(/,\s*/);
  const year = pieces.findIndex((piece, i) => i > 0 && /^(?:[\w ]+ )?(?:18|19|20)\d\d\b/.test(piece));
  const marked = pieces.findIndex((piece, i) => i > 0 && (EDITION.test(piece) || PUBLISHER.test(piece)));
  if (year < 1) return null;
  const start = marked > 0 && marked <= year ? marked : Math.max(year - 1, 1);
  add("6.3", "Put the publisher, edition and year in brackets.");
  const [, last, rest] = pieces[year].match(/^(.*?(?:18|19|20)\d\d)\b\s*(.*)$/);
  return { lead: pieces.slice(0, start).join(", "), details: [...pieces.slice(start, year), last].join(", "), rest: [rest, ...pieces.slice(year + 1)].filter(Boolean).join(", "), loose: true };
}

function bookTitle(c, raw, add, rule = "6.2") {
  let title = raw.trim();
  const edition = title.match(new RegExp(`,?\\s*\\(?${EDITION.source}\\)?$`, "i"));
  if (edition) title = title.slice(0, edition.index);
  const marks = title.match(/^[‘'“"](.*)[’'”"]$/);
  if (marks) { add(rule, "Italicise the title. Do not put it in quotation marks."); [, title] = marks; } else italicCheck(c, title, add, rule, "the title");
  return { title: `*${titleCase(title, add)}*`, edition: edition?.[0] || null };
}

/** The journal's full name (r 5.5). */
function journalName(raw, add) {
  let typed = raw.trim().replace(/,$/, "");
  const dropped = typed.replace(/^The\s+/, "");
  if (dropped !== typed) { add("5.5", "Leave out “The” at the start of a journal's title."); typed = dropped; }
  const full = JOURNALS.find(({ name }) => letters(name) === letters(typed));
  if (full) return full.name;
  // "Modern L Rev", "Sydney LJ".
  const spelt = letters(typed.replace(/\./g, "").replace(/\bL ?Rev\b/, "Law Review").replace(/\bL ?J\b/, "Law Journal").replace(/\bL ?Q\b/, "Law Quarterly").replace(/\bJ\b/, "Journal").replace(/\bRev\b/, "Review").replace(/\bUni?v?\b/, "University"));
  const long = JOURNALS.find(({ name }) => letters(name) === spelt);
  if (long) { add("5.5", "Write the journal's title in full."); return long.name; }
  const matches = JOURNALS.filter(({ short }) => short.some((one) => letters(one) === letters(typed)));
  if (matches.length) {
    add("5.5", matches.length > 1 ? `Write the journal's title in full. “${typed}” can be ${matches.map(({ name }) => `*${name}*`).join(" or ")}.`.replace(/\*/g, "") : "Write the journal's title in full.");
    return matches.length > 1 ? `{${matches.map(({ name }) => name).join(" or ")}}` : matches[0].name;
  }
  if (/\b(?:L\.? ?Rev|LJ|LR|LQ|J|Rev|Univ|Int['’]?l|Aust)\b\.?|^[A-Z&]{2,7}$/.test(typed)) { add("5.5", "Write the journal's title in full."); return `{full title of ${typed}}`; }
  const near = nearestName(typed, JOURNALS.map(({ name }) => name));
  if (near) add("5.5", `Check the journal's title. Did you mean “${near}”?`, "check");
  return typed;
}

const pattern = (category) => CATEGORIES[category][2].replace(/\*/g, "");
const partly = (c, add) => { add(CATEGORIES[c.category][1], `Not fully read. Compare with: ${pattern(c.category)}.`, "check"); return tidy(c, c.text, add); };
const otherStyle = (c, add) => add(CATEGORIES[c.category][1], "This is another citation style. The order of the parts has been changed to AGLC4.");

/** What any source gets: dates, "No", single quotation marks, known titles in italics. */
function tidy(c, text, add) {
  let out = NO(dates(text, add), add);
  const found = quoted(out);
  if (found) out = `${found.lead}${found.double ? inQuotes(found, add, "4.2") : `‘${found.title}’`}${found.after}`;
  for (const words of c.italics) if (words.length > 2 && out.includes(words)) out = out.replace(words, `*${words}*`);
  return out.replace(/\s+/g, " ").trim();
}

/** Author, ‘Title’ (Type, Body, Date) Pinpoint. */
function typed(rule, fixDetails = (text) => text) {
  return (c, add) => {
    const { rest, url } = takeUrl(c.text, add);
    let found = quoted(rest);
    if (!found) {
      let open = rest.match(/^(.*?)\s*(\([^()]*\).*)$/);
      // "Title, PhD thesis, University of Sydney, 2019".
      const plain = open ? null : rest.match(/^(.+),\s+((?:unpublished\s+)?[\w. ]{0,24}\b(?:thesis|dissertation|working paper|conference paper|research paper|speech|media release|press release)\b.*?\b(?:18|19|20)\d\d)\b\s*(.*)$/i);
      if (plain) { add(rule, "Put the type, body and date in brackets."); open = [plain[0], plain[1], `(${plain[2]})${plain[3] ? ` ${plain[3]}` : ""}`]; }
      if (!open) return partly(c, add) + url;
      const [before, title] = splitAuthor(open[1].replace(/,$/, ""));
      found = { before, title, after: ` ${open[2]}` };
      add(rule, "Put the title in single quotation marks.");
    }
    notItalic(c, found.title, add, rule, "this title");
    const parts = found.after.match(/^(,?)\s*\(([^()]*)\)\s*(.*)$/) || (() => {
      const loose = found.after.match(/^(,)\s*(.+?\b(?:18|19|20)\d\d)\s*(.*)$/);
      if (loose) add(rule, "Put the type, body and date in brackets.");
      return loose && [loose[0], "", loose[2], loose[3]];
    })();
    if (!parts) return partly(c, add) + url;
    if (parts[1]) add(rule, "No comma between the title and the bracket.");
    return `${[authors(found.before, add), inQuotes(found, add, rule)].filter(Boolean).join(", ")} (${fixDetails(NO(dates(parts[2], add), add), add)})${after(parts[3], add, rule)}${url}`;
  };
}

const TREATY = TREATY_SERIES.map((name) => name.split("").join("\\.?")).join("|");

export const WRITERS = {
  journal(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    // Smith, J. (2015). Title. Journal, 38(2), 467–490.
    const apa = rest.match(/^(.+?)\s*\((\d{4})[a-z]?\)\.?,?\s*[‘'“"]?(.+?)[’'”"]?[.,]\s+([A-Z][^.,]+),\s*(?:vol\.?\s*)?(\d+)\s*(?:\((\d+)\))?,?\s*(?:pp?\.?\s*)?(\d+)(?:\s*[–-]\s*\d+)?\.?$/i);
    // Smith, Jane. 2015. "Title." Journal 38 (2): 467–490.
    const dated = apa ? null : rest.match(/^(.+?)\.?\s+\(?(\d{4})\)?[.,]\s*[‘'“"](.+?)[.,]?[’'”"][.,]?\s+([A-Z][^\d]+?),?\s+(\d+)\s*(?:\((\d+)\)|,\s*no\.?\s*(\d+))?\s*:\s*(\d+)(?:\s*[–-]\s*\d+)?\.?$/i);
    let found = apa || dated ? null : quoted(rest);
    let parts;
    if (apa) {
      otherStyle(c, add);
      found = { before: apa[1], title: apa[3] };
      parts = { year: apa[2], volume: apa[5], issue: apa[6], journal: apa[4], page: apa[7], pin: "" };
    } else if (dated) {
      otherStyle(c, add);
      found = { before: dated[1], title: dated[3] };
      parts = { year: dated[2], volume: dated[5], issue: dated[6] || dated[7], journal: dated[4], page: dated[8], pin: "" };
    } else {
      if (!found) {
        const bare = rest.match(/^(?:(.+?),\s+)?(.+?),?\s*([([](?:18|19|20)\d\d[)\]].*)$/);
        if (!bare) return partly(c, add) + url;
        const [before, title] = splitAuthor(bare[1] ? `${bare[1]}, ${bare[2]}` : bare[2]);
        found = { before, title, after: ` ${bare[3]}` };
        add("5.2", "Put the article's title in single quotation marks.");
      }
      const main = found.after.match(/^(,?)\s*((?:\([Pp](?:ar)?t \d+\))?)\s*([([])((?:18|19|20)\d\d)[)\]](,?)\s*(vol(?:ume)?\.?\s*)?(\d+)?(\s*)(?:\(([^()]{1,14})\)|(,?\s*(?:no|issue|iss)\.?\s*)(\d+))?(,?)\s*([^\d]+?)(,?)\s+((?:at\s+|pp?\.?\s*)?)(\d+|\((?:forthcoming|advance)\))(\s*[–-]\s*\d+)?(.*)$/i);
      const loose = main ? null : found.after.match(/^,?\s*([^\d]+?),?\s*(?:vol(?:ume)?\.?\s*)?(\d+)\s*,?\s*(?:\((\d+)\)|(?:no|iss(?:ue)?)\.?\s*(\d+))?,?\s*\(?(?:[A-Z][a-z]+\s)?((?:18|19|20)\d\d)\)?[,:]?\s*(?:pp?\.?\s*)?(\d+)(?:\s*[–-]\s*\d+)?(.*)$/i);
      if (!main && !loose) return partly(c, add) + url;
      if (loose) {
        add("5.3", "Put the year straight after the title, before the volume.");
        parts = { journal: loose[1], volume: loose[2], issue: loose[3] || loose[4], year: loose[5], page: loose[6], pin: loose[7] };
      } else {
        const [, comma, part, bracket, year, comma2, vol, volume, gap, issue, noWord, no, comma3, journal, comma4, pageWord, page, range, pin] = main;
        if (comma) add("5.3", "No comma between the title and the year.");
        if (comma2 || comma3) add("5.4", "No commas between the year, volume and journal.");
        if (vol || noWord) add("5.4", "Write the volume and issue as “38(2)”, without “vol” or “no”.");
        else if (volume && issue && gap) add("5.4", "No space between the volume and the issue: “38(2)”.");
        if (comma4) add("5.6", "No comma between the journal and the starting page.");
        if (pageWord) add("1.1.6", "Leave out “p”, “pp” or “at” before the page.");
        if (range) add("5.6", "Give only the page the article starts on. Any pinpoint follows it.");
        if (volume && bracket === "[") add("5.3", "The journal has a volume number, so put the year in round brackets.");
        if (!volume && bracket === "(") add("5.3", "Add the volume. If the journal is organised by year, put the year in square brackets.", "check");
        parts = { part, year, square: !volume && bracket === "[", volume, issue: issue || no, journal, page, pin };
      }
    }
    if (!found.before) add("5.1", "Add the author.", "check");
    notItalic(c, found.title, add, "5.2", "the article's title");
    const journal = journalName(parts.journal, add);
    italicCheck(c, parts.journal.replace(/^The\s+/, ""), add, "5.5", "the journal's title");
    if (parts.volume && !parts.issue) add("5.4", "Add the issue number, if there is one: “38(2)”.", "check");
    let pin = (parts.pin || "").trim();
    if (pin && !/^,/.test(pin)) add("5.7", "Put a comma before the pinpoint.");
    pin = pages(pin.replace(/^[,\s]+/, ""), add);
    const volume = `${parts.volume || ""}${parts.issue ? `${parts.volume ? "" : ""}(${parts.issue.replace("-", "–")})` : ""}`;
    return `${[authors(found.before, add), inQuotes(found, add, "5.2")].filter(Boolean).join(", ")}${parts.part ? ` ${parts.part}` : ""} ${parts.square ? `[${parts.year}]` : `(${parts.year})`} ${volume ? `${volume} ` : ""}*${journal}* ${parts.page}${pin ? `, ${pin}` : ""}${url}`;
  },

  book(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    // Smith, J. (2014). Title (2nd ed.). Publisher.
    const apa = rest.match(/^(.+?)\s*\((\d{4})\)\.\s*(.+?)(?:\s*\(([^()]*ed\.?)\))?\.\s+([^.]+?)\.?$/);
    if (apa) {
      otherStyle(c, add);
      return `${authors(apa[1], add)}, ${bookTitle({ ...c, italicsShown: false }, apa[3], add).title} ${imprint(`${apa[5]}, ${apa[4] ? `${apa[4]}, ` : ""}${apa[2]}`, add)}${url}`;
    }
    // Smith, J (2014) Title, 2nd edn, Sydney: Publisher.
    const harvard = rest.match(/^([A-Z][\w’'-]+,\s*(?:[A-Z]\.?\s?){1,3}(?:(?:,|and|&|\s)+[A-Z][\w’'-]+,\s*(?:[A-Z]\.?\s?){1,3})*)\s*\(?(\d{4})\)?[.,]?\s+(.+?),\s+(.+)$/);
    const end = harvard?.[4].match(/^(.*?)(?:,\s*((?:pp?\.?\s*)?\d[\d\s–-]*))?\.?$/);
    if (harvard && PUBLISHER_LIKE.test(end[1])) {
      otherStyle(c, add);
      return `${authors(harvard[1].trim(), add)}, ${bookTitle({ ...c, italicsShown: false }, harvard[3], add).title} ${imprint(`${end[1]}, ${harvard[2]}`, add)}${after(end[2] || "", add, "6.4")}${url}`;
    }
    const parts = bookParts(rest, add);
    if (!parts) return partly(c, add) + url;
    if (parts.comma) add("6.3", "No comma before the bracket.");
    const [who, what] = splitAuthor(parts.lead);
    if (!who) add("6.1", "Add the author or editor.", "check");
    else if (/^[A-Z][\w’'-]+$/.test(who)) add("4.1.1", "Give the author's name as it stands on the title page, not the surname alone.", "check");
    const { title, edition } = bookTitle(c, what, add);
    return `${who ? `${authors(who, add)}, ` : ""}${title} ${imprint(parts.details, add, edition)}${after(parts.rest, add, "6.4")}${url}`;
  },

  chapter(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    const found = quoted(rest);
    const inside = found?.after.match(/^(,?)\s*in(:?)\s+(.+)$/i);
    if (!inside) return partly(c, add) + url;
    if (inside[1]) add("6.6.1", "No comma between the chapter's title and “in”.");
    if (inside[2]) add("6.6.1", "No colon after “in”.");
    const parts = bookParts(inside[3], add);
    if (!parts) return partly(c, add) + url;
    let [who, what] = splitAuthor(parts.lead);
    if (!who) { who = "{editor} (ed)"; add("6.6.1", "Name the book's editor."); } else if (!/\(\s*(?:eds?|editors?)\.?\s*\)$/i.test(who)) {
      who += / and | & |,|et al/.test(who) ? " (eds)" : " (ed)";
      add("4.1.3", "Put “(ed)” or “(eds)” after the editors' names.");
    }
    notItalic(c, found.title, add, "6.6.1", "the chapter's title");
    const { title, edition } = bookTitle(c, what, add, "6.6.1");
    const [, comma, word, start, range, pin] = parts.rest.match(/^(,?)\s*((?:at\s+|pp?\.?\s*|pages?\s*)?)(\d+)?(\s*[–-]\s*\d+)?\s*(.*)$/i);
    if (comma && start) add("6.6.1", "No comma before the starting page.");
    if (word) add("1.1.6", "Leave out “p”, “pp” or “at” before the page.");
    if (range) add("6.6.1", "Give only the page the chapter starts on. Any pinpoint follows it.");
    if (!start) add("6.6.1", "Add the page the chapter starts on.");
    const tail = pages(pin.replace(/^[,\s]+/, ""), add);
    return `${[authors(found.before, add), inQuotes(found, add, "6.6.1")].filter(Boolean).join(", ")} in ${authors(who, add)}, ${title} ${imprint(parts.details, add, edition)} ${start || "{starting page}"}${tail ? `, ${tail}` : ""}${url}`;
  },

  report(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    const found = quoted(rest);
    const parts = found ? (() => { const open = found.after.match(/^(,?)\s*\(([^()]*)\)\s*(.*)$/); return open && { who: found.before, what: `‘${found.title}’`, details: open[2], rest: open[3], comma: open[1] }; })()
      : (() => { const open = rest.match(DETAILS); if (!open) return null; const lead = open[1].replace(/,$/, ""); const [who, what] = /^Royal Commission (?:into|on|of)\b/.test(lead) && !/,\s[^,]*\b(?:Report|Findings|Volume)\b[^,]*$/.test(lead) ? ["", lead] : splitAuthor(lead); return { who, what, details: open[2], rest: open[3], comma: /,$/.test(open[1]) }; })();
    if (!parts) return partly(c, add) + url;
    if (parts.comma) add("7.1.1", "No comma before the bracket.");
    let details = NO(dates(parts.details, add), add);
    const numbered = details.replace(/\b(Report|Discussion Paper|Issues Paper|Consultation Paper|Parliamentary Paper|Research Report|Background Paper) (?=\d+\b(?! [A-Z]))/g, "$1 No ");
    if (numbered !== details) { add("7.1.1", "Write “No” before the document's number."); details = numbered; }
    return `${parts.who ? `${authors(parts.who, add)}, ` : ""}${bookTitle(c, parts.what, add, "7.1.1").title} (${details})${after(parts.rest, add, "7.1.1")}${url}`;
  },

  paper: typed("7.2.1"),
  speech: typed("7.3"),
  release: typed("7.4"),
  thesis: typed("7.2.5", (text, add) => {
    let out = text.replace(/\b(?:unpublished\s+)?(?:ph\.?\s?d\.?|d\.?phil\.?|doctoral|doctor of philosophy)\s*(?:thesis|dissertation)?/i, "PhD Thesis").replace(/\b(?:unpublished\s+)?(?:ll\.?m\.?|master of laws)\s*(?:thesis|dissertation)?/i, "LLM Thesis").replace(/\b(Honours|Masters?|SJD|LLB|MPhil)\s+(?:thesis|dissertation)/i, "$1 Thesis");
    if (out !== text) add("7.2.5", "Name the degree, then “Thesis”: “PhD Thesis”.");
    const whole = out;
    if (/\bUniversity\b/.test(out)) out = out.split(/,\s*/).filter((part) => !/^(?:Faculty|School|Department|College|Division) of\b|\bLaw School$/.test(part)).join(", ");
    if (out !== whole) add("7.2.5", "Name only the university, not the faculty or school.");
    return out;
  }),

  newspaper(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    let found = quoted(rest);
    const bare = found ? null : rest.match(BARE_PAPER);
    if (bare) {
      const [before, title] = splitAuthor(bare[1]);
      found = { before, title, after: `, ${bare[2]}` };
      add("7.11.1", "Put the article's title in single quotation marks.");
    }
    if (!found) return partly(c, add) + url;
    const tail = dates(found.after, add);
    let name; let place; let date; let pin;
    const set = tail.match(/^(,?)\s*(.+?)(,?)\s*\(([^()]+)\)\s*(.*)$/);
    if (set) {
      name = set[2];
      if (!set[1]) add("7.11.1", "Put a comma between the title and the newspaper.");
      if (set[3]) add("7.11.1", "No comma before the bracket.");
      date = set[4].match(new RegExp(DATE))?.[0];
      place = set[4].replace(date || "", "").replace(/[,\s]+$/, "").replace(/^[,\s]+/, "");
      [, , , , , pin] = set;
      // "The Age (online), 12 September 2024".
      const late = date ? null : pin.match(new RegExp(`^,?\\s*(${DATE})\\s*(.*)$`));
      if (late) { [, date, pin] = late; add("7.11.1", "Put the place and the date in brackets."); }
    } else {
      const loose = tail.match(new RegExp(`^,?\\s*(.+?)(?:,\\s*([A-Z][\\w ]+?))?,?\\s*(${DATE})\\s*(.*)$`));
      if (!loose) return partly(c, add) + url;
      add("7.11.1", "Put the place and the date in brackets.");
      [, name, place, date, pin] = loose;
    }
    const known = NEWSPAPER_SHORT[name] || Object.keys(NEWSPAPERS).find((one) => sameWords(one.replace(/^The /, ""), name.replace(/^The /, "")) && (/^The /.test(one) || !/^The /.test(name)));
    if (known && known !== name) { add("7.11.1", `Write the newspaper's full name: “${known}”.`); }
    const near = known ? null : nearestName(name, Object.keys(NEWSPAPERS));
    if (near) add("7.11.1", `Check the newspaper's name. Did you mean “${near}”?`, "check");
    italicCheck(c, name, add, "7.11.1", "the newspaper's name");
    notItalic(c, found.title, add, "7.11.1", "the article's title");
    if (url && place !== "online") { add("7.11.2", "For an article read online, write “online” in place of the city."); place = "online"; }
    if (!place) { place = NEWSPAPERS[known] || "{city}"; add("7.11.1", "Add the city the newspaper is based in."); }
    if (!date) add("7.11.1", "Add the full date.");
    return `${[authors(found.before, add), inQuotes(found, add, "7.11.1")].filter(Boolean).join(", ")}, *${known || name}* (${place}, ${date || "{full date}"})${after(pin || "", add, "7.11.1")}${url}`;
  },

  web(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    if (!url) add("7.15", "Add the URL.");
    const undated = rest.replace(/,?\s*\(?\bn\.?\s?d\.?\)?(?=[\s,.)]|$)/gi, "");
    if (undated !== rest) add("7.15", "Leave the date out when the page has none.");
    const text = dates(undated, add);
    let found = quoted(text);
    if (!found) {
      const open = text.match(/^(.*?)\s*(\([^()]*\).*)?$/);
      const parts = open[1].split(/,\s+/).filter(Boolean);
      const dated = parts.length > 1 && new RegExp(`^${DATE}$|^\\d{4}$`).test(parts.at(-1)) ? parts.pop() : "";
      // Of two parts, a body that comes first is the website, and a person the author.
      const body = /\b(?:Commission\w*|Department|Office|University|Council|Australia|Institute|Centre|Court|Government|Association|Society|Agency|Authority|Bureau)\b/.test(parts[0] || "");
      const [who, title, ...site] = parts.length > 2 ? parts : parts.length === 2 && (body || PERSON.test(parts[0])) ? (body ? ["", parts[1], parts[0]] : parts) : ["", ...parts];
      found = { before: who, title: title || "{page title}", after: `, ${site.join(", ")} ${open[2] || (dated ? `(${dated})` : "")}` };
      add("7.15", title ? "Put the page's title in single quotation marks." : "Give the page's title and the website's name, not the URL alone.");
    }
    const [, comma, siteRaw, details = "", pin = ""] = found.after.match(/^(,?)\s*(.*?)\s*(?:\(([^()]*)\)\s*(.*))?$/);
    let site = siteRaw.replace(/^[,\s]+|[,\s]+$/g, "");
    const date = (details.match(new RegExp(DATE)) || site.match(new RegExp(DATE)) || details.match(/\b(?:19|20)\d\d\b/))?.[0] || "";
    if (site.includes(date) && date) { site = site.replace(date, "").replace(/[,\s]+$/, ""); add("7.15", "Put the date in the brackets, after the document type."); }
    let kind = details.replace(date, "").replace(/^[,\s]+|[,\s]+$/g, "");
    if (/^web\s?(?:page|site)$/i.test(kind) && kind !== "Web Page") { add("7.15", "Write “Web Page”."); kind = "Web Page"; }
    if (!kind) { kind = "Web Page"; add("7.15", "Name the document type, such as “Web Page” or “Blog Post”."); }
    if (!site) {
      if (found.before) { site = found.before.replace(/,$/, ""); found.before = ""; } else { site = "{website}"; add("7.15", "Add the website's name."); }
    } else if (!comma && quoted(text)) add("7.15", "Put a comma between the page's title and the website.");
    if (site !== "{website}") italicCheck(c, site, add, "7.15", "the website's name");
    let who = authors(found.before, add);
    if (who && sameWords(who, site)) { add("7.15", "Leave out the author when it is the same as the website."); who = ""; }
    const title = found.title === "{page title}" ? "‘{page title}’" : inQuotes(found, add, "7.15");
    return `${who ? `${who}, ` : ""}${title}, *${site}* (${kind}${date ? `, ${date}` : ""})${after(pin, add, "7.15")}${url}`;
  },

  social(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    const text = dates(rest, add).replace(/(\d{1,2})\.(\d\d ?[ap]m)\b/gi, (_all, hour, rest12) => { add("1.11.2", "Write a time with a colon: “10:15pm”."); return `${hour}:${rest12}`; });
    const host = Object.entries(SOCIAL).find(([one]) => url.includes(`${one}/`))?.[1];
    const found = quoted(text);
    const [, lead, details = "", span = ""] = (found ? found.after : text).match(/^(.*?)(?:\(([^()]*)\)\s*([\d:–-]*))?\s*$/) || [];
    const named = Object.values(SOCIAL).find((one) => new RegExp(`\\b${one}\\b`, "i").test(details));
    const date = text.match(new RegExp(`${DATE}(?:, \\d{1,2}:\\d\\d ?[ap]m[^)]*)?`))?.[0];
    if (!named) add("7.16", "Put the platform and the full date in brackets.");
    if (!date) add("7.16", "Add the full date of the post.");
    if (!url) add("7.16", "Add the URL.");
    const who = (found ? found.before : lead || "").replace(/[,\s]+$/, "") || "{username}";
    return `${who}${found ? `, ${inQuotes({ ...found, title: found.title }, (rule, message, level) => rule !== "1.7" && add(rule, message, level), "7.16").replace(/^‘(.*)’$/, () => `‘${found.title.replace(/[,.]$/, "")}’`)}` : ""} (${named || host || "{platform}"}, ${date || "{full date}"})${span ? ` ${span.replace("-", "–")}` : ""}${url}`;
  },

  treaty(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    const text = dates(rest, add);
    const cut = text.search(new RegExp(`,?\\s*\\(?(?:opened for signature|signed(?: and entered)?|done at|adopted|concluded|entered into force|not yet in force)\\b|,?\\s*(?:\\d+|\\[\\d{4}\\])\\s*(?:${TREATY})\\b|,\\s*\\d{1,2} \\w+ \\d{4}|\\s*\\(|,?\\s+(?:art(?:icle)?s?\\.?)\\s*\\d`, "i"));
    const raw = (cut < 0 ? text : text.slice(0, cut)).trim();
    const body = cut < 0 ? "" : text.slice(cut);
    const { title } = bookTitle(c, raw, (rule, message, level) => add(rule === "6.2" ? "8.1" : rule, message, level), "8.1");
    const open = body.match(new RegExp(`\\b(opened for signature|signed|done at[^\\d]*|adopted|concluded)?,?\\s*(${DATE})`, "i"));
    const series = body.match(new RegExp(`(?:(\\d+)|\\[(\\d{4})\\])\\s*(${TREATY})\\.?,?\\s*(?:No\\.?\\s*|p\\.?\\s*)?(\\d+)`)) || body.match(new RegExp(`\\b(${TREATY}),?\\s*(?:vol(?:ume)?\\.?\\s*)(\\d+),?\\s*(?:no\\.?\\s*[\\w-]+,?\\s*)?p\\.?\\s*(\\d+)`, "i"));
    const force = body.match(new RegExp(`(?:entered|entry|came) into force:?(?: on)? (${DATE})`, "i"));
    const pending = /not yet in force/i.test(body);
    const same = /signed and entered into force/i.test(body);
    let seriesText = "{treaty series}";
    if (!series) add("8.4", "Add the treaty series, volume and page.");
    else {
      const late = /^[A-Z]/i.test(series[1] || "") && !/^\d/.test(series[1]);
      const name = (late ? series[1] : series[3]).replace(/\./g, "");
      seriesText = late ? `${series[2]} ${name} ${series[3]}` : `${series[1] || `[${series[2]}]`} ${name} ${series[4]}`;
      if (!body.includes(seriesText)) add("8.4", `Write the series as “${seriesText}”.`);
    }
    const pinAt = body.slice(Math.max(body.lastIndexOf(")") + 1, 0));
    const pinned = (pinAt.match(/,?\s*(?<![A-Za-z.])((?:annex|art(?:icle)?s?|para(?:graph)?s?|s|ss|ch|pt|preamble)\b\.?.*)$/i) || body.match(/,?\s*(\bart(?:icle)?s?\b\.?\s*\d[^;]*)$/i));
    let pin = pinned ? pinned[1].trim() : "";
    if (pin) {
      if (/^,/.test(pinned[0])) add("8.7", "No comma before the pinpoint.");
      const short = pin.replace(/^articles\b\.?|^arts\./i, "arts").replace(/^article\b\.?|^art\./i, "art").replace(/^Arts?\b/, (word) => word.toLowerCase()).replace(/^(art) (?=\d+(?:\([^)]*\))*\s*(?:,|and|–|-)\s*\d)/, "arts ").replace(/\s+and\s+/g, ", ").replace(/(\d)\s*-\s*(\d)/g, "$1–$2");
      if (short !== pin) { add("8.7", "Write “art” or “arts” for articles, with a comma or an en dash between them."); pin = short; }
    }
    const opened = open?.[1]?.toLowerCase();
    if (!same && !(open && (!force || open[2] !== force[1] || opened))) add("8.3", "Add the date the treaty was opened for signature or signed.");
    else if (!same && open && !/^(?:opened for signature|signed)$/.test(opened || "")) add("8.3.1", "Say “opened for signature” for an open treaty, or “signed” when all parties have signed.");
    if (!force && !pending && !same) add("8.3", "Add the date of entry into force, or “(not yet in force)”.");
    else if (force && !body.includes(`(entered into force ${force[1]})`)) add("8.3", `Write “(entered into force ${force[1]})”.`);
    const first = same ? "" : `, ${opened === "signed" ? "signed" : "opened for signature"} ${open && (!force || open[2] !== force[1] || opened) ? open[2] : "{full date}"}`;
    const last = pending ? "(not yet in force)" : same ? `(signed and entered into force ${body.match(new RegExp(DATE))?.[0] || "{full date}"})` : `(entered into force ${force?.[1] || "{full date}"})`;
    return `${title}${first}, ${seriesText} ${last}${pin ? ` ${pin}` : ""}${url}`;
  },

  un(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    let text = dates(rest, add);
    if (/^Charter of the United Nations/i.test(text)) {
      const out = text.replace(/,?\s*\bArticles?\s+/i, " art ").replace(/,\s*art/, " art").replace(/\bArt\.?\s/, "art ");
      if (out !== text) add("9.1", "Write “art” before the article, with no comma.");
      return `*Charter of the United Nations*${out.slice(29)}`;
    }
    const change = (find, to, rule, message) => { const next = text.replace(find, to); if (next !== text) { text = next; add(rule, message); } };
    change(/\bU\.N\./g, "UN", "1.6.1", "No full stops in “UN”.");
    change(/\bUN Docs?\.\s*/g, (all) => `${all.replace(/\.\s*$/, "")} `, "1.6.1", "No full stop after “Doc”.");
    change(/\b(?:United Nations )?General Assembly (Resolution|Decision)(?: No\.?)?\s*/gi, (_all, kind) => `GA ${kind[0].toUpperCase() === "R" ? "Res" : "Dec"} `, "9.2.3", "Write “GA Res” or “GA Dec”.");
    change(/\b(?:United Nations )?Security Council (Resolution|Decision)(?: No\.?)?\s*/gi, (_all, kind) => `SC ${kind[0].toUpperCase() === "R" ? "Res" : "Dec"} `, "9.2.3", "Write “SC Res” or “SC Dec”.");
    change(/(?<!\bUN Docs? )(?<![\w/])([AES]\/(?:RES|HRC|C|CN|CONF|[A-Z]*\d)[\w./()-]*)/g, "UN Doc $1", "9.2.10", "Put “UN Doc” before the document's symbol.");
    // The full date goes in round brackets after the symbol (r 9.2.11).
    const date = text.match(new RegExp(`,?\\s*\\(?(${DATE})(, adopted ${DATE})?\\)?`));
    const symbol = text.match(/UN Docs? [^\s,]+(?: and [\w./]+)?/);
    if (!symbol) add("9.2.10", "Add the UN document symbol: “UN Doc A/RES/61/295”.");
    if (!date) add("9.2.11", "Add the full date in brackets after the document's symbol.");
    else if (symbol && !text.includes(`${symbol[0]} (${date[1]}`)) {
      text = text.replace(date[0], "").replace(symbol[0], `${symbol[0]} (${date[1]}${date[2] || ""})`).replace(/\s+,/g, ",");
      add("9.2.11", "Put the full date in brackets after the document's symbol.");
    }
    change(/,\s*(?=(?:annex|art|para|\[)\s?\d*)/gi, " ", "9.2.13", "No comma before the pinpoint.");
    change(/\bparagraphs?\s(?=\d)/gi, "para ", "9.2.13", "Write “para” for a paragraph.");
    const head = text.match(/^(.+?),\s*(?=(?:GA|SC|ESC|HRC) (?:Res|Dec)|UN (?:Doc|GAOR|SCOR|ESCOR)|\d+\w* sess)/);
    if (head && !/^(?:GA|SC|ESC|HRC) (?:Res|Dec)|^UN /.test(head[1])) {
      const [who, what] = /^(?:Human Rights (?:Committee|Council)|Committee|Commission|International Law Commission|Report of)\b/.test(head[1]) && head[1].includes(",") ? splitAuthor(head[1]) : ["", head[1]];
      text = `${who ? `${who}, ` : ""}${bookTitle(c, what, (rule, message, level) => add(rule === "6.2" ? "9.2.2" : rule, message, level), "9.2.2").title}${text.slice(head[1].length)}`;
    }
    return text + url;
  },

  icj(c, add) {
    const { rest, url } = takeUrl(c.text, add);
    let text = dates(rest, add);
    const change = (find, to, rule, message) => { const next = text.replace(find, to); if (next !== text) { text = next; add(rule, message); } };
    change(/\bI\.C\.J\./g, "ICJ", "1.6.1", "No full stops in “ICJ”.");
    change(/\bICJ Reports?\b\.?(?=\s*\d)|\bICJ Rep\.(?=\s*\d)/g, "ICJ Rep", "10.2.5", "Write the series as “ICJ Rep”.");
    change(/^(?:The )?Case [Cc]oncerning (?:the )?/, "", "10.2.1", "Leave out “Case concerning”.");
    change(/\s(?:vs\.?|v\.)\s/g, " v ", "2.1.11", "Write “v” between the parties, with no full stop.");
    const main = text.match(/^(.+?),?\s*([([])(\d{4})[)\]],?\s*(ICJ Rep|PCIJ[^,]*?)\s*(?:p\.?\s*)?(\d+)(.*)$/);
    if (!main) return tidy(c, text, add) + url;
    if (main[2] === "(") add("10.2.4", "Put the year in square brackets.");
    const pin = main[6].trim();
    if (pin && !/^[,(]/.test(pin)) add("10.2.7", "Put a comma before the pinpoint.");
    const judge = pin.match(/\s*\([^()]*\)$/)?.[0] || "";
    const where = pages(pin.slice(0, pin.length - judge.length).replace(/^[,\s]+/, ""), add);
    if (!/\([^()]*(?:\sv\s|Advisory Opinion)/.test(main[1])) add("10.2.2", "After the case name, give the parties or “Advisory Opinion” in brackets.", "check");
    return `*${main[1]}* [${main[3]}] ${main[4]} ${main[5]}${where ? `, ${where}` : ""}${judge}${url}`;
  },

  hansard(c, add) {
    const text = dates(takeUrl(c.text, add).rest, add);
    const PLACES = { Commonwealth: "Commonwealth|Cth|Australia", Victoria: "Victoria|Vic", "New South Wales": "New South Wales|NSW", Queensland: "Queensland|Qld", "South Australia": "South Australia|SA", "Western Australia": "Western Australia|WA", Tasmania: "Tasmania|Tas", "Northern Territory": "Northern Territory|NT", "Australian Capital Territory": "Australian Capital Territory|ACT", "United Kingdom": "United Kingdom|UK" };
    const chamber = text.match(/\b(Senate|House of Representatives|Legislative Assembly|Legislative Council|House of Assembly|House of Commons|House of Lords)\b/i)?.[0];
    const typedPlace = text.match(new RegExp(`\\b(${Object.values(PLACES).join("|")})\\b`))?.[0];
    const place = Object.keys(PLACES).find((name) => PLACES[name].split("|").includes(typedPlace)) || (/^(?:Senate|House of Representatives)$/i.test(chamber || "") ? "Commonwealth" : "{jurisdiction}");
    const date = text.match(new RegExp(DATE))?.[0];
    const speaker = text.match(/\(([^()]*[A-Za-z]{3}[^()]*)\)\s*$/)?.[1].replace(/^(?:Cth|Vic|NSW|Qld|Tas)$/, "") || "";
    const page = date && text.slice(text.indexOf(date) + date.length).match(/\b(?:pp?\.?\s*)?(\d[\d–-]*)\b/);
    const first = text.match(/^(?:(?:Mr|Mrs|Ms|Dr|Senator|Hon)\s+)?([A-Z][\w’'-]+ [A-Z][\w’'-]+)(?=,)/)?.[1];
    if (!typedPlace || !text.startsWith(typedPlace) || typedPlace !== place) add("7.5.1", "Start with the jurisdiction in full, such as “Commonwealth”.");
    if (!/\bParliamentary Debates\b/.test(text)) add("7.5.1", "Write “Parliamentary Debates”, not “Hansard”.");
    else italicCheck(c, "Parliamentary Debates", add, "7.5.1", "“Parliamentary Debates”");
    if (!chamber) add("7.5.1", "Name the chamber.");
    if (!date) add("7.5.1", "Add the full date.");
    if (!page) add("7.5.1", "Add the page.");
    const who = (speaker || (first && !new RegExp(Object.values(PLACES).join("|")).test(first) && !/Parliamentary|House|Legislative/.test(first) ? first : "")).trim();
    const plain = who.replace(/\b(?:Mr|Mrs|Ms|Miss|Dr|Senator|(?:The )?Hon(?:ourable)?)\.?\s+/g, "").replace(/,?\s+(?:MP|MLC|MLA|MHR)\b/g, "");
    if (plain !== who || (who && !speaker)) add("7.5.1", "Put the speaker's first and last name at the end in brackets, without a title.");
    if (!who) add("7.5.1", "Name the speaker in brackets at the end, if one person is relied on.", "check");
    return `${place}, *Parliamentary Debates*, ${chamber ? titleCase(chamber, () => {}) : "{chamber}"}, ${date || "{full date}"}, ${page ? pages(page[0], add) : "{page}"}${plain ? ` (${plain})` : ""}`;
  },

  explanatory(c, add) {
    let text = dates(c.text, add);
    const change = (find, to, rule, message) => { const next = text.replace(find, to); if (next !== text) { text = next; add(rule, message); } };
    change(/^((?:Revised |Supplementary )?Explanatory (?:Memorandum|Statement|Notes?))\s*(?:,?\s*(?:to|for|of)\s+(?:the\s+)?|:\s*|\s+(?=[A-Z]))/, "$1, ", "3.7", "Put a comma after “Explanatory Memorandum”, then the Bill.");
    const bill = text.match(/^([^,]+), (.+?(?:18|19|20)\d\d)\s*(\([^()]*\))?\s*(.*)$/);
    if (!bill) return partly(c, add);
    if (!bill[3]) add("3.1.3", "Add the jurisdiction after the year: “(Cth)”.");
    else if (!/^\((?:Cth|ACT|NSW|NT|Qld|SA|Tas|Vic|WA)\)$/.test(bill[3])) add("3.1.3", "Use the short form of the jurisdiction, such as “(Cth)”.");
    if (c.italics.length && /\bBill\b/.test(bill[2])) add("3.2", "Do not italicise a Bill's title or year.");
    const title = /\bBill\b/.test(bill[2]) ? bill[2] : `*${bill[2]}*`;
    return `${bill[1]}, ${title} ${bill[3]?.replace(/Commonwealth/i, "Cth") || "({jurisdiction})"}${bill[4] ? ` ${pages(bill[4].replace(/^[,\s]+/, ""), add)}` : ""}`;
  },
};

WRITERS.reference = (c, add) => {
  const { rest, url } = takeUrl(c.text, add);
  // An entry keeps its own capitals.
  const entry = rest.replace(/[“"]([^“”"]+)[”"]/, (_all, word) => { add("4.2", "Use single quotation marks around the title."); return `‘${word}’`; });
  const shown = tidy({ ...c, italics: [] }, entry, add);
  const out = shown.replace(/\b(\d+(?:st|nd|rd|th)) edn?\b\.?|\bdef\. /g, (all, number) => (number ? `${number} ed` : "def "));
  if (out !== shown) add("1.6.1", "Write “ed” and “def”, with no full stop.");
  const open = out.match(/^([^(]*?,\s*)?([^,(]+?)(\s*\(.*|\s*,\s*vol\b.*)$/);
  add("7.6", `Basic form only. Compare with: ${pattern("reference")}.`, "check");
  return (open ? `${open[1] || ""}*${open[2].trim()}*${open[3]}` : out) + url;
};

// The rest are recognised and tidied. Their detailed rules are left to the writer.
for (const category of ["transcript", "instrument", "submission", "private", "media", "tribunal", "foreignCase", "foreignLaw"]) {
  WRITERS[category] ||= (c, add) => {
    const { rest, url } = takeUrl(c.text, add);
    // The parties' names stand in italics.
    const name = { transcript: /^(Transcript of Proceedings, )([^*[(]+?)(\s*[[(].*)$/, submission: /^([^*]*, )(Inquiry (?:into|on|regarding) [^(*]+?)(\s*\(.*)$/, media: /^((?:‘.*’, |[^*(]*, )?)([^*(,]+?)(\s*\(.*)$/, tribunal: /^()([^*]+?\sv\.?\s[^*]+?)(\s*\((?=[^()]*,)[^()]*\).*|\s*\[\d{4}\].*)$/ }[category];
    const out = tidy(c, rest, add).replace(name || /$^/, (_all, before, parties, tail) => `${before}*${parties.replace(/,$/, "").replace(/\sv\.\s/, () => { add("2.1.11", "Write “v” between the parties, with no full stop."); return " v "; })}*${tail}`);
    add(CATEGORIES[category][1], `Basic form only. Compare with: ${pattern(category)}.`, "check");
    return out + url;
  };
}
