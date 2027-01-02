// Turns the Register's XHTML into provisions with exact positions.
// The Office of Parliamentary Counsel's Word styles survive as class names: ActHead5 is a
// section heading, subsection, paragraph and paragraphsub are the levels below it.

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", hellip: "…" };

function decode(text) {
  return text.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, code) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? all;
    const point = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return Number.isFinite(point) ? String.fromCodePoint(point) : all;
  });
}

const tidy = (text) => text.replace(/[\u00a0\u2002\u2003\u2009]/g, " ").replace(/\u2011/g, "-").replace(/\u00ad/g, "").replace(/\s+/g, " ").trim();

/** Yield each paragraph and table row as {cls, text, term, anchor}. term is the bold-italic text. */
function* blocks(html) {
  const pattern = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w:-]*)([^>]*?)(\/?)>|([^<]+)/g;
  let open = null;
  let tables = 0;
  let row = null;
  let cell = null;
  const styles = [];
  for (const [, close, tagRaw, attributes, selfClose, text] of html.matchAll(pattern)) {
    if (text !== undefined) {
      if (cell !== null) cell += decode(text);
      else if (open) {
        const value = decode(text);
        open.text += value;
        if (styles.some((s) => s.bold) && styles.some((s) => s.italic)) open.term += value;
      }
      continue;
    }
    if (!tagRaw) continue;
    const tag = tagRaw.toLowerCase();
    const isBlock = tag === "p" || /^h[1-6]$/.test(tag);
    if (tag === "table") {
      tables += close ? -1 : 1;
      if (tables < 0) tables = 0;
      continue;
    }
    if (tables) {
      if (tag === "tr" && tables === 1) {
        if (!close) row = [];
        else if (row) {
          const cells = row.map(tidy);
          if (cells.some(Boolean)) yield { cls: "Table", text: cells.filter(Boolean).join(" | "), term: "", anchor: null };
          row = null;
        }
      } else if ((tag === "td" || tag === "th") && tables === 1) {
        if (!close) cell = "";
        else { row?.push(cell || ""); cell = null; }
      } else if (cell !== null && (isBlock || tag === "br")) cell += " ";
      continue;
    }
    if (isBlock) {
      if (!close && !selfClose) {
        const cls = (attributes.match(/class="([^"]*)"/i) || [])[1] || (tag === "p" ? "" : `ActHead${tag[1]}`);
        open = { cls: cls.split(/\s+/)[0], text: "", term: "", anchor: null };
        styles.length = 0;
      } else if (close && open) {
        yield { ...open, text: tidy(open.text), term: tidy(open.term) };
        open = null;
      }
      continue;
    }
    if (!open) continue;
    const id = attributes.match(/\bid="([^"]+)"/i);
    if (id && !open.anchor) open.anchor = id[1];
    if (["span", "b", "strong", "i", "em"].includes(tag)) {
      if (close) styles.pop();
      else if (!selfClose) {
        const style = (attributes.match(/style="([^"]*)"/i) || [])[1] || "";
        styles.push({
          bold: tag === "b" || tag === "strong" || /font-weight:\s*(bold|[6-9]00)/i.test(style),
          italic: tag === "i" || tag === "em" || /font-style:\s*italic/i.test(style),
        });
      }
    } else if (tag === "br") open.text += " ";
  }
}

const HEADING = /^(Chapter|Part|Division|Subdivision)\s+([0-9IVXLC]+[A-Z]{0,4}(?:-[0-9]+[A-Z]*)?)\.?\s*[—–-]?\s*(.*)$/i;
const SCHEDULE = /^(?:The\s+)?Schedule(?:\s+(\d+[A-Z]*))?(?=$|[\s—–-])\s*[—–-]?\s*(.*)$/i;
// Letters run long: the Competition and Consumer Act has a s 44ZZOAAA.
const SECTION = /^(\d+[A-Z]{0,8}(?:[-.]\d+[A-Z]{0,4})*)\.?(?:\s+(.*))?$/;
const LEVELS = { subsection: 1, paragraph: 2, paragraphsub: 3, "paragraphsub-sub": 4 };

/**
 * Parse an Act's documents.
 *
 * :param documents: [{path, html}] in reading order.
 * :return: {provisions}, each provision with its number, heading, containers and lines. A
 *   line's path says which subsection and paragraph it is, such as ["2", "a", "i"].
 */
