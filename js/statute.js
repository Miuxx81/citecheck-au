// Turns the Register's XHTML into provisions. The drafters' Word styles survive as class
// names: ActHead5 is a section heading; subsection, paragraph and paragraphsub are the levels below.
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…" };
const decode = (text) => (text.includes("&") ? text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|([a-z]+));/gi, (all, hex, dec, name) => (name ? ENTITIES[name.toLowerCase()] ?? all : String.fromCodePoint(hex ? parseInt(hex, 16) : dec))) : text);
// A few Acts have a Cyrillic letter in place of a Latin one that looks the same.
const LATIN = { а: "a", с: "c", е: "e", і: "i", о: "o", р: "p", х: "x" };
const tidy = (text) => text.replace(/[асеіорх]/g, (letter) => LATIN[letter]).replace(/\u2011/g, "-").replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();

/** Each paragraph and table row as {cls, text, term, anchor}. term is the bold-italic text. */
function* blocks(html) {
  let open = null;
  let tables = 0;
  let row = null;
  let cell = null;
  let styles = [];
  for (const [, close, tagRaw, attributes, text] of html.matchAll(/<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)([^>]*)>|([^<]+)/g)) {
    if (text !== undefined) {
      if (cell !== null) cell += decode(text);
      else if (open) {
        open.text += decode(text);
        if (/b/.test(styles) && /i/.test(styles)) open.term += decode(text);
      }
      continue;
    }
    const tag = tagRaw?.toLowerCase();
    const block = /^(?:p|h[1-6])$/.test(tag);
    if (!tag) continue;
    if (tag === "table") tables = Math.max(0, tables + (close ? -1 : 1));
    else if (tables > 1 || (tables && !/^(?:tr|t[dh])$/.test(tag))) { if (cell !== null && (block || tag === "br")) cell += " "; }
    else if (tag === "tr" && tables) {
      const cells = close && row ? row.map(tidy).filter(Boolean) : [];
      if (cells.length) yield { cls: "Table", text: cells.join(" | "), term: "", anchor: null };
      row = close ? null : [];
    } else if (tables) {
      if (close) row?.push(cell || "");
      cell = close ? null : "";
    } else if (block) {
      if (close && open) { yield { ...open, text: tidy(open.text), term: tidy(open.term) }; open = null; }
      else if (!close && !attributes.endsWith("/")) {
        open = { cls: (attributes.match(/class="([^"\s]*)/i) || [])[1] || (tag === "p" ? "" : `ActHead${tag[1]}`), text: "", term: "", anchor: null };
        styles = [];
      }
    } else if (open) {
      open.anchor ||= (attributes.match(/\bid="([^"]+)"/i) || [])[1] || null;
      if (tag === "br") open.text += " ";
      else if (!/^(?:span|b|strong|i|em)$/.test(tag)) continue;
      else if (close) styles.pop();
      else if (!attributes.endsWith("/")) styles.push((/^(?:b|strong)$/.test(tag) || /font-weight:\s*(bold|[6-9]00)/i.test(attributes) ? "b" : "") + (/^(?:i|em)$/.test(tag) || /font-style:\s*italic/i.test(attributes) ? "i" : ""));
    }
  }
}

const UNITS = ["Schedule", "Chapter", "Part", "Division", "Subdivision"];
const HEADING = /^(Chapter|Part|Division|Subdivision)\s+([0-9IVXLC]+[A-Z]{0,4}(?:-[0-9]+[A-Z]*)?)\.?\s*[—–-]?\s*(.*)$/i;
const SCHEDULE = /^(?:The\s+)?(Schedule)(?:\s+(\d+[A-Z]*))?(?=$|[\s—–-])\s*[—–-]?\s*(.*)$/i;
// Letters run long: the Competition and Consumer Act has a s 44ZZOAAA.
const SECTION = /^(\d+[A-Z]{0,8}(?:[-.]\d+[A-Z]{0,4})*)\.?(?:\s+(.*))?$/;
const LEVELS = ["", "subsection", "paragraph", "paragraphsub", "paragraphsub-sub"];

