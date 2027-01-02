// Compares a proposition with the provision it cites. This is a comparison of wording, not legal
// reasoning, and it under-claims: what it is unsure of goes to a person.
import { once } from "./once.js";
import { follow } from "./follow.js";
import { related, shared } from "./related.js";
import { namesake, trail, units, wordFor } from "./statute.js";

export const VERDICTS = {
  direct: { code: "direct", label: "Directly supported", meaning: "The proposition follows the wording of the provision." },
  inferred: { code: "inferred", label: "Inferred", meaning: "The citation exists. The proposition is general or in your own words: check that it means the same as the provision." },
  no_basis: { code: "no_basis", label: "No basis found", meaning: "The law or pinpoint does not exist, or the provision does not say this." },
  unverifiable: { code: "unverifiable", label: "Cannot verify", meaning: "The source could not be read. No finding is made." },
};
const RANK = ["no_basis", "inferred", "direct"];

const STOP = new Set(("a an the of to in on at by for with from as and or if is are was were be been being it its this that these those there their they he she his her them which who whom whose what when where how than then so such any all each every some no not nor only also into onto within out up about over under after before between during through per via do does did done has have had having will would should could must shall may might can cannot being other others another same own "
  + "section sections subsection subsections paragraph paragraphs part parts act acts law laws provision provisions regulation regulations clause clauses schedule cth commonwealth states state stated provides provide provided says say said requires require required obliged obligation obligations duty duties mandatory permits permitted allows allowed prohibits prohibited entitled according pursuant accordance").split(/\s+/));

const SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
export const NUMBER_WORDS = { ...SMALL, ...TENS };
for (const [tens, value] of Object.entries(TENS)) {
  for (const [unit, small] of Object.entries(SMALL)) if (small < 10) NUMBER_WORDS[`${tens}-${unit}`] = value + small;
}
const MEASURE = "business days?|working days?|calendar days?|hours?|days?|weeks?|months?|years?|penalty units?|per cent|percent|%|members?|employees?|persons?|senators?|judges?|justices?|times";
// "Treble damages" and "twice the value" are figures too.
const MULTIPLES = [[/\b(?:twice|doubled?(?= (?:the|damages|compensation|amount|value|penalt\w+)\b))/g, "2 times"], [/\b(?:thrice|(?:trebled?|tripled?)(?= (?:the|damages|compensation|amount|value|penalt\w+)\b))/g, "3 times"]];

// Read with their number, not as words.
const COUNTED = /^(hours?|days?|weeks?|months?|years?|million|billion|percent)$/;

export function normalise(text) {
  return String(text).toLowerCase()
    .replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"').replace(/[‐‑‒–—−]/g, "-").replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ").trim();
}

// Word families a suffix rule cannot join.
const FAMILY = { acquisition: "acquir", acquisitions: "acquir", contravention: "contraven", contraventions: "contraven", decision: "decid", decisions: "decid", receipt: "receiv", resolution: "resolv", revocation: "revok", application: "apply", applications: "apply", compliance: "comply", deception: "deceiv", deceptive: "deceiv", description: "describ", descriptions: "describ", exemption: "exempt", exemptions: "exempt", disposal: "dispos", failure: "fail", belief: "believ", believes: "believ", taxation: "tax", taxes: "tax", taxing: "tax" };

/** A light stem, so "notifies", "notified" and "notification" count as one word. */
export const stem = once((word) => {
  let w = word.toLowerCase().replace(/'s$|'$/, "");
  if (FAMILY[w]) return FAMILY[w];
  if (w.length <= 3) return w;
  w = w.replace(/ifications?$/, "ify").replace(/ies$/, "y").replace(/(ied)$/, "y");
  if (/(ss|us|is)$/.test(w)) return w;
  w = w.replace(/(sses)$/, "ss").replace(/s$/, "");
  for (const end of ["ement", "ation", "ition", "ing", "ion", "ure", "ed", "ly", "al"]) {
    if (w.endsWith(end) && w.length - end.length >= 4) { w = w.slice(0, -end.length); break; }
  }
  return w.replace(/e$/, "").replace(/(.)\1$/, "$1");
});