export function parseAct(documents) {
  const provisions = [];
  const at = { schedule: null, scheduleTitle: "", chapter: null, chapterTitle: "", part: null, partTitle: "", division: null, divisionTitle: "", subdivision: null };
  let current = null;
  let state = { levels: emptyLevels(), definition: null };
  let ended = false;
  let listed = 0;
  const flush = () => {
    if (current) provisions.push(current);
    current = null;
    state = { levels: emptyLevels(), definition: null };
  };
  for (const { path: file, html } of documents) {
    for (const block of blocks(html)) {
      const { cls, text, term, anchor } = block;
      if (!text) continue;
      if (/^TOC5$/i.test(cls) && /^\d/.test(text)) listed += 1;
      if (/^TOC/i.test(cls) || cls === "TofSectsSection" || /^(Header|Footer)/.test(cls)) continue;
      if (/^ENotesHeading/i.test(cls) || (/^ActHead\d/i.test(cls) && /^Endnotes?$/i.test(text))) { flush(); ended = true; }
      if (ended) continue;
      const head = cls.match(/^ActHead(\d)/i);
      if (head) {
        const schedule = text.match(SCHEDULE);
        if (schedule && head[1] !== "5") {
          flush();
          Object.assign(at, { schedule: schedule[1] || "1", scheduleTitle: schedule[2], chapter: null, chapterTitle: "", part: null, partTitle: "", division: null, divisionTitle: "", subdivision: null });
          continue;
        }
        const container = text.match(HEADING);
        if (container && head[1] !== "5") {
          flush();
          enter(at, container[1].toLowerCase(), container[2].toUpperCase(), container[3]);
          continue;
        }
        const section = text.match(SECTION);
        if (section && (head[1] === "5" || head[1] >= "6")) {
          flush();
          current = {
            number: section[1].toUpperCase(),
            heading: (section[2] || "").replace(/\s*\[see Notes? [^\]]*\]/i, "").replace(/\.$/, "").trim(),
            covering: false,
            ...at,
            file,
            anchor,
            lines: [],
          };
          continue;
        }
        if (current) current.lines.push({ kind: "heading", label: "", path: [], text, definition: null });
        continue;
      }
      if (!current) continue;
      current.lines.push(readLine(cls, text, term, state));
    }
  }
  flush();
  markCoveringClauses(provisions);
  return { provisions, listed };
}

function enter(at, level, number, title) {
  const order = ["chapter", "part", "division", "subdivision"];
  for (const key of order.slice(order.indexOf(level))) {
    at[key] = null;
    if (`${key}Title` in at) at[`${key}Title`] = "";
  }
  at[level] = number;
  if (`${level}Title` in at) at[`${level}Title`] = title;
}

const emptyLevels = () => ({ 1: null, 2: null, 3: null, 4: null });
const pathOf = (levels) => [levels[1], levels[2], levels[3], levels[4]].filter((value) => value !== null);

/** Read one paragraph. state holds the open subsection, paragraph and definition. */
function readLine(cls, text, term, state) {
  const line = (kind, label = "", body = text) => ({ kind, label, path: pathOf(state.levels), text: body, definition: state.definition });
  const keepTo = (level) => { for (let i = level + 1; i <= 4; i++) state.levels[i] = null; };
  if (/subsectionhead/i.test(cls)) {
    state.levels = emptyLevels();
    state.definition = null;
    return line("heading");
  }
  // SO styles are a Part's plain-language outline, which is a guide and not a rule.
  if (/^note|^example|^SO[A-Z]/.test(cls) || /^note|^example/i.test(cls)) return line("note");
  if (/^table/i.test(cls)) return line("table");
  if (/^penalty/i.test(cls)) {
    keepTo(1);
    state.definition = null;
    return line("text");
  }
  if (/^definition/i.test(cls)) {
    keepTo(1);
    state.definition = (term || text.match(/^(.+?)(?=,|:|\s(?:means|includes|has|have|of|in relation to)\b)/)?.[1] || "").replace(/[:,;]$/, "").trim();
    return line("definition");
  }
  const level = LEVELS[cls.toLowerCase()] ?? null;
  const label = text.match(/^\(([0-9]{1,3}[A-Z]{0,4}|[a-zA-Z]{1,6})\.?\)\s*/);
  // An Australian Privacy Principle numbers its subclauses "6.1".
  const principle = !label && level === 1 ? text.match(/^(\d+[A-Z]?\.\d+[A-Z]*)\s+/) : null;
  if (level && (label || principle)) {
    const value = (label || principle)[1];
    if (level === 1) state.definition = null;
    keepTo(level);
    state.levels[level] = value;
    return line("text", label ? `(${value})` : value, text.slice((label || principle)[0].length));
  }
  if (level === 1) {
    // A subsection with no number starts afresh: the whole section is one rule.
    state.levels = emptyLevels();
    state.definition = null;
  } else {
    // Closing words ("subsection2") go back to the subsection they finish.
    keepTo(1);
  }
  return line("text");
}

