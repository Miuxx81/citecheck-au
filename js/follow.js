// Decides whether a claim follows a provision's own words, in the provision's own order.
//
// Sharing words is not enough: "the members must call a meeting for the directors" shares
// every word with a section that says the reverse. So a claim follows the text only when
// its words line up with one sentence of it, left to right, with nothing added, and with
// nothing left out that could change the meaning. Anything else goes to a person.
import { once } from "./once.js";
import { NUMBER_WORDS, normalise, stem } from "./support.js";

// Words that carry no meaning of their own here.
const FILLER = new Set("a an the of to in on at by for with from as is are was were be been being it its their his her they them he she this that these those which who whom whose such do does did has have had so both also then there following follows namely act's".split(" "));
// Leaving one of these out, or adding one, can turn a rule round.
const CRITICAL = new Set("not no never neither nor unless except only if when where while subject provided otherwise than more less least most maximum minimum without however before after until within later earlier may must every each all any half former latter solely substantially reasonably reasonable".split(" "));
const SAME = { shall: "must", can: "may", percent: "%" };
const JOIN = new Set(["and", "or"]);

const REFERENCE = "(?:sub)?(?:section|paragraph|clause|part|division|schedule|regulation|rule|item)s?\\s";
const WORD = new RegExp(`\\b${REFERENCE}+[0-9(][0-9a-z().-]*|\\$?\\d[\\d,]*(?:\\.\\d+)?(?:\\s*(?:million|billion))?|%|[a-z]+(?:-[a-z]+)*(?:'[a-z]+)?`, "g");