const words = (text) => normalise(text).match(/[a-z][a-z'-]*[a-z]|[a-z]/g) || [];

export const contentTerms = once((text) => {
  const terms = new Map();
  for (const word of words(text)) {
    for (const part of word.split("-")) {
      const bare = part.replace(/'s$/, "");
      if (bare.length < 2 || STOP.has(bare) || NUMBER_WORDS[bare] || COUNTED.test(bare)) continue;
      const key = stem(bare);
      if (key.length > 1 && !terms.has(key)) terms.set(key, bare);
    }
  }
  return terms;
});

/** Take out quoted passages. AGLC uses single quotation marks; both kinds are read. */
export function readQuotes(claim) {
  const text = String(claim).replace(/[‘’]/g, (mark) => (mark === "‘" ? "\u0001" : "’"));
  const quotes = [];
  const rest = text
    .replace(/[“"]([^“”"]{3,600})[”"]/g, (_all, quote) => { quotes.push(quote); return " "; })
    .replace(/\u0001([\s\S]{3,600}?)’(?![a-z])/g, (_all, quote) => { quotes.push(quote); return " "; })
    .replace(/(^|[\s(])'([^']{3,600}?(?:'(?=[a-z])[^']*?)*)'(?=$|[\s.,;:)])/g, (_all, before, quote) => { quotes.push(quote); return `${before} `; });
  return { quotes: quotes.map((quote) => quote.replace(/\u0001/g, "‘").trim()).filter((quote) => words(quote).length >= 2), rest: rest.replace(/\u0001/g, "‘") };
}

const flat = (text) => normalise(text).replace(/\([0-9a-z]{1,5}\.?\)/g, " ").replace(/[^a-z0-9$%]+/g, " ").replace(/\s+/g, " ").trim();

/** True when the quoted words appear in the text, in order. Reads "…" and "[a]lterations". */
export function quoteAppears(quote, text) {
  const target = ` ${flat(text)} `;
  let from = 0;
  for (const piece of quote.split(/\s*(?:\.\s?\.\s?\.|…)\s*/)) {
    // "[E]ntity" stands for one changed letter; "[the entity]" is the writer's own word.
    const marked = piece.replace(/\[[A-Za-z]\]/g, "\u0002").replace(/\[[^\]]*\]/g, "\u0003");
    const pattern = marked.split(/([\u0002\u0003])/).map((part) => {
      if (part === "\u0002") return "[a-z]";
      if (part === "\u0003") return "(?: [a-z0-9]+){0,6}? ?";
      const cleaned = flat(part);
      const lead = /^[^A-Za-z0-9$]/.test(part) ? " ?" : "";
      const tail = /[^A-Za-z0-9%]$/.test(part) ? " ?" : "";
      return cleaned ? lead + cleaned.replace(/[$%]/g, "\\$&") + tail : " ?";
    }).join("");
    if (!pattern.replace(/ \?/g, "").trim()) continue;
    const found = target.slice(from).match(new RegExp(`(?<=[^a-z0-9])${pattern}(?=[^a-z0-9])`));
    if (!found) return false;
    from += found.index + found[0].length;
  }
  return true;
}

/** Amounts and periods that a claim states: "72 hours", "$50 million", "thirty days". */
export function readNumbers(text) {
  const source = MULTIPLES.reduce((all, [pattern, figure]) => all.replace(pattern, figure), normalise(text))
    .replace(/\b(?:ss?|sections?|sub-?s(?:ections?)?|pts?|parts?|divs?|divisions?|sch|schedules?|cls?|clauses?|regs?|regulations?|rr?|rules?|arts?|articles?|chapters?|principles?|apps?|items?|paragraphs?|no\.?)\s*\d+[a-z]*(?:\([0-9a-z]+\))*(?:\s*(?:-|,|and|or|to)\s*\d+[a-z]*(?:\([0-9a-z]+\))*)*/g, " ")
    .replace(/\b(?:act|regulations?|rules?|code)\s+(?:18|19|20)\d\d\b/g, " ");
  const found = [];
  const pattern = new RegExp(`(\\$)?\\s?(\\d[\\d,]*(?:\\.\\d+)?)\\s*(million|billion)?\\s*(${MEASURE})?`, "g");
  for (const match of source.matchAll(pattern)) {
    let value = Number(match[2].replace(/,/g, ""));
    if (match[3]) value *= match[3] === "million" ? 1e6 : 1e9;
    found.push({ value, money: Boolean(match[1]), unit: unitOf(match[4]), text: match[0].trim() });
  }
  const spelled = new RegExp(`\\b(${Object.keys(NUMBER_WORDS).sort((a, b) => b.length - a.length).join("|")})\\s+(${MEASURE})(?![a-z])`, "g");
  for (const match of source.matchAll(spelled)) found.push({ value: NUMBER_WORDS[match[1]], money: false, unit: unitOf(match[2]), text: match[0] });
  return found;
}
const unitOf = (word) => (word ? word.replace(/percent|%/, "per cent").replace(/s$/, "") : null);

const FORBIDS = /\b(must not|may not|cannot|can not|shall not|prohibit\w*|not permitted|not allowed|forbidden|unlawful|illegal|commits an offence|contravenes?|is an offence)\b/;
const OBLIGES = /\b(must(?! not\b)|shall(?! not\b)|is required to|are required to|required to|requires?|obliged|obligation|duty|mandatory|has to|have to|needs? to)\b/;
const PERMITS = /\b(may(?! not\b)|can(?! not\b)|is permitted|are permitted|is allowed|discretion|entitled|is able to)\b/;
const TIMING = /\b(as soon as (?:is )?(?:reasonably )?practicable(?: after [^,.;]{1,80})?|immediately(?! (?:before|after)\b)|promptly|forthwith|without delay|within [^,.;]{1,60}|before the end of [^,.;]{1,60}|not later than [^,.;]{1,60})/;

// "Is not required to" sets a person free. It says neither "must" nor "must not".
const FREES = /\b(?:(?:is|are|was|were) not (?:required|obliged|bound)|need not|not (?:required|obliged))\b(?: by [^,.;]{1,40}?)?(?: to\b)?/g;
// "May restrain unlawful conduct" forbids nothing: the word describes what is acted on.
const ACTED_ON = /\b(?:may|can|must|shall|power to|powers to)(?! not\b)[^.;]{1,90}?\b(?:unlawful|illegal|prohibited|contravenes?)\b/g;
const forceOf = (text, claim = false) => {
  const given = normalise(text);
  const plain = given.replace(FREES, " ");
  return { forbids: FORBIDS.test(claim ? plain.replace(ACTED_ON, (all) => all.replace(/\w+$/, "")) : plain), obliges: OBLIGES.test(plain), permits: PERMITS.test(plain), frees: plain !== given };
};

const TIME = /hour|day|week|month|year/;
const DENIES = /\b(?:does|do) not (?:\w+ )?(?:impose|contain|set|fix|specify|prescribe|mention|include|state|provide|refer)\b|\bcontains? no\b|\bthere (?:is|are) no\b/i;

const hasForce = (text) => Object.values(forceOf(text)).some(Boolean);

const textOf = (lines) => lines.filter((line) => line.kind !== "heading").map((line) => line.text).join(" ");
const clip = (text, most = 110) => (text.length > most ? `${text.slice(0, most - 3)}…` : text);
const listed = (words, most) => words.slice(0, most).map((word) => `“${clip(word)}”`).join(", ");

/** Every rule of the Act with its words, made once. rare() weighs a word by how seldom the Act uses it. */
const GUIDE = /^(?:(?:A )?guide to|List of|Table of|(?:Simplified )?outline of|Overview of|What this (?:Part|Division|Chapter) is about)/i;
const INDEXES = new WeakMap();
export function indexOf(act) {
  if (!INDEXES.has(act)) {
    const seen = new Map();
    // Notes, guides and outlines explain the law. They are no rule to cite.
    const rules = act.provisions.filter(({ covering, heading, at }) => !covering && ![heading, ...Object.values(at).map((place) => place?.title)].some((title) => GUIDE.test(title || ""))).flatMap(units).map((unit) => { const text = textOf(unit.lines.filter((line) => line.kind !== "note" && !/^Note(?: \d+)?:/.test(line.text))); return { ...unit, text, terms: contentTerms(text) }; });
    for (const { terms } of rules) for (const term of terms.keys()) seen.set(term, (seen.get(term) || 0) + 1);
    INDEXES.set(act, { rules, rare: (term) => Math.log(1 + rules.length / (1 + (seen.get(term) || 0))) });
  }
  return INDEXES.get(act);
}

/** The share of the wanted words that are present, with rare words counting for more. */
function overlap(wanted, present, rare) {
  let have = 0;
  let all = 0;
  for (const term of wanted.keys()) {
    all += rare(term);
    if (present.has(term)) have += rare(term);
  }
  return all ? have / all : 0;
}

/** Group lines into rules: one for each subsection or definition, and one for a section without them. */
function rulesOf(lines) {
  const rules = new Map();
  for (const line of lines) {
    const key = line.definition ? `def:${line.definition}` : /^\d/.test(line.path[0] || "") ? line.path[0] : "";
    if (!rules.has(key)) rules.set(key, []);
    rules.get(key).push(line);
  }
  return [...rules.values()];
}

/** What stops a proposition from following the text. Figures, "must" and "may" have their own checks. */
function explain({ extra, absent = extra, order, left }, marks = []) {
  const others = marks.filter((mark) => mark.kind === "other");
  const added = [...new Set(absent)].filter((word) => !/^[$\d]/.test(word) && !COUNTED.test(word) && !FORCE_WORD.test(word) && !others.some((mark) => mark.word === word));
  const gone = left.filter((words) => !FORCE_WORD.test(words));
  return [
    added.length ? `Not in the provision: ${listed(added, 6)}.` : absent.length < extra.length ? "Some words appear only in the section heading." : "",
    ...others.map((mark) => `Paraphrase: “${mark.word}” for “${mark.line.text.slice(...mark.law)}”.`),
    order ? "Same words, different order or rule. Check who must act and which figure applies." : "",
    gone.length ? `Omitted: ${listed(gone, 3)}.` : "",
  ].filter(Boolean);
}
const FORCE_WORD = /^(?:must|shall|may)$/i;

/** "Must", "must not" and "may" are different law. */
function compareForce(says, law, condition) {
  if (says.frees && !says.obliges) return law.obliges && !law.frees && !law.permits ? ["no_basis", "The proposition says “not required”. The provision says “must”."] : null;
  if (says.forbids && !law.forbids) return law.permits && !law.obliges ? ["no_basis", "The proposition states a prohibition. The provision is permissive."] : ["inferred", "The proposition states a prohibition. The provision does not."];
  if (says.obliges && !law.obliges) return !law.forbids && law.permits && !condition ? ["no_basis", "The proposition says “must”. The provision says “may”."] : ["inferred", "The proposition states an obligation. The provision is not expressed as one."];
  if (says.permits && !says.obliges && !law.permits && (law.obliges || law.forbids)) return ["inferred", "The proposition says “may”. The provision is mandatory."];
  return null;
}

/**
 * Compare a proposition with located text.
 *
 * :param located: A "found" result from statute.locate().
 * :return: {verdict, basis, reasons, review, omitted, marks, elsewhere}. omitted holds the
 *   provision's words left out. marks say which words stand in both texts.
 */
export function assess(written, located, act) {
  let claim = written.replace(/\s+/g, " ").trim();
  // A term in quotation marks that is the heading of the section is its name, not a passage from it.
  for (const quote of readQuotes(claim).quotes) if (!quoteAppears(quote, textOf(located.lines)) && quoteAppears(quote, located.heading || "")) claim = claim.replace(new RegExp(`[“"‘'](${quote.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})[”"’']`), " $1 ");
  if ((claim.match(/[^\x00-\u024f\u2000-\u20cf]/g) || []).length > (claim.match(/[A-Za-z]{2,}/g) || []).length) return { verdict: "unverifiable", basis: "another language", reasons: ["The proposition is not in English. Enter it in English to compare it."], review: ["Read the provision and decide."], omitted: [], marks: [], elsewhere: [] };
  const { rare } = indexOf(act);
  const lines = located.lines.filter((line) => line.kind !== "heading");
  const text = textOf(lines);
  const { quotes, rest } = readQuotes(claim);
  const own = quotes.length ? rest : claim;
  const denied = own.split(/[,;:]|\b(?:but|and|although|though)\b/).filter((part) => DENIES.test(part)).join(" ; ");
  const terms = contentTerms(own);
  if (!quotes.length && !terms.size) return { verdict: "unverifiable", basis: "nothing to compare", reasons: ["The proposition has no words that can be compared with the provision."], review: ["Read the provision and decide."], omitted: [], marks: [], elsewhere: [] };
  const provisions = located.provisions || [located.provision];
  const groups = provisions.flatMap(({ number }) => rulesOf(lines.filter((line) => !line.section || line.section === number)));
  const path = follow(claim, groups, located.heading || "", quotes.length > 0);
  const marks = markUp(path, lines);
  path.left = withoutCounterparts(path.left, marks);
  const share = overlap(terms, contentTerms(`${located.heading || ""} ${text}`), rare);
  const findings = [];
  let better = null;
  const find = (verdict, basis, ...reasons) => findings.push({ verdict, basis, reasons });

  // Every amount and period must be in the text, and every quotation, exactly.
  const has = readNumbers(text);
  const figures = readNumbers(own).filter((number) => !has.some((item) => item.value === number.value && (!number.unit || !item.unit || item.unit === number.unit)));
  const absent = new Set(readNumbers(denied).map(({ text: figure }) => figure));
  for (const { text: figure, unit, money } of figures.filter((number) => !absent.has(number.text))) {
    const period = TIME.test(unit || "");
    const like = has.filter((item) => (money ? item.money : period ? TIME.test(item.unit || "") : unit && item.unit === unit));
    const timing = period && !like.length ? normalise(text).match(TIMING) : null;
    find("no_basis", "figure missing", `“${figure}” is not in the provision.${timing ? ` It says “${clip(timing[0])}”.` : like.length && like.length < 3 ? ` It says ${like.map((item) => `“${item.text}”`).join(" and ")}.` : ""}`);
  }
  if (denied) find("inferred", "says what is absent", "The proposition says what the provision does not contain. Comparing words cannot show that.");
  const lost = quotes.filter((quote) => !quoteAppears(quote, text));
  for (const quote of lost) find("no_basis", "quotation missing", `Quotation not found in the provision: “${clip(quote)}”.`);
  // "May … if: (a) …": what paragraph (a) asks for is a condition, so "must" is not simply wrong.
  const condition = lines.some((line) => line.opening && /\bif:?$/.test(line.text.trim()));
  const force = compareForce(forceOf(own, true), forceOf(text), condition);
  if (force) find(force[0], "different force", force[1]);

  if (quotes.length) {
    if (!lost.length) find("direct", "verbatim", quotes.length === 1 ? "The quotation is exact." : `All ${quotes.length} quotations are exact.`);
    if (!lost.length && terms.size && !path.follows && !path.short) find("inferred", "quotation only", "Only the quoted words are confirmed.", ...explain(path, marks));
  } else if (path.follows) find("direct", "close wording", "Follows the wording of the provision. No condition, exception or figure is omitted.");
  else if (share >= 0.4) {
    const why = explain(path, marks);
    find("inferred", marks.some((mark) => mark.kind === "none") ? "words added" : path.order ? "order differs" : path.left.length ? "words left out" : path.extra.length ? "own words" : "partial wording", ...(why.length || findings.length ? why : [terms.size >= 3 ? "Related provision. The proposition is not stated in these terms." : "The proposition is too short to compare."]));
  } else {
    // A general proposition has few of the provision's words, and can still be right. It has no
    // basis here when the provision and its headings are about something else, or when another
    // provision plainly says it.
    const around = { headings: `${trail(provisions[0]).slice(0, -1).join(" ")} ${located.heading || ""}`, text: provisions.map((provision) => textOf(provision.lines)).join(" ") };
    better = findElsewhere(act, { claim, terms, quotes: [], share, skip: located.lines });
    const why = explain({ ...path, order: false, left: [] }, marks);
    // The words are in the same section, outside the paragraph cited: the pinpoint is too narrow.
    const whole = better.find((one) => one.strong && located.provisions?.length === 1 && !provisions[0].schedule && one.pin.match(/^s ([^\s(]+)/)?.[1] === String(provisions[0].number));
    if (whole) better = [{ ...whole, strong: false }, ...better.filter((one) => one !== whole).map((one) => ({ ...one, strong: false }))];
    const other = provisions.length === 1 && namesake(act, provisions[0]);
    if (other && shared(own, other.heading) > shared(own, provisions[0].heading) && shared(own, `${trail(other).join(" ")} ${textOf(other.lines)}`) > shared(own, `${around.headings} ${around.text}`)) {
      const pin = `sch ${other.schedule} s ${other.number}`;
      better = [better.find((one) => one.pin.startsWith(pin)) || { strong: true, pin, heading: other.heading, exact: false, text: clip(other.lines.map((line) => `${line.label ? `${line.label} ` : ""}${line.text}`).join(" "), 420) }, ...better.filter((one) => !one.pin.startsWith(pin))].map((one, i) => (i ? one : { ...one, strong: true }));
    }
    if (better.some((one) => one.strong) || !related(own, around)) find("no_basis", "different topic", "The provision has few words in common with the proposition.", ...why);
    else if (whole) find("inferred", "pinpoint too narrow", `The words are in ${whole.pin}. Check the pinpoint.`);
    else find("inferred", "few words in common", ...why);
  }

  // Another subsection in the same citation can cut this one down.
  const limit = groups.length > 1 && groups.map((rule) => normalise(textOf(rule))).find((other) => /^however\b|\b(?:does|do) not apply\b/.test(other));
  if (findings.every((item) => item.verdict === "direct")) {
    if (limit) find("inferred", "limited elsewhere", `Qualified by another subsection: “${clip(limit)}”.`);
    if (located.wide) find("inferred", "too broad", "The pinpoint is too broad to identify the section relied on.");
  }

  findings.sort((a, b) => RANK.indexOf(a.verdict) - RANK.indexOf(b.verdict));
  const { verdict, basis } = findings[0];
  const elsewhere = verdict === "direct" ? [] : better || findElsewhere(act, { claim, quotes: lost, terms, share, skip: located.lines });
  const review = { inferred: ["Read the provision and decide."], direct: basis === "close wording" ? ["Wording matched. Meaning is not assessed."] : [], no_basis: [elsewhere.length ? "Check the suggested provision." : "Read the provision: it may use other words for the same thing."] }[verdict];
  return { verdict, basis, reasons: findings.filter((item) => item.verdict !== "direct" || verdict === "direct" || item.basis === "verbatim").flatMap((item) => item.reasons), review, omitted: path.left, marks, elsewhere };
}

/** Where both texts agree ("same"), use other words of the same force ("other"), or the provision has nothing ("none"). */
function markUp({ pairs, gaps }, lines) {
  const marks = pairs.map(({ claim, line, law }) => ({ kind: "same", claim, line, law }));
  for (const { word, claim } of gaps) {
    const force = [FORBIDS, OBLIGES, PERMITS].find((pattern) => pattern.test(word));
    const line = force && lines.find((one) => one.kind !== "note" && force.test(one.text));
    const at = line?.text.match(force);
    marks.push(at ? { kind: at[0].toLowerCase() === word.toLowerCase() ? "same" : "other", word, claim, line, law: [at.index, at.index + at[0].length] } : { kind: "none", claim });
  }
  return marks.sort((a, b) => a.claim[0] - b.claim[0]);
}

/** Take out of the omissions what the proposition says in another word: "prohibited" for "must not". */
function withoutCounterparts(left, marks) {
  const said = marks.filter((mark) => mark.word && mark.line);
  return left.flatMap((phrase) => {
    const mark = said.find(({ line, law }) => { const at = line.text.indexOf(phrase); return at >= 0 && at <= law[0] && at + phrase.length >= law[1]; });
    if (!mark) return [phrase];
    const at = mark.line.text.indexOf(phrase);
    return [phrase.slice(0, mark.law[0] - at), phrase.slice(mark.law[1] - at)].map((part) => part.replace(/^[\s,;:]+|[\s,;:]+$/g, "")).filter((part) => contentTerms(part).size);
  });
}

/** The provisions closest to a proposition, when its citation gives nothing to compare it with. */
export function closest(claim, act) {
  const { quotes, rest } = readQuotes(claim);
  return findElsewhere(act, { claim, quotes, terms: contentTerms(quotes.length ? rest : claim) });
}

/** Look through the Act for a provision that fits better than the one cited. */
function findElsewhere(act, { claim, quotes, terms, share = 0, skip = [] }) {
  const { rules, rare } = indexOf(act);
  const shown = new Set(skip.filter((line) => !line.opening).map((line) => `${line.label}${line.text}`));
  const numbers = readNumbers(claim);
  const states = hasForce(claim);
  const found = [];
  for (const rule of rules) {
    if (quotes.length) { if (quotes.every((quote) => quoteAppears(quote, textOf(rule.lines)))) found.push({ rule, score: 2 }); continue; }
    if (terms.size < 3) break;
    const fit = overlap(terms, rule.terms, rare);
    if (fit < 0.6 || rule.lines.every((line) => shown.has(`${line.label}${line.text}`))) continue;
    const here = numbers.length ? readNumbers(rule.text) : [];
    // A definition or a list says nothing of what someone must or may do.
    const same = numbers.filter((n) => here.some((item) => item.value === n.value)).length;
    const score = fit * (states && !hasForce(rule.text) && !same ? 0.8 : 1) * (numbers.length ? 0.7 + 0.3 * (same / numbers.length) : 1);
    if (score >= 0.6 && score >= share + 0.15) found.push({ rule, score });
  }
  // A provision whose words the proposition follows comes first. Of two equal fits, the shorter wins.
  const order = (a, b) => b.score - a.score || a.rule.text.length - b.rule.text.length;
  for (const item of found.sort(order).slice(0, 12)) if (follow(claim, rulesOf(item.rule.lines), item.rule.provision.heading).follows) item.score += 1;
  // strong: it says the same, or nearly all of a proposition of some length.
  const strong = ({ score }) => score > 1 || (terms.size >= 5 && score >= 0.75);
  return found.sort(order).filter((item) => strong(item) || shared(claim, item.rule.provision.heading)).slice(0, 3).map(({ rule, score }) => ({
    strong: strong({ score }),
    pin: pinOf(rule), heading: rule.provision.heading, exact: quotes.length > 0,
    text: clip(rule.lines.map((line) => `${line.label ? `${line.label} ` : ""}${line.text}`).join(" "), 420),
  }));
}

function pinOf({ provision, key, lines }) {
  const word = { Clause: "cl", Rule: "r", Regulation: "reg" }[wordFor(provision)] || "s";
  const lead = `${provision.schedule ? `sch ${provision.schedule} ` : ""}${word} `;
  if (key.startsWith("def:")) return `${lead}${provision.number}${lines[0].path[0] ? `(${lines[0].path[0]})` : ""} (definition of ‘${key.slice(4)}’)`;
  return /^\d+[A-Z]?\.\d/.test(key) ? lead + key : `${lead}${provision.number}${key ? `(${key})` : ""}`;
}