/** Sections 1 to 9 before Chapter I of the Constitution are covering clauses, not sections. */
function markCoveringClauses(provisions) {
  const first = provisions.findIndex((p) => p.chapter === "I" && p.part === "I");
  const numbers = provisions.slice(0, first < 0 ? 0 : first).map((p) => p.number);
  if (first > 0 && first <= 10 && numbers.includes("9") && provisions[first].number === "1") {
    for (const provision of provisions.slice(0, first)) provision.covering = true;
  }
}

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/**
 * Find a pinpoint in a parsed Act.
 *
 * :return: {status, lines, provision, label, heading, trail, missing}. status is "found",
 *   "no_provision", "no_subprovision" or "no_definition".
 */
export function locate(act, pin, definition) {
  const inSchedule = pin.within?.sch || (pin.unit === "sch" ? pin.number : null);
  const pool = act.provisions.filter((p) => (inSchedule ? p.schedule && same(p.schedule, inSchedule) : !p.schedule));
  if (pin.container) return locateContainer(pool, pin, inSchedule);
  const usable = pool.filter((p) => !p.covering);
  const numbers = pin.to?.number ? span(usable, pin) : null;
  let matches = numbers || usable.filter((p) => same(p.number, pin.number));
  let subs = pin.subs;
  if (!matches.length && /^\d+[A-Z]?\.\d+/.test(pin.number)) {
    // Australian Privacy Principle 6.1 sits in clause 6 as its own numbered line.
    matches = usable.filter((p) => same(p.number, pin.number.split(".")[0]));
    subs = [pin.number, ...pin.subs];
  }
  if (!matches.length) {
    const elsewhere = act.provisions.filter((p) => same(p.number, pin.number) && !usable.includes(p) && !p.covering);
    return { status: "no_provision", lines: [], nearby: near(usable, pin.number), first: usable[0]?.number, last: usable.at(-1)?.number, inSchedules: [...new Set(elsewhere.map((p) => p.schedule).filter(Boolean))], hasSchedule: !inSchedule || pool.length > 0 };
  }
  const provision = matches[0];
  let lines = matches.flatMap((p) => (matches.length > 1 ? [{ kind: "heading", label: p.number, path: [], text: p.heading }, ...p.lines] : p.lines));
  if (definition) {
    const defined = lines.filter((line) => line.definition && same(clean(line.definition), clean(definition.term)) && startsWith(line.path, line.kind === "definition" ? subs.slice(0, 1) : []));
    if (!defined.length) return { status: "no_definition", provision, lines: [], heading: provision.heading, trail: trail(provision), file: provision.file, anchor: provision.anchor };
    lines = defined;
  } else if (subs.length && matches.length === 1) {
    const exact = lines.filter((line) => startsWith(line.path, subs) && line.kind !== "heading");
    if (!exact.length) return { status: "no_subprovision", provision, lines: provision.lines, wanted: subs, subsections: listSubs(provision, subs), heading: provision.heading, trail: trail(provision), file: provision.file, anchor: provision.anchor };
    // Keep the opening words a paragraph depends on, such as "The entity must:".
    const first = lines.indexOf(exact[0]);
    const opening = lines.slice(0, first).filter((line) => line.kind === "text" && line.path.length < subs.length && startsWith(subs, line.path) && (line.label || !/^\d/.test(subs[0])));
    lines = [...opening.map((line) => ({ ...line, opening: true })), ...exact];
  }
  return { status: "found", provision, provisions: matches, lines, heading: provision.heading, trail: trail(provision), file: provision.file, anchor: provision.anchor };
}