/**
 * :param documents: [{path, html}] in reading order.
 * :return: {provisions, listed}. A line's path is its subsection and paragraph: ["2", "a", "i"].
 */
export function parseAct(documents) {
  const provisions = [];
  let at = {};
  let current = null;
  let state;
  let listed = 0;
  for (const { path: file, html } of documents) {
    for (const { cls, text, term, anchor } of blocks(html)) {
      if (!text) continue;
      if (/^TOC5$/i.test(cls) && /^\d/.test(text)) listed += 1;
      if (/^TOC|^TofSectsSection$|^(?:Header|Footer)/i.test(cls)) continue;
      const head = cls.match(/^ActHead(\d)/i);
      if (/^ENotesHeading/i.test(cls) || (head && /^Endnotes?$/i.test(text))) return finish(provisions, listed);
      if (!head) { current?.lines.push(readLine(cls, text, term, state)); continue; }
      const unit = head[1] !== "5" && (text.match(SCHEDULE) || text.match(HEADING));
      const section = !unit && head[1] >= "5" && text.match(SECTION);
      if (unit) {
        // A wider unit clears the narrower ones. What is left sits outside any section.
        const name = UNITS.find((word) => word.toLowerCase() === unit[1].toLowerCase());
        at = Object.fromEntries(Object.entries(at).filter(([key]) => UNITS.indexOf(key) < UNITS.indexOf(name)));
        at[name] = { number: (unit[2] || "1").toUpperCase(), title: unit[3] };
        current = null;
      } else if (section) {
        current = { number: section[1].toUpperCase(), heading: (section[2] || "").replace(/\s*\[see Notes? [^\]]*\]/i, "").replace(/\.$/, "").trim(), at, schedule: at.Schedule?.number || null, file, anchor, lines: [] };
        state = { levels: [], definition: null };
        provisions.push(current);
      } else current?.lines.push({ kind: "heading", label: "", path: [], text, definition: null });
    }
  }
  return finish(provisions, listed);
}

function finish(provisions, listed) {
  // Sections 1 to 9 before Chapter I of the Constitution are covering clauses, not sections.
  const first = provisions.findIndex((p) => p.at.Chapter?.number === "I" && p.at.Part?.number === "I");
  if (first > 0 && first <= 10 && provisions[first].number === "1" && provisions[first - 1].number === "9") provisions.slice(0, first).forEach((p) => { p.covering = true; });
  for (const { lines } of provisions) closeParagraphs(lines);
  return { provisions, listed };
}

/** "(e) … receiving: (i) …; (ii) …; at all times during 30 days; and (f) …": the words before (f) close (e), whatever their style. */
function closeParagraphs(lines) {
  for (let i = 1; i < lines.length - 1; i += 1) {
    const [before, line, after] = [lines[i - 1], lines[i], lines[i + 1]];
    if (line.label || line.kind !== "text" || !after.label || /^[A-Z]|:$/.test(line.text) || before.kind !== "text") continue;
    const depth = after.path.length;
    if (line.path.length < depth && before.path.length > depth && after.path.slice(0, -1).every((part, j) => part === before.path[j])) line.path = before.path.slice(0, depth);
  }
}

/** Read one paragraph. state holds the open subsection, paragraph and definition. */
function readLine(cls, text, term, state) {
  const line = (kind, label = "", body = text) => ({ kind, label, path: state.levels.filter(Boolean), text: body, definition: state.definition });
  const keep = (level, definition = null) => { state.levels.length = Math.min(state.levels.length, level); state.definition = definition; };
  if (/subsectionhead/i.test(cls)) {
    // The same style carries the closing words of a paragraph: "relating to goods or services; or".
    const closing = /^[^A-Z]/.test(text) && state.levels.length > 1;
    keep(closing ? 2 : 0, closing ? state.definition : null);
    return line(closing ? "text" : "heading");
  }
  // SO styles are a Part's plain-language outline: a guide, not a rule.
  if (/^note|^example/i.test(cls) || /^SO[A-Z]/.test(cls)) return line("note");
  if (/^table/i.test(cls)) return line("table");
  if (/^penalty/i.test(cls)) { keep(1); return line("text"); }
  if (/^definition/i.test(cls)) {
    keep(1, (term || text.match(/^(.+?)(?=,|:|\s(?:means|includes|has|have|of|in relation to)\b)/)?.[1] || "").replace(/[:,;]$/, "").trim());
    return line("definition");
  }
  const level = LEVELS.indexOf(cls.toLowerCase());
  // An Australian Privacy Principle numbers its subclauses "6.1".
  const label = level > 0 && (text.match(/^\(([0-9]{1,3}[A-Z]{0,4}|[a-zA-Z]{1,6})\.?\)\s*/) || (level === 1 && text.match(/^(\d+[A-Z]?\.\d+[A-Z]*)\s+/)));
  if (label) {
    keep(level - 1, level === 1 ? null : state.definition);
    state.levels[level - 1] = label[1];
    return line("text", label[0][0] === "(" ? `(${label[1]})` : label[1], text.slice(label[0].length));
  }
  // Closing words, a penalty or an example go back to the subsection they finish.
  keep(1, level === 1 ? null : state.definition);
  return line("text");
}

