// Writes paragraphs with citations in them, tidy and untidy, from the real names of Acts, and
// counts how many the extractor finds. Every paragraph is made from its answer, so the answer is
// certain. The same seed makes the same paragraphs.
import { ACTS, FORMER, RULES } from "../data/titles.js";
import { checkForm } from "../js/aglc.js";
import { parseCitation } from "../js/citation.js";
import { tidyInput } from "../js/extract.js";
import { readFootnotes, resolve } from "../js/footnotes.js";
import { ActNames } from "../js/search.js";

const names = new ActNames([...Object.keys(ACTS), ...Object.keys(FORMER), ...Object.keys(RULES)]);
const LAWS = Object.keys({ ...ACTS, ...RULES }).filter((name) => /\b(?:Act|Regulations?|Rules)\b.* \d{4}$/.test(name));
const CLAIMS = ["An entity must notify the Commissioner within 72 hours", "The Minister may cancel a visa on character grounds", "A person must not engage in conduct that is misleading or deceptive", "A director must exercise their powers with care and diligence", "The Federal Court of Australia may order a civil penalty", "An application must be lodged within 21 days", "The Secretary of the Department may delegate this power", "A contravention attracts up to 2,000 penalty units", "Personal information includes an opinion about an individual", "The Australian Competition and Consumer Commission may accept an undertaking", "No person may be appointed for more than 5 years", "A review is conducted every two years by an independent person", "The High Court has original jurisdiction in such matters", "Parliament intended the scheme to be exhaustive", "An employer must not dismiss an employee for a prohibited reason", "The Tribunal stands in the shoes of the decision-maker", "Evidence that is not relevant is not admissible", "The licence lapses if the fee is not paid", "A body corporate is liable for the acts of its agents", "The Governor-General may make regulations"];
const FILL = ["This is settled.", "The point has been debated for years.", "Nothing turns on the difference here.", "That view is too narrow.", "The rule serves two purposes.", ""];
const PARTIES = ["Smith", "Jones Pty Ltd", "Australian Broadcasting Corporation", "Commissioner of Taxation", "Minister for Immigration and Border Protection", "Commonwealth", "Queensland", "Waltons Stores (Interstate) Ltd", "Brown", "Director of Public Prosecutions (Vic)", "O’Brien", "BHP Billiton Ltd"];
const REPORTS = ["CLR", "FCR", "NSWLR", "VR", "ALR"];
const COURTS = ["HCA", "FCA", "FCAFC", "NSWCA", "VSCA"];
const SIGNS = { "(": "（", ")": "）", ",": "，", ":": "：" };

export function makeRandom(seed) {
  let state = seed;
  const next = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { chance: (p) => next() < p, pick: (list) => list[Math.floor(next() * list.length)], upTo: (n) => Math.floor(next() * n) };
}

function pinpoint({ chance, upTo, pick }) {
  const n = 1 + upTo(400);
  const number = `${n}${chance(0.2) ? pick(["A", "B", "AA", "ZN"]) : ""}`;
  const subs = chance(0.5) ? `(${1 + upTo(9)})${chance(0.4) ? `(${pick(["a", "b", "c"])})` : ""}` : "";
  if (chance(0.08)) return { unit: "sch", text: `${1 + upTo(3)} s ${n}`, form: `sch {} s ${n}`.replace("{}", "#"), sch: true };
  if (chance(0.08)) return { unit: "ss", text: `${n}–${n + 3}`, form: `ss ${n}–${n + 3}` };
  return { unit: "s", text: number + subs, form: `s ${number}${subs}` };
}

/** One letter wrong in one long word. */
function misspell(name, { pick, upTo }) {
  const words = name.split(" ");
  const long = words.map((word, i) => [word, i]).filter(([word]) => /^[A-Za-z]{6,}$/.test(word));
  if (!long.length) return name;
  const [word, i] = pick(long);
  const at = 1 + upTo(word.length - 2);
  words[i] = pick([word.slice(0, at) + word.slice(at + 1), word.slice(0, at) + word[at + 1] + word[at] + word.slice(at + 2), word.slice(0, at) + word[at] + word.slice(at)]);
  return words.join(" ");
}