/** Split text into comparable words, each with its place in the text. */
export const tokens = once((text) => {
  const plain = normalise(text.replace(/[\u2012-\u2015]/g, " "))
    .replace(/\b(?:(?:is|are) (?:required|obliged) to|(?:has|have) to)\b/g, (all) => "must".padEnd(all.length)).replace(/\bper cent\b/g, "%".padEnd(8));
  const out = [];
  for (const match of plain.matchAll(WORD)) {
    const word = match[0];
    const add = (key, more) => out.push({ key, word, start: match.index, end: match.index + word.length, ...more });
    const bare = word.replace(/'s$/, "");
    const same = SAME[bare] || bare;
    if (new RegExp(`^${REFERENCE}`).test(word)) add(`ref:${word.replace(/^[a-z]+\s+/, "").replace(/[^0-9a-z]/g, "")}`, { reference: true });
    else if (/^\$?\d/.test(word)) add(`#${Number(word.replace(/[^\d.]/g, "")) * (/billion/.test(word) ? 1e9 : /million/.test(word) ? 1e6 : 1)}`, { number: true });
    else if (NUMBER_WORDS[word]) add(`#${NUMBER_WORDS[word]}`, { number: true });
    else if (word === "cannot") { add("must"); add("not"); }
    else if (!FILLER.has(same)) add(CRITICAL.has(same) || JOIN.has(same) ? same : stem(same));
  }
  // "May not" and "must not" are the same bar.
  out.forEach((token, i) => { if (token.key === "may" && out[i + 1]?.key === "not") token.key = "must"; });
  return out;
});

/** Drop a claim's own pointer to its source: "Section 26WK requires that …". */
const withoutPointer = (claim) => claim.replace(/^\s*(?:under|pursuant to|according to|by|in)?\s*(?:the\s+)?(?:sections?|ss?|sub-?sections?|regulations?|reg|rules?|r|clauses?|cl|schedules?|sch)\s+\d[\w().-]*(?:\s+(?:of|to)\s+the\s+[A-Z][\w\s()]*?(?:Act|Code|Regulations?|Rules?)(?:\s+\d{4})?(?:\s*\(Cth\))?)?\s*(?:requires?|provides?|states?|says?|makes? it clear|means?)?\s*(?:that)?\s*,?\s*/i, "");

const critical = (token) => token.number || token.key === "%" || CRITICAL.has(token.key);

/** The operative sentences of a unit. A sentence can run through its paragraphs. */
export function sentences(lines) {
  const all = [];
  let current = [];
  const close = () => { if (current.length) all.push(current); current = []; };
  for (const line of lines) {
    if (line.kind === "heading" || line.kind === "note" || line.kind === "table" || /^(?:Note|Example)(?: \d+)?:/.test(line.text)) continue;
    let from = 0;
    line.text.split(/(?<=[a-z0-9)’'”"]\.)\s+(?=[A-Z“‘(])/).forEach((text, i) => {
      if (i > 0) close();
      from = line.text.indexOf(text, from);
      const join = text.match(/[;,]?\s*\b(and|or)$/i)?.[1]?.toLowerCase() || null;
      current.push({ line, from, text, label: i === 0 ? line.label : "", depth: line.label ? line.path.length : 0, join, words: tokens(text) });
      if (/\.$/.test(text.trim())) close();
    });
  }
  close();
  return all;
}

const EXTRA = 60;

/** Line the claim's words up with a sentence, left to right, at the least cost. */
function align(claim, flat, heading) {
  const cost = flat.map((token) => (critical(token) ? 12 : token.aside ? 0.1 : JOIN.has(token.key) ? 0.4 : 1));
  const before = [0];
  for (const value of cost) before.push(before.at(-1) + value);
  // best[j]: the cheapest way to have placed the claim so far, last word matched at j - 1.
  let best = Array(flat.length + 1).fill(Infinity);
  best[0] = 0;
  const back = [];
  for (const word of claim) {
    const next = Array(flat.length + 1).fill(Infinity);
    const from = Array(flat.length + 1).fill(null);
    let cheapest = Infinity;
    let where = -1;
    for (let j = 0; j <= flat.length; j++) {
      // Leave this claim word unmatched.
      const skip = best[j] + (j === 0 && heading.has(word.key) && !critical(word) ? 3 : EXTRA);
      if (skip < next[j]) { next[j] = skip; from[j] = { j, matched: false }; }
      if (j > 0 && flat[j - 1].key === word.key && cheapest + before[j - 1] < next[j]) {
        next[j] = cheapest + before[j - 1];
        from[j] = { j: where, matched: true };
      }
      // Words skipped before the first match cost little: the claim may start midway.
      const value = best[j] - (j === 0 ? 0 : before[j]);
      const open = j === 0 ? best[0] : value;
      // Of two equal places, take the later: it is nearer to the next word.
      if (open <= cheapest) { cheapest = open; where = j; }
    }
    best = next;
    back.push(from);
  }
  let j = best.indexOf(Math.min(...best));
  const total = best[j];
  const places = Array(claim.length).fill(null);
  for (let i = claim.length - 1; i >= 0; i--) {
    const step = back[i][j];
    if (step.matched) places[i] = j - 1;
    j = step.j;
  }
  return { places, total };
}

/**
 * Test a claim against located text.
 *
 * :param claim: The claim, quotation marks included or not.
 * :param groups: Lists of lines, one list per subsection.
 * :param heading: The section's heading. A claim may use its words to name the subject.
 * :param quoted: True when the claim quotes the provision. Then plain words may be left out,
 *   but not words that could change the meaning.
 * :return: {follows, extra, left, order, pairs, gaps}. left holds the provision's words that the
 *   claim leaves out and should not. pairs are runs of words found in both, as {claim: [from, to],
 *   line, law: [from, to]}. gaps are the claim's words that the provision does not have.
 */
export function follow(claim, groups, heading = "", quoted = false) {
  const bare = withoutPointer(claim);
  const words = tokens(bare);
  const at = (token) => [token.start + claim.length - bare.length, token.end + claim.length - bare.length];
  const named = new Set(tokens(heading).map((token) => token.key));
  const none = { follows: false, extra: [], left: [], order: false, pairs: [], gaps: [] };
  if (words.length < 3) return { ...none, short: true };
  let chosen = null;
  for (const lines of groups) {
    for (const pieces of sentences(lines)) {
      const flat = pieces.flatMap((piece, index) => piece.words.map((token) => ({ ...token, piece: index, aside: inBrackets(piece.text, token.start) })));
      if (!flat.length) continue;
      const { places, total } = align(words, flat, named);
      if (!chosen || total < chosen.total) chosen = { places, total, flat, pieces };
    }
  }
  if (!chosen || chosen.places.every((place) => place === null)) return { ...none, extra: words.map((token) => token.word), gaps: words.map((token) => ({ word: token.word, claim: at(token) })) };
  const { places, flat, pieces } = chosen;
  const pairs = [];
  places.forEach((place, i) => {
    if (place === null || (JOIN.has(words[i].key) && places[i - 1] !== place - 1)) return;
    const { line, from } = pieces[flat[place].piece];
    const last = pairs.at(-1);
    // Words that stand side by side in both texts make one run.
    if (last && last.i === i - 1 && last.place === place - 1 && last.line === line) { last.claim[1] = at(words[i])[1]; last.law[1] = from + flat[place].end; Object.assign(last, { i, place }); } else pairs.push({ i, place, line, claim: at(words[i]), law: [from + flat[place].start, from + flat[place].end] });
  });
  const keys = new Set(groups.flatMap((lines) => sentences(lines)).flat().flatMap((piece) => piece.words.map((token) => token.key)));
  const begins = places.findIndex((place) => place !== null);
  const extra = [];
  const gaps = [];
  // Same words, but in another order or in another rule of the same provision.
  let order = false;
  words.forEach((token, i) => {
    if (places[i] !== null) return;
    // The claim may open by naming its subject in the heading's words.
    if (i < begins && named.has(token.key) && !critical(token)) return;
    if (keys.has(token.key) && !JOIN.has(token.key)) order = true;
    else {
      extra.push(token.word);
      if (!named.has(token.key)) gaps.push({ word: token.word, claim: at(token) });
    }
  });
  const left = leftOut(places.filter((place) => place !== null), flat, pieces, quoted);
  // A word that only the heading has still counts as added, but it is not "not there".
  const follows = !extra.length && !order && !left.length;
  return { follows, extra, absent: gaps.map((gap) => gap.word), left: [...new Set(left)], order, pairs, gaps };
}

/** Where the bracket around a place in the text opens, counted from 1, or 0 when there is none. */
function inBrackets(text, at) {
  const before = text.slice(0, at);
  const open = before.lastIndexOf("(");
  return open > before.lastIndexOf(")") ? open + 1 : 0;
}

/** The parts of the sentence that the claim skips, kept only when skipping them matters. */
function leftOut(places, flat, pieces, quoted) {
  const used = new Set(places);
  // A bracket is an aside only when the claim leaves all of it out.
  const opened = new Set(flat.filter((token, at) => token.aside && used.has(at)).map((token) => `${token.piece}:${token.aside}`));
  flat.forEach((token) => { if (opened.has(`${token.piece}:${token.aside}`)) token.aside = 0; });
  // Sharing only an "and" with a paragraph is not using it.
  const touched = new Set(places.filter((place) => !JOIN.has(flat[place].key)).map((place) => flat[place].piece));
  const left = [];
  const report = (piece, tokensOut) => {
    if (!tokensOut.length) return;
    left.push(pieces[piece].text.slice(tokensOut[0].start, tokensOut.at(-1).end).replace(/\s+/g, " ").trim());
  };
  const lowest = Math.min(...touched);
  const highest = Math.max(...touched);
  pieces.forEach((piece, index) => {
    const mine = flat.map((token, at) => ({ ...token, at })).filter((token) => token.piece === index);
    if (!mine.length) return;
    if (!touched.has(index)) {
      if (!piece.label) report(index, mine);
      else if (quoted) { if (index > lowest && index < highest && mine.some(critical)) report(index, mine); }
      else if (!mayLeave(pieces, index, touched)) report(index, mine);
      return;
    }
    let run = [];
    const flush = (atEnd) => {
      if (run.length && !harmless(run, pieces, index, mine, atEnd, quoted)) report(index, run);
      run = [];
    };
    for (const token of mine) {
      if (used.has(token.at)) flush(false);
      else run.push(token);
    }
    flush(true);
  });
  return left;
}

/** The paragraphs of the list that a paragraph is in, from first to last, with all they hold. */
function listOf(pieces, index) {
  const { depth } = pieces[index];
  let first = index;
  let last = index;
  // A line at a lesser depth ends the list.
  while (first > 0 && pieces[first - 1].depth >= depth) first -= 1;
  while (last + 1 < pieces.length && pieces[last + 1].depth >= depth) last += 1;
  return { first, last };
}

/** How a paragraph is joined to its neighbours: by its own "and" or "or", or the nearest one's. */
function joinOf(pieces, index) {
  const { first, last } = listOf(pieces, index);
  const { depth } = pieces[index];
  for (let i = index; i <= last; i++) if (pieces[i].depth === depth && pieces[i].join) return pieces[i].join;
  for (let i = index - 1; i >= first; i--) if (pieces[i].depth === depth && pieces[i].join) return pieces[i].join;
  // "Any of the following matters:" joins its list without the word.
  return /\b(?:any|one) (?:one )?(?:or more )?of the following\b[^.;]*:\s*$/i.test(pieces[first - 1]?.text || "") ? "or" : null;
}

/** The words a paragraph hangs from: every line above it at a lesser depth. */
function aboveOf(pieces, index) {
  const above = [];
  let { depth } = pieces[index];
  for (let i = index - 1; i >= 0 && depth > 0; i--) if (pieces[i].depth < depth) { above.unshift(pieces[i]); depth = pieces[i].depth; }
  return above;
}

/** May a claim leave out this whole paragraph? */
function mayLeave(pieces, index, touched) {
  const { first, last } = listOf(pieces, index);
  for (let i = first; i <= last; i++) if (touched.has(i)) return mayDrop(joinOf(pieces, index), aboveOf(pieces, index));
  // Its whole list is left out, so what counts is the paragraph that holds the list.
  const parent = first - 1;
  return parent >= 0 && Boolean(pieces[parent].label) && pieces[parent].depth > 1 && !touched.has(parent) && mayLeave(pieces, parent, touched);
}

/**
 * May a claim drop one paragraph of a list?
 *
 * "And" joins either duties, each of which stands alone, or conditions, which do not. "Or"
 * joins alternatives. One of them alone is a fair statement of a bar or a power, but not of a
 * duty, which can be met another way, nor of a definition.
 */
function mayDrop(join, above) {
  const tail = above.at(-1)?.text || "";
  const words = above.flatMap((piece) => piece.words);
  if (join === "or") return governs(words) === "open" || /\b(?:who|that|which|whom)\s*:?\s*$/i.test(tail);
  const conditional = words.some((token) => CONDITION.has(token.key)) || /\b(?:who|that|which|whom|whose)\s*:?\s*$/i.test(tail);
  return !conditional && governs(words) === "duty";
}

const CONDITION = new Set(["if", "when", "where", "while", "unless", "except", "only"]);
const OPENS = /^(?:not|no|never|may|if|when|where|unlawful.*|offen[cs].*)$/;

/** What the last word of force before a point does: "duty", "open" (a bar, a power or a condition), or null. */
function governs(words) {
  for (let i = words.length - 1; i >= 0; i--) {
    if (words[i].key === "must") return words[i + 1]?.key === "not" ? "open" : "duty";
    if (words[i].key === "unless" || words[i].key === "except") return "duty";
    if (OPENS.test(words[i].key)) return "open";
  }
  return null;
}

/** Skipped words that cannot change the meaning: one of several alternatives, or a bracketed aside. */
function harmless(run, pieces, index, all, atEnd, quoted) {
  // A bracket can hold the exception: "(other than a casual employee)".
  if (run.some(critical)) return false;
  const core = run.filter((token) => !token.aside);
  if (!core.length || core.every((token) => JOIN.has(token.key))) return true;
  if (quoted) return true;
  // "Fair and reasonable" is not "fair", so only alternatives can go: ", or other officer",
  // "dramatic, musical or".
  if (core.some((token) => token.key === "and")) return false;
  const or = core.findIndex((token) => token.key === "or");
  if (or < 0) return false;
  const text = pieces[index].text.slice(run[0].start, run.at(-1).end);
  // In the middle, only a plain run of items: "literary[, dramatic, musical or artistic] work".
  const listed = or === 0 ? core.length <= 9 : or === core.length - 1 ? !atEnd && core.length <= 9 : !atEnd && /,\s*$/.test(pieces[index].text.slice(0, run[0].start)) && /^[\w-]+(?:\s*,\s*[\w-]+)*,?\s+or\s+[\w-]+$/.test(text);
  if (!listed) return false;
  const before = [...aboveOf(pieces, index).flatMap((piece) => piece.words), ...all.filter((token) => token.at < run[0].at)];
  const force = governs(before);
  if (force) return force === "open";
  // Nothing of force yet: the list names who the rule is about, if the force comes later.
  return all.some((token) => token.at > run.at(-1).at && (token.key === "must" || OPENS.test(token.key)));
}