// "A person must not send a message that: (a) …; unless: (c) …" says the opposite without "unless".
const LINKS = /^(?:unless|except|but|if|and|or|other than)\b[^.;]{0,60}:$/i;
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const clean = (text) => text.toLowerCase().replace(/[‘’'“”"]/g, "").trim();
// "(i)" the roman numeral and "(I)" are different levels, so letters must match exactly.
const startsWith = (path, prefix) => prefix.every((part, i) => path[i] === part || (/\d/.test(part) && path[i] !== undefined && same(path[i], part)));
const withHeading = (p) => [{ kind: "heading", label: p.number, path: [], text: p.heading, section: p.number }, ...p.lines.map((line) => ({ ...line, section: p.number }))];

/**
 * Find a pinpoint in a parsed Act.
 *
 * :return: {status, lines, provision, provisions, heading, trail, ...}. status is "found",
 *   "no_provision", "no_subprovision" or "no_definition".
 */
export function locate(act, pin, definition) {
  const schedule = pin.within?.sch || (pin.unit === "sch" ? pin.number : null);
  const pool = act.provisions.filter((p) => Boolean(p.covering) === Boolean(pin.covering) && (schedule ? p.schedule && same(p.schedule, schedule) : !p.schedule));
  const none = { status: "no_provision", lines: [], nearby: [], inSchedules: [], hasSchedule: !schedule || pool.length > 0 };
  if (pin.container) {
    const unit = { sch: "Schedule", ch: "Chapter", pt: "Part", div: "Division", "sub-div": "Subdivision" }[pin.unit];
    const inside = (p, name, number) => !number || UNITS.indexOf(name) >= UNITS.indexOf(unit) || (p.at[name] && same(p.at[name].number, number));
    const matches = pool.filter((p) => p.at[unit] && same(p.at[unit].number, pin.number) && inside(p, "Chapter", pin.within.ch) && inside(p, "Part", pin.within.pt) && inside(p, "Division", pin.within.div));
    if (!matches.length) return none;
    return { ...place(matches[0]), status: "found", provisions: matches, lines: matches.flatMap(withHeading), heading: matches[0].at[unit].title, trail: trail(matches[0]).slice(0, UNITS.slice(0, UNITS.indexOf(unit) + 1).filter((name) => matches[0].at[name]).length), wide: true };
  }
  const index = (number) => pool.findIndex((p) => same(p.number, number));
  const from = index(pin.number);
  const to = pin.to?.number ? index(pin.to.full || pin.to.number) : -1;
  let matches = from < 0 ? [] : to >= from ? pool.slice(from, to + 1) : pool.filter((p) => same(p.number, pin.number));
  let { subs } = pin;
  if (!matches.length && /^\d+[A-Z]?\.\d+/.test(pin.number)) {
    // Australian Privacy Principle 6.1 sits in clause 6 as its own numbered line.
    matches = pool.filter((p) => same(p.number, pin.number.split(".")[0]));
    subs = [pin.number, ...subs];
  }
  if (!matches.length) {
    const inSchedules = schedule ? [] : act.provisions.filter((p) => p.schedule && same(p.number, pin.number)).map((p) => p.schedule);
    return { ...none, nearby: pool.filter((p) => parseInt(p.number, 10) === parseInt(pin.number, 10)).slice(0, 12).map((p) => p.number), first: pool[0]?.number, last: pool.at(-1)?.number, inSchedules: [...new Set(inSchedules)] };
  }
  const [provision] = matches;
  const found = { ...place(provision), status: "found", provisions: matches };
  const lines = matches.length > 1 ? matches.flatMap(withHeading) : provision.lines;
  if (definition) {
    const defined = lines.filter((line) => line.definition && same(clean(line.definition), clean(definition.term)) && startsWith(line.path, line.kind === "definition" ? subs.slice(0, 1) : []));
    return defined.length ? { ...found, lines: defined } : { ...found, status: "no_definition", lines: [] };
  }
  if (!subs.length || matches.length > 1) return { ...found, lines };
  // "s 16(1)(a)–(c)" runs from the first line of (a) to the last line of (c).
  const end = pin.to?.subs?.length ? [...subs.slice(0, Math.max(0, subs.length - pin.to.subs.length)), ...pin.to.subs] : null;
  const under = (prefix) => lines.filter((line) => startsWith(line.path, prefix) && line.kind !== "heading");
  const last = end && under(end).at(-1);
  const wanted = end && under(subs).length && !last ? end : subs;
  const exact = end && last ? lines.slice(lines.indexOf(under(subs)[0]), lines.indexOf(last) + 1).filter((line) => line.kind !== "heading") : under(wanted);
  if (!exact.length || !under(subs).length) {
    const depth = lines.some((line) => startsWith(line.path, wanted.slice(0, -1))) ? wanted.length - 1 : 0;
    subs = wanted;
    return { ...found, status: "no_subprovision", lines, subsections: [...new Set(lines.filter((line) => line.path.length > depth && startsWith(line.path, subs.slice(0, depth))).map((line) => line.path[depth]))].slice(0, 30) };
  }
  // Keep the opening words a paragraph depends on, such as "The entity must:".
  const opening = lines.slice(0, lines.indexOf(exact[0])).filter((line) => line.kind === "text" && line.path.length < subs.length && startsWith(subs, line.path) && (line.label || !/^\d/.test(subs[0]) || LINKS.test(line.text)));
  return { ...found, lines: [...opening.map((line) => ({ ...line, opening: true })), ...exact] };
}

const place = (provision) => ({ provision, heading: provision.heading, trail: trail(provision), file: provision.file, anchor: provision.anchor });

/** What a law calls its numbered provisions: "Rule" or "Regulation" when it is not an Act. */
export function nameProvisions(act, title) {
  const term = /\bAct\b/.test(title) ? null : title.match(/\b(Rule|Regulation)s?\b/)?.[1];
  if (term) for (const provision of act.provisions) if (!provision.schedule) provision.term = term;
}

/** The Australian Consumer Law is a schedule, but it calls its provisions sections. */
export const wordFor = (p) => (p.covering && "Covering clause") || p.term || (p.schedule && !/consumer law/i.test(p.at.Schedule.title) ? "Clause" : "Section");

/** The section of a schedule with the same number: s 18 of the Act is not s 18 of the Australian Consumer Law. */
export const namesake = (act, { number, schedule }) => (schedule ? null : act.provisions.find((p) => p.schedule && same(p.number, number) && wordFor(p) === "Section")) || null;

/** Where a provision sits, from the widest container to the section. */
export const trail = (p) => [...UNITS.filter((name) => p.at[name]).map((name) => [name, p.at[name].number, p.at[name].title]), [wordFor(p), p.number, p.heading]]
  .map(([name, number, title]) => `${name} ${number}${title ? `: ${title}` : ""}`);

/** The provision's subsections as separate texts, for finding where words really are. */
export function units(provision) {
  const groups = new Map();
  for (const line of provision.lines) {
    if (line.kind === "heading") continue;
    const key = line.definition ? `def:${line.definition}` : line.path[0] || "";
    if (!groups.has(key)) groups.set(key, { key, lines: [], provision });
    groups.get(key).lines.push(line);
  }
  return [...groups.values()];
}
