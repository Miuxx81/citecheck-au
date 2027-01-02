// Compares a claim with the provision it cites and gives one of four verdicts.
//
// This is a text comparison, not legal reasoning, and it is built to under-claim: it says
// "directly supported" only when the provision's own words carry the claim, and sends
// everything it is unsure about to a person.

import { follow } from "./follow.js";

export const VERDICTS = {
  direct: { code: "direct", label: "Directly supported", meaning: "The provision's own words say this." },
  inferred: { code: "inferred", label: "Inferred", meaning: "Not confirmed. The provision is on this topic, but the claim differs from its words in ways that can change the meaning. See the reasons." },
  no_basis: { code: "no_basis", label: "No basis found", meaning: "The cited provision does not exist, or its words do not say this." },
  unverifiable: { code: "unverifiable", label: "Cannot verify", meaning: "This page cannot read the source, so it gives no verdict on it." },
};
const RANK = { no_basis: 0, inferred: 1, direct: 2 };
const lower = (a, b) => (RANK[a] <= RANK[b] ? a : b);

const STOP = new Set(("a an the of to in on at by for with from as and or if is are was were be been being it its this that these those there their they he she his her them which who whom whose what when where how than then so such any all each every some no not nor only also into onto within out up about over under after before between during through per via do does did done has have had having will would should could must shall may might can cannot being other others another same own "
  + "section sections subsection subsections paragraph paragraphs part parts act acts law laws provision provisions regulation regulations clause clauses schedule cth commonwealth states state stated provides provide provided says say said requires require required obliged obligation obligations duty duties mandatory permits permitted allows allowed prohibits prohibited entitled according pursuant accordance").split(/\s+/));

const UNITS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
export const NUMBER_WORDS = { ...UNITS, ...TENS };
for (const [tens, value] of Object.entries(TENS)) {
  for (const [unit, small] of Object.entries(UNITS)) if (small < 10) NUMBER_WORDS[`${tens}-${unit}`] = value + small;
}
const MEASURE = "business days?|working days?|calendar days?|hours?|days?|weeks?|months?|years?|penalty units?|per cent|percent|%|members?|employees?|persons?|senators?|judges?|justices?";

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
export function stem(word) {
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
}