const clean = (text) => text.toLowerCase().replace(/[‘’'“”"]/g, "").trim();
const startsWith = (path, prefix) => prefix.every((part, i) => path[i] !== undefined && same(path[i], part) && caseMatters(path[i], part));
// "(i)" the roman numeral and "(I)" are different levels, so letters must match exactly.
const caseMatters = (a, b) => /\d/.test(a) || a === b;

function span(pool, pin) {
  const from = pool.findIndex((p) => same(p.number, pin.number));
  const to = pool.findIndex((p) => same(p.number, pin.to.full || pin.to.number));
  return from >= 0 && to >= from ? pool.slice(from, to + 1) : [];
}

function locateContainer(pool, pin, inSchedule) {
  const key = { sch: "schedule", ch: "chapter", pt: "part", div: "division", "sub-div": "subdivision" }[pin.unit];
  const matches = pool.filter((p) => same(p[key], pin.number)
    && (!pin.within.ch || same(p.chapter, pin.within.ch)) && (!pin.within.pt || pin.unit === "pt" || pin.unit === "ch" || same(p.part, pin.within.pt))
    && (!pin.within.div || pin.unit !== "sub-div" || same(p.division, pin.within.div)));
  if (!matches.length) return { status: "no_provision", lines: [], nearby: [], inSchedules: [], hasSchedule: !inSchedule || pool.length > 0 };
  const lines = matches.flatMap((p) => [{ kind: "heading", label: p.number, path: [], text: p.heading, section: p.number }, ...p.lines.map((line) => ({ ...line, section: p.number }))]);
  return { status: "found", provision: matches[0], provisions: matches, lines, heading: matches[0][`${key}Title`] || "", trail: trailTo(matches[0], pin.unit), file: matches[0].file, anchor: matches[0].anchor, wide: true };
}

function trailTo(provision, unit) {
  const order = ["sch", "ch", "pt", "div", "sub-div"];
  const words = ["Schedule", "Chapter", "Part", "Division", "Subdivision"];
  const allowed = words.slice(0, order.indexOf(unit) + 1);
  return trail(provision).filter((step) => allowed.includes(step.split(" ")[0]));
}

function near(pool, number) {
  const digits = parseInt(number, 10);
  return pool.filter((p) => parseInt(p.number, 10) === digits).slice(0, 12).map((p) => p.number);
}

function listSubs(provision, subs) {
  const depth = provision.lines.some((line) => startsWith(line.path, subs.slice(0, -1))) ? subs.length - 1 : 0;
  return [...new Set(provision.lines.filter((line) => line.path.length > depth && startsWith(line.path, subs.slice(0, depth))).map((line) => line.path[depth]))].slice(0, 30);
}

/** What a law calls its numbered provisions: "Rule" or "Regulation" when it is not an Act. */
export function nameProvisions(act, title) {
  const term = /\bAct\b/.test(title) ? null : /\bRules?\b/.test(title) ? "Rule" : /\bRegulations?\b/.test(title) ? "Regulation" : null;
  if (term) for (const provision of act.provisions) if (!provision.schedule) provision.term = term;
}

/** The Australian Consumer Law is a schedule, but it calls its provisions sections. */
export const wordFor = (p) => p.term || (p.schedule && !/consumer law/i.test(p.scheduleTitle || "") ? "Clause" : "Section");

/** Where a provision sits, from the widest container to the section. */
export function trail(p) {
  const steps = [];
  if (p.schedule) steps.push(`Schedule ${p.schedule}${p.scheduleTitle ? `: ${p.scheduleTitle}` : ""}`);
  if (p.chapter) steps.push(`Chapter ${p.chapter}${p.chapterTitle ? `: ${p.chapterTitle}` : ""}`);
  if (p.part) steps.push(`Part ${p.part}${p.partTitle ? `: ${p.partTitle}` : ""}`);
  if (p.division) steps.push(`Division ${p.division}${p.divisionTitle ? `: ${p.divisionTitle}` : ""}`);
  if (p.subdivision) steps.push(`Subdivision ${p.subdivision}`);
  steps.push(`${wordFor(p)} ${p.number}${p.heading ? `: ${p.heading}` : ""}`);
  return steps;
}

/** The provision's subsections as separate texts, for finding where words really are. */
export function units(provision) {
  const groups = new Map();
  for (const line of provision.lines) {
    if (line.kind === "heading") continue;
    const key = line.definition ? `def:${line.definition}` : line.path[0] || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(line);
  }
  return [...groups].map(([key, lines]) => ({ key, lines, provision }));
}