/** One citation of an Act as people type it. styles names what is untidy about it. */
function typeAct(random, untidy) {
  const { chance, pick } = random;
  const name = pick(LAWS);
  const pin = pinpoint(random);
  if (pin.sch) pin.form = `sch ${pin.text}`;
  const styles = [];
  const use = (style, p) => untidy && chance(p) && styles.push(style) > 0;
  let title = name.slice(0, -5);
  let year = name.slice(-4);
  if (use("misspelt", 0.12)) title = misspell(title, random);
  if (use("&", 0.15)) title = title.replace(/ and /g, " & ");
  if (names.named(name.slice(0, -4)).length === 1 && !styles.includes("misspelt") && use("no year", 0.1)) year = "";
  if (year && use("year in brackets", 0.08)) year = `(${year})`;
  let place = "(Cth)";
  if (use("no jurisdiction", 0.2)) place = ""; else if (use("bare Cth", 0.15)) place = "Cth"; else if (use("Commonwealth", 0.08)) place = "(Commonwealth)";
  const unit = pin.unit === "s" && use("section word", 0.35) ? pick(["section", "Section", "sec", "s.", "Sec."]) : pin.unit === "ss" && use("section word", 0.3) ? "sections" : pin.unit;
  const gap = use("no space", 0.15) ? "" : " ";
  let section = `${unit}${/^s/i.test(unit) && unit.length > 3 ? " " : gap}${pin.text}`;
  if (use("hyphen", 0.5)) section = section.replace("–", "-");
  let law = `${title}${year ? `${use("comma", 0.1) ? "," : ""} ${year}` : ""}`;
  if (use("italics", 0.1)) law = `*${law}*`;
  let typed;
  if (chance(0.18)) { styles.push("section first"); typed = `${section} of the ${law}${place ? ` ${place}` : ""}`; } else typed = `${law}${place ? ` ${place}` : ""}${use("comma before section", 0.15) ? "," : ""} ${section}`;
  if (use("lower case", 0.12)) typed = typed.toLowerCase(); else if (use("capitals", 0.06)) typed = typed.toUpperCase();
  if (use("closed up", 0.08)) typed = typed.replace(/(\d{4}) \(/, "$1(").replace(/\) (?=s)/, ")");
  if (use("full width", 0.1)) typed = typed.replace(/[(),:]/g, (sign) => SIGNS[sign]);
  if (use("line break", 0.06)) typed = typed.replace(/ (?=[a-z(\d])/, "\n");
  return { kind: "act", typed, form: `${name.replace(/No\. (?=\d)/g, "No ")} (Cth) ${pin.form}`, name, styles };
}
/** An Act that does not exist: a word more than a real one has. It must never be read as the real one. */
function inventAct(random) {
  for (;;) {
    const real = random.pick(LAWS);
    const name = `${random.pick(["Digital", "Online", "Modern", "Integrated", "Sustainable", "Enhanced"])} ${real}`;
    if (names.exact(name) || /"/.test(real)) continue;
    const pin = pinpoint(random);
    if (pin.sch) pin.form = `sch ${pin.text}`;
    return { kind: "invented", typed: `${name} (Cth) ${pin.unit} ${pin.text}`, form: `${name.replace(/No\. (?=\d)/g, "No ")} (Cth) ${pin.form}`, name, styles: ["invented"] };
  }
}
function typeCase({ pick, chance, upTo }) {
  const name = `${pick(PARTIES)} v ${pick(PARTIES)}`;
  const year = 1950 + upTo(70);
  const neutral = chance(0.35);
  const form = neutral ? `${name} [${Math.max(2002, year)}] ${pick(COURTS)} ${1 + upTo(300)}${chance(0.5) ? `, [${1 + upTo(90)}]` : ""}` : `${name} (${year}) ${1 + upTo(250)} ${pick(REPORTS)} ${1 + upTo(900)}${chance(0.5) ? `, ${901 + upTo(90)}` : ""}`;
  return { kind: "case", typed: form, form, name, styles: [] };
}

/** A paragraph of one to four sentences, and the citations in it with what each stands for. */
export function makeParagraph(random, untidy) {
  const { chance, pick, upTo } = random;
  const want = [];
  const text = Array.from({ length: 1 + upTo(4) }, () => {
    const one = chance(0.25) ? typeCase(random) : chance(0.1) ? inventAct(random) : typeAct(random, untidy);
    const claim = pick(CLAIMS);
    const lower = /^(?:An?|The|No)\b/.test(claim) ? claim[0].toLowerCase() + claim.slice(1) : claim;
    const fill = pick(FILL);
    want.push({ ...one, claim });
    const ways = [`${claim}: ${one.typed}.`, `${claim} (${one.typed}).`, `${claim}. ${one.typed}.`, `${claim} (see ${one.typed}).`];
    if (!/^[sS]/.test(one.typed) || one.kind === "case") ways.push(`Under ${one.kind === "act" ? "the " : ""}${one.typed}, ${lower}.`);
    if (one.styles.includes("section first")) ways.push(`${claim} under ${one.typed}.`, `Under ${one.typed}, ${lower}.`);
    if (untidy && one.kind === "act") ways.push(`${claim} ${one.typed}.`);
    return `${pick(ways)}${fill ? ` ${fill}` : ""}`;
  }).join(" ");
  return { text, want };
}

const plain = (text) => String(text || "").replace(/\*/g, "");
const same = (a, b) => plain(a).toLowerCase().replace(/[^a-z\d]+/g, " ").trim() === plain(b).toLowerCase().replace(/[^a-z\d]+/g, " ").trim();

/** :return: {total, found, claims, wrong, extra, misses, byStyle, ms}. wrong counts a citation read as another law or pinpoint. */
export function measure(seed, paragraphs, untidy) {
  const random = makeRandom(seed);
  const result = { total: 0, found: 0, claims: 0, wrong: 0, extra: 0, misses: [], byStyle: {}, ms: 0, words: 0 };
  for (let i = 0; i < paragraphs; i += 1) {
    const { text, want } = makeParagraph(random, untidy);
    result.words += text.split(/\s+/).length;
    const began = performance.now();
    const { sources } = resolve(readFootnotes(text), names);
    result.ms += performance.now() - began;
    const got = sources.map((source) => ({ form: plain(checkForm(source.cite, source.name ? { name: source.name } : null).core), claim: source.claim, type: source.cite.type }));
    const used = new Set();
    for (const one of want) {
      result.total += 1;
      const at = got.findIndex((other, j) => !used.has(j) && other.form === one.form);
      const right = at >= 0;
      if (right) { used.add(at); result.found += 1; if (same(got[at].claim, one.claim)) result.claims += 1; else result.misses.push({ what: "claim", typed: text, want: one.claim, got: got[at].claim }); } else result.misses.push({ what: "citation", styles: one.styles, typed: one.typed, want: one.form, got: got.map((other) => other.form), text });
      for (const style of one.styles.length ? one.styles : ["tidy"]) { const row = result.byStyle[style] ||= [0, 0]; row[1] += 1; if (right) row[0] += 1; }
    }
    // What was read and is not in the answer was read wrongly.
    got.forEach((other, j) => { if (!used.has(j)) { if (other.type === "unknown") result.extra += 1; else { result.wrong += 1; result.misses.push({ what: "wrong", got: other.form, text }); } } });
  }
  return result;
}
export { tidyInput };

if (process.argv[1]?.endsWith("bulk.mjs")) {
  const [seed = "1", count = "2000", show = "0"] = process.argv.slice(2);
  for (const untidy of [false, true]) {
    const r = measure(Number(seed), Number(count), untidy);
    const percent = (a, b) => `${((100 * a) / b).toFixed(1)}%`;
    console.log(`${untidy ? "Untidy" : "Tidy"}: ${r.found} of ${r.total} citations read right, ${percent(r.found, r.total)}. Proposition right for ${percent(r.claims, r.found)}. ${r.wrong} read as something else, ${r.extra} unread pieces. ${r.words} words in ${r.ms.toFixed(0)} ms.`);
    if (untidy) console.log(Object.entries(r.byStyle).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([style, [right, all]]) => `${style} ${percent(right, all)}`).join(", "));
    for (const miss of r.misses.slice(0, Number(show))) console.log(JSON.stringify(miss).slice(0, 420));
  }
}