const words = (text) => normalise(text).match(/[a-z][a-z'-]*[a-z]|[a-z]/g) || [];

export function contentTerms(text) {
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
}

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
  const source = normalise(text)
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
const OBLIGES = /\b(must(?! not)|shall(?! not)|is required to|are required to|required to|requires?|obliged|obligation|duty|mandatory|has to|have to|needs? to)\b/;
const PERMITS = /\b(may(?! not)|can(?! not)|is permitted|are permitted|is allowed|discretion|entitled|is able to)\b/;
const NEGATES = /\b(not|no|never|neither|nor|without|unless|except|excluding|cannot)\b/;
const DENIES = /\b(not|no|never|neither|nor|cannot|need not|nothing)\b/;
const CONDITIONS = /\b(unless|except|subject to|provided that|other than|does not apply|do not apply|if|only if|to the extent that)\b/g;
const TIMING = /\b(as soon as (?:is )?(?:reasonably )?practicable(?: after [^,.;]{1,80})?|immediately|promptly|forthwith|without delay|within [^,.;]{1,60}|before the end of [^,.;]{1,60}|not later than [^,.;]{1,60})/;

const forceOf = (text) => {
  const plain = normalise(text);
  return { forbids: FORBIDS.test(plain), obliges: OBLIGES.test(plain), permits: PERMITS.test(plain) };
};

/** Who must, must not or may do something: the words just before the verb. */
function bearers(text) {
  const found = [];
  for (const match of normalise(text).matchAll(/([^.;:,()]{2,90}?)\s+(?:must|shall|may|is required to|are required to|has to|have to|can|cannot)\b/g)) {
    const phrase = match[1].split(/\b(?:that|which|who|if|and|or|unless|when|where)\b/).pop().trim();
    const terms = [...contentTerms(phrase).keys()];
    if (terms.length && terms.length <= 6) found.push({ text: phrase, terms });
  }
  return found;
}
// "An APP entity" and "the entity" are the same person; "the Commissioner" is not.
const sameBearer = (a, b) => a.terms.at(-1) === b.terms.at(-1) || a.terms.every((term) => b.terms.includes(term)) || b.terms.every((term) => a.terms.includes(term));

/** Group lines into rules: one for each subsection or definition, and one for a section without them. */
function rulesOf(lines) {
  const rules = new Map();
  for (const line of lines) {
    const key = line.definition ? `def:${line.definition}` : /^\d/.test(line.path?.[0] || "") ? line.path[0] : "";
    if (!rules.has(key)) rules.set(key, []);
    rules.get(key).push(line);
  }
  return [...rules.values()];
}

/** Say what stops a claim from following the text, most telling first. */
const FORCE_WORD = /^(?:must|shall|may)$/i;

function explain({ extra, absent = extra, order, left }) {
  const reasons = [];
  // Figures and "must" or "may" have their own checks, which say more.
  const added = [...new Set(absent)].filter((word) => !/^[$\d]/.test(word) && !COUNTED.test(word) && !FORCE_WORD.test(word));
  if (added.length) reasons.push(`Not in the provision: ${added.slice(0, 6).map((word) => `“${word}”`).join(", ")}.`);
  if (!added.length && absent.length < extra.length) reasons.push("Some of your words are only in the section's heading.");
  if (order) reasons.push("The provision has the same words in a different order or in a different rule. Check who does what, and which figure goes with which rule.");
  const gone = left.filter((words) => !FORCE_WORD.test(words));
  if (gone.length) reasons.push(`You leave out: ${gone.slice(0, 3).map((words) => `“${clip(words)}”`).join(", ")}.`);
  return reasons;
}

/** How often each word appears across the Act, so common words count for less. */
export function weigh(act, units) {
  if (act.weights) return act.weights;
  const seen = new Map();
  let total = 0;
  for (const provision of act.provisions) {
    for (const unit of units(provision)) {
      total += 1;
      for (const term of contentTerms(textOf(unit.lines)).keys()) seen.set(term, (seen.get(term) || 0) + 1);
    }
  }
  const weights = (term) => Math.log(1 + total / (1 + (seen.get(term) || 0)));
  Object.defineProperty(act, "weights", { value: weights, enumerable: false });
  return weights;
}

const textOf = (lines) => lines.filter((line) => line.kind !== "heading").map((line) => line.text).join(" ");

function overlap(terms, text, weights) {
  const present = contentTerms(text);
  let have = 0;
  let all = 0;
  const matched = [];
  const missing = [];
  for (const [term, word] of terms) {
    const weight = weights(term);
    all += weight;
    if (present.has(term)) { have += weight; matched.push(word); } else missing.push(word);
  }
  return { share: all ? have / all : 0, matched, missing };
}

/**
 * Compare a claim with located text.
 *
 * :param claim: What the writer says the law provides.
 * :param located: A "found" result from statute.locate().
 * :param act: The parsed Act, to find where the words really are.
 * :param units: statute.units.
 * :return: {verdict, basis, reasons, review, matched, missing, quotes, figures, elsewhere, share}.
 */
export function assess(claim, located, act, units) {
  const weights = weigh(act, units);
  const operative = located.lines.filter((line) => line.kind !== "heading");
  const text = `${textOf(located.lines)}`;
  const { quotes, rest } = readQuotes(claim);
  const reasons = [];
  const review = [];
  let verdict = "direct";
  let basis = "";

  // 1. Quoted words must be there, exactly.
  const checked = quotes.map((quote) => ({ quote, found: quoteAppears(quote, text) }));
  const lost = checked.filter((item) => !item.found);
  if (checked.length && !lost.length) {
    basis = "verbatim";
    reasons.push(checked.length === 1 ? "The quoted words appear in the cited provision exactly." : `All ${checked.length} quotations appear in the cited provision exactly.`);
  }
  for (const item of lost) {
    verdict = "no_basis";
    basis = "quotation missing";
    reasons.push(`The quoted words “${clip(item.quote)}” do not appear in the cited provision.`);
  }

  // 2. The claim's own words, outside the quotations.
  const terms = contentTerms(quotes.length ? rest : claim);
  const whole = overlap(terms, `${located.heading || ""} ${text}`, weights);
  let share = whole.share;
  let single = 0;
  for (const provision of located.provisions || [located.provision]) {
    for (const unit of units({ ...provision, lines: operative.filter((line) => !line.section || line.section === provision.number) })) {
      single = Math.max(single, overlap(terms, textOf(unit.lines), weights).share);
    }
  }
  const enough = terms.size >= 3;
  const groups = (located.provisions || [located.provision]).flatMap((provision) => rulesOf(operative.filter((line) => !line.section || line.section === provision.number)));
  const path = follow(claim, groups, located.heading || "", quotes.length > 0);
  if (!quotes.length) {
    if (!terms.size) {
      return { verdict: "unverifiable", basis: "nothing to compare", reasons: ["The claim has no words this page can compare with the provision."], review: ["Read the provision and decide yourself."], matched: [], missing: [], quotes: checked, elsewhere: [], share: 0 };
    }
    if (path.follows) {
      basis = "close wording";
      reasons.push("The claim follows the provision's own words, in the same order, and leaves out nothing that changes them.");
    } else if (Math.max(share, single) >= 0.4) {
      verdict = lower(verdict, "inferred");
      basis = path.extra.length ? "words added" : path.order ? "order differs" : path.left.length ? "words left out" : "partial wording";
      reasons.push(...explain(path));
      if (!reasons.length) reasons.push(enough ? "The provision is on this topic, but it does not say this in so many words." : "The claim is too short to compare with confidence.");
    } else {
      verdict = "no_basis";
      basis = "different topic";
      reasons.push("The provision uses few of the claim's words.");
    }
  } else if (!lost.length && terms.size && !path.follows && !path.short) {
    verdict = lower(verdict, "inferred");
    basis = "quotation only";
    reasons.push("The quotation is exact. Your own words around it need checking.", ...explain(path));
  }
  // 3. Every amount and period must be in the text.
  const figures = [];
  const has = readNumbers(text);
  for (const number of readNumbers(quotes.length ? rest : claim)) {
    const match = has.find((item) => item.value === number.value && (!number.unit || !item.unit || item.unit === number.unit));
    if (match) continue;
    figures.push(number.text);
    verdict = "no_basis";
    basis = "figure missing";
    const timing = /hour|day|week|month|year/.test(number.unit || "") ? normalise(text).match(TIMING) : null;
    reasons.unshift(`The claim says “${number.text}”. The cited provision has no such figure${timing ? `; its own timing words are “${clip(timing[0])}”` : ""}.`);
  }

  // 4. "Must", "must not" and "may" are different law.
  const says = forceOf(quotes.length ? rest : claim);
  const law = forceOf(text);
  if (says.forbids && !law.forbids) {
    verdict = lower(verdict, law.permits && !law.obliges ? "no_basis" : "inferred");
    basis = "different force";
    reasons.push(law.permits && !law.obliges ? "The claim is a prohibition. The provision only says what someone may do." : "The claim is a prohibition. The provision's words are not.");
  } else if (says.obliges && !law.obliges && !law.forbids && law.permits) {
    verdict = "no_basis";
    basis = "different force";
    reasons.unshift("The claim says “must”. The provision only says “may”.");
  } else if (says.obliges && !law.obliges) {
    verdict = lower(verdict, "inferred");
    if (basis !== "figure missing" && basis !== "different topic") basis = "different force";
    reasons.push("The claim states an obligation. The provision's words do not put it that way.");
  } else if (says.permits && !says.obliges && !law.permits && (law.obliges || law.forbids)) {
    verdict = lower(verdict, "inferred");
    basis = "different force";
    reasons.push("The claim says “may”. The provision is mandatory.");
  }

  // Same words, different person: "the Commissioner must give the entity a statement".
  const who = bearers(quotes.length ? rest : claim);
  const whoInLaw = bearers(text);
  if (verdict === "direct" && who.length && whoInLaw.length && !who.some((a) => whoInLaw.some((b) => sameBearer(a, b)))) {
    verdict = "inferred";
    basis = "different person";
    reasons.unshift(`The claim puts this on “${who[0].text}”. The provision puts it on “${whoInLaw[0].text}”.`);
  }

  // 5. The citation covers several subsections, and another one cuts this one down.
  if (verdict === "direct" && groups.length > 1) {
    const limit = groups.map((lines) => normalise(textOf(lines))).find((other) => /^however\b|\b(?:does|do) not apply\b/.test(other));
    if (limit) {
      verdict = "inferred";
      basis = "limited elsewhere";
      reasons.push(`Another subsection limits this one: “${clip(limit)}”.`);
    }
  }
  // An exact quotation proves the words are there. The words around it can still turn them round.
  if (verdict === "direct" && basis === "verbatim") {
    const around = normalise(claim);
    if (DENIES.test(normalise(rest)) && !DENIES.test(normalise(text))) {
      verdict = "inferred";
      basis = "turned round";
      reasons.push("The quotation is exact, but your own words around it are negative and the provision is not.");
    } else if (law.forbids && !FORBIDS.test(around) && !DENIES.test(around)) {
      verdict = "inferred";
      basis = "turned round";
      reasons.push("The quotation is exact, but the provision forbids this and your claim does not say so.");
    }
  }
  if (located.wide && verdict === "direct") {
    verdict = "inferred";
    reasons.push("The citation points to a whole part, so a reader cannot tell which section says this.");
  }

  if (basis === "different topic" && whole.missing.length) reasons.push(`Not in the provision: ${whole.missing.slice(0, 8).map((word) => `“${word}”`).join(", ")}.`);

  // 6. Where the words really are, when they are not here.
  const elsewhere = verdict === "direct" ? [] : findElsewhere({ claim, quotes: lost.map((item) => item.quote), terms, share: Math.max(share, single), act, units, weights, located, numbers: readNumbers(claim) });

  if (verdict === "inferred") review.push("Whether the provision supports the claim is a legal judgment. Read it and decide.");
  if (verdict === "direct" && basis === "close wording") review.push("The match is on wording, not meaning. Read the provision once before you rely on it.");
  if (verdict === "no_basis") review.push(elsewhere.length ? "The pinpoint looks wrong. Check the suggested provision." : "Read the provision before you drop the claim: it may use other words for the same thing.");
  return { verdict, basis, reasons, review, matched: whole.matched, missing: whole.missing, quotes: checked, figures, elsewhere, share: Math.round(share * 100) / 100 };
}

const clip = (text) => (text.length > 110 ? `${text.slice(0, 107)}…` : text);

/** Look through the rest of the Act for a provision that fits better than the one cited. */
export function findElsewhere({ claim = "", quotes = [], terms, share = 0, act, units, weights, located, numbers = [] }) {
  const found = [];
  const shown = new Set((located?.lines || []).filter((line) => !line.opening).map((line) => `${line.label}${line.text}`));
  for (const provision of act.provisions) {
    for (const unit of units(provision)) {
      const text = textOf(unit.lines);
      if (quotes.length) {
        if (quotes.every((quote) => quoteAppears(quote, text))) found.push({ provision, unit, score: 2, exact: true });
        continue;
      }
      // Skip what the citation already covers.
      if (terms.size < 3 || unit.lines.every((line) => shown.has(`${line.label}${line.text}`))) continue;
      const fit = overlap(terms, text, weights).share;
      const figures = numbers.length ? numbers.filter((n) => readNumbers(text).some((item) => item.value === n.value)).length / numbers.length : 1;
      const score = fit * (0.7 + 0.3 * figures);
      if (score >= 0.6 && score >= share + 0.15) found.push({ provision, unit, score, exact: false });
    }
  }
  // A provision whose words the claim follows comes first. Of two equal fits, the shorter wins.
  if (claim) for (const item of found.sort((a, b) => b.score - a.score).slice(0, 12)) if (follow(claim, rulesOf(item.unit.lines), item.provision.heading).follows) item.score += 1;
  found.sort((a, b) => b.score - a.score || textOf(a.unit.lines).length - textOf(b.unit.lines).length);
  return found.slice(0, 3).map(({ provision, unit, score, exact }) => ({
    pin: pinOf(provision, unit), heading: provision.heading, exact, score: Math.min(1, Math.round(score * 100) / 100),
    text: clipLong(unit.lines.map((line) => `${line.label ? `${line.label} ` : ""}${line.text}`).join(" ")),
  }));
}

function pinOf(provision, unit) {
  const container = provision.schedule ? `sch ${provision.schedule} ` : "";
  // The Australian Consumer Law calls its schedule's provisions sections.
  const word = provision.schedule && !/consumer law/i.test(provision.scheduleTitle) ? "cl" : "s";
  if (unit.key.startsWith("def:")) {
    const sub = unit.lines[0].path[0];
    return `${container}${word} ${provision.number}${sub ? `(${sub})` : ""} (definition of ‘${unit.key.slice(4)}’)`;
  }
  if (/^\d+[A-Z]?\.\d/.test(unit.key)) return `${container}${word} ${unit.key}`;
  return `${container}${word} ${provision.number}${unit.key ? `(${unit.key})` : ""}`;
}
const clipLong = (text) => (text.length > 420 ? `${text.slice(0, 417)}…` : text);
