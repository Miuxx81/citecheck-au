// Citations are cut out of running text, each with the words it stands for.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ACTS, FORMER, RULES } from "../data/titles.js";
import { checkForm } from "../js/aglc.js";
import { parseCitation } from "../js/citation.js";
import { separate } from "../js/extract.js";
import { readFootnotes, resolve } from "../js/footnotes.js";
import { ActNames } from "../js/search.js";
import { parseAct } from "../js/statute.js";
import { closest } from "../js/support.js";
import { NO_MATCH, PROSE, UNTIDY } from "./prose-cases.mjs";
import { PROSE_LATER, UNTIDY_LATER } from "./prose-unseen.mjs";
import { PROSE_HAND, UNTIDY_HAND } from "./prose-hand.mjs";
import { PROSE_HAND_LATER, UNTIDY_HAND_LATER } from "./prose-hand-later.mjs";
import { PROSE_HAND_LAST, UNTIDY_HAND_LAST } from "./prose-hand-last.mjs";
import { PROSE_HAND_FINAL, UNTIDY_HAND_FINAL } from "./prose-hand-final.mjs";
import { LAYOUTS as MIXED } from "./layouts.mjs";
import { LAYOUTS_LAST } from "./layouts-last.mjs";
import { LAYOUTS_LATER } from "./layouts-later.mjs";
import { measure } from "./bulk.mjs";
import { setUp } from "./helpers.mjs";

const names = new ActNames([...Object.keys(ACTS), ...Object.keys(FORMER), ...Object.keys(RULES)]);
const written = ({ clean, name }) => (checkForm(parseCitation(clean), name ? { name } : null).corrected || "").replace(/\*/g, "");

for (const { text, want } of [...PROSE, ...PROSE_LATER, ...PROSE_HAND, ...PROSE_HAND_LATER, ...PROSE_HAND_LAST, ...PROSE_HAND_FINAL]) {
  test(`text: ${text.slice(0, 70)}`, () => {
    const found = separate(text, names).parts.filter((part) => want.length || parseCitation(part.clean).type !== "unknown");
    assert.deepEqual(found.map((part) => [written(part), part.claim]), want);
  });
}
for (const [typed, form, claim] of [...UNTIDY, ...UNTIDY_LATER, ...UNTIDY_HAND, ...UNTIDY_HAND_LATER, ...UNTIDY_HAND_LAST, ...UNTIDY_HAND_FINAL]) {
  test(`untidy: ${typed.slice(0, 70)}`, () => {
    const { parts } = separate(typed, names);
    assert.deepEqual(parts.map((part) => [written(part), part.claim]), [[form, claim]]);
  });
}
test("nothing is matched by guesswork", () => {
  for (const typed of NO_MATCH) assert.deepEqual(separate(typed, names).parts.map((part) => part.match), [null], typed);
});

const ESSAY = `Data breaches
An entity must notify the Commissioner as soon as practicable.[1] A court may order a penalty.[2] The
duty is strict. Nothing else is said here about it at all.

Under s 180(1) of the Corporations Act 2001 (Cth), a director must act with care.

[1] Privacy Act 1988 (Cth) s 26WK(2).
[2] Ibid s 13G; Mabo v Queensland (No 2) (1992) 175 CLR 1.`;
test("an essay with its footnotes: each note stands for the sentence its number closes", () => {
  const { sources, remarks, text } = resolve(readFootnotes(ESSAY), names);
  assert.equal(text, true);
  assert.deepEqual(sources.map(({ place, claim, form }) => [place, claim, form.core.replace(/\*/g, "")]), [
    ["¶3", "a director must act with care", "Corporations Act 2001 (Cth) s 180(1)"],
    ["1", "An entity must notify the Commissioner as soon as practicable", "Privacy Act 1988 (Cth) s 26WK(2)"],
    ["2", "A court may order a penalty", "Ibid s 13G"],
    ["2", "A court may order a penalty", "Mabo v Queensland (No 2) (1992) 175 CLR 1"],
  ]);
  assert.ok(remarks.some((remark) => /no citation/.test(remark)));
});
const read = (text) => { const { sources, remarks } = resolve(readFootnotes(text), names); return { remarks: remarks.join(" "), found: sources.map(({ place, form, claim, match }) => [place, (form?.core || "").replace(/\*/g, ""), claim, ...(match ? [match] : [])]) }; };
test("a pinpoint with no law beside it is read under the only law in the text, and says so", () => {
  const { sources } = resolve(readFootnotes("Care is owed under s 180 of the Corporations Act 2001 (Cth) and good faith under s 181 of the same Act."), names);
  assert.deepEqual(sources.map(({ form }) => form.core), ["*Corporations Act 2001* (Cth) s 180", "*Corporations Act 2001* (Cth) s 181"]);
  assert.match(sources[1].form.issues[0].message, /^No law is named beside the pinpoint\. Read as “Corporations Act 2001”/);
});
test("with two laws in the text, such a pinpoint is reported and not guessed", () => {
  const { found, remarks } = read("Care is owed under s 180 of the Corporations Act 2001 (Cth). Notice is due under s 26WK of the Privacy Act 1988 (Cth). Good faith is owed under s 181.");
  assert.equal(found.length, 2);
  assert.match(remarks, /Not checked, no law is named beside it: “s 181”/);
  assert.equal(read("The Privacy Act 1988 (Cth) applies. Section 3 of this essay returns to s 13G.").found.length, 2);
});
test("an answer in Markdown: bold, headings, bullets, numbered items and a list under an Act", () => {
  const { found } = read(`## Notification\n\nUnder the **Privacy Act 1988 (Cth)**, an entity must act quickly.\n\n- **Privacy Act 1988 (Cth) s 26WK(2)**: an entity must give a statement to the Commissioner.\n- **Section 13G, Privacy Act 1988 (Cth)** – a serious interference attracts a civil penalty.\n1. **Corporations Act 2001 (Cth), s 180(1)** — directors must act with care.\n2. **Good faith** (s 181(1) Corporations Act 2001 (Cth)): directors must act in good faith.\n\n### Cases\n* **ASIC v Healey** [2011] FCA 717: directors must read the accounts.\n\n**Evidence Act 1995 (Cth)**\n- s 59(1): hearsay is not admissible\n- s 69: business records are an exception`);
  assert.deepEqual(found, [
    ["¶2", "Privacy Act 1988 (Cth)", "an entity must act quickly"],
    ["¶3", "Privacy Act 1988 (Cth) s 26WK(2)", "an entity must give a statement to the Commissioner"],
    ["¶4", "Privacy Act 1988 (Cth) s 13G", "a serious interference attracts a civil penalty"],
    ["¶5", "Corporations Act 2001 (Cth) s 180(1)", "directors must act with care"],
    ["¶6", "Corporations Act 2001 (Cth) s 181(1)", "directors must act in good faith"],
    ["¶8", "ASIC v Healey [2011] FCA 717", "directors must read the accounts"],
    ["¶9", "Evidence Act 1995 (Cth)", ""],
    ["¶10", "Evidence Act 1995 (Cth) s 59(1)", "hearsay is not admissible", "context"],
    ["¶11", "Evidence Act 1995 (Cth) s 69", "business records are an exception", "context"],
  ]);
});
test("text in Chinese: each pinpoint stays with the Act beside it", () => {
  const { found } = read("根据《2001年公司法》（Corporations Act 2001 (Cth)）第180(1)条，董事必须谨慎行事。《隐私法》（Privacy Act 1988 (Cth)）第26WK条规定，实体须尽快通知专员。");
  assert.deepEqual(found, [["¶1", "Corporations Act 2001 (Cth) s 180(1)", "董事必须谨慎行事"], ["¶1", "Privacy Act 1988 (Cth) s 26WK", "实体须尽快通知专员"]]);
});

test("regulations and rules with brackets in their names are read whole", () => {
  for (const [typed, want] of [
    ["Under Income Tax Assessment (1997 Act) Regulations 2021 (Cth) s 5, fees apply.", "Income Tax Assessment (1997 Act) Regulations 2021 (Cth) s 5"],
    // No such regulations. The name is still given whole, and not as "Act) Regulations 2025".
    ["Under Integrated Income Tax Assessment (1936 Act) Regulations 2025 (Cth) s 141, fees apply.", "Integrated Income Tax Assessment (1936 Act) Regulations 2025 (Cth) s 141"],
    ["The estate vests: Insolvency Practice Rules (Bankruptcy) 2016 (Cth) s 42-5.", "Insolvency Practice Rules (Bankruptcy) 2016 (Cth) s 42-5"],
    ["Fees apply (s 82 of the ASIC Market Integrity Rules (Futures Markets), which the licensee ignored).", "ASIC Market Integrity Rules (Futures Markets) 2017 (Cth) s 82"],
    ["Fees apply: Fair Work Regulatiosn 2009 (Cth) s 2.01.", "Fair Work Regulations 2009 (Cth) s 2.01"],
  ]) assert.deepEqual(separate(typed, names).parts.map((one) => one.clean.replace(/\.$/, "")), [want]);
});

test("thousands of generated paragraphs: at least 99% of citations found, and none read as another law", () => {
  for (const seed of [1, 2, 20270103]) for (const untidy of [false, true]) {
    const { total, found, claims, wrong, misses } = measure(seed, 1200, untidy);
    assert.ok(found / total >= 0.99, `${seed}: ${found} of ${total}`);
    assert.ok(claims / found >= 0.99, `${seed}: ${claims} of ${found} propositions`);
    assert.equal(wrong, 0, JSON.stringify(misses.filter((miss) => miss.what === "wrong")[0]));
  }
});

// Citations and propositions as AI models wrote them, in answers about Commonwealth law. Each group
// is one answer. Laid out in five ways, with words around them that are no source.
// First run on these, before any correction for them: 486, 478 and 488 of 489 read right as an
// answer, in brackets and as footnotes. But 370 passages of plain text were listed as sources.
const WRITTEN = JSON.parse(readFileSync(new URL("./written-by-models.json", import.meta.url)));
const PINPOINT = /^(.*?(?:Constitution Act|Act|Constitution)(?: \d{4})?)\s*(?:\((?:Cth|Imp)\))?\s*(?:63 & 64 Vict, c 12,?)?\s*(.*)$/;
/** Law and pinpoint, read by a pattern of its own and not by the site's code. */
const keyOf = (citation) => {
  const [, law, pin] = citation.replace(/[*“”"]/g, "").match(PINPOINT) || [null, `no law in “${citation}”`, ""];
  const plain = pin.replace(/\(second sentence\)/, "").toLowerCase().replace(/[–—]/g, "-").replace(/\b(?:sections?|ss?)\s*(?=\d)/g, "").replace(/[\s,.]/g, "");
  return `${/Constitution/.test(law) && !/^cl/.test(plain) ? "constitution" : law.replace(/^The /, "").toLowerCase()} ${plain}`;
};
const bareClaim = (claim) => claim.replace(/^(?:Provides|States|Requires|Declares) that /i, "").replace(/[^A-Za-z\d]/g, "").toLowerCase();
const LAYOUTS = {
  "in brackets": (rows) => rows.map(([cite, claim]) => `${claim.replace(/\.$/, "")} (${cite}).`).join(" "),
  "as footnotes": (rows) => `${rows.map(([, claim], i) => `${claim.replace(/\.?$/, ".")}[${i + 1}]`).join(" ")}\n\n${rows.map(([cite], i) => `[${i + 1}] ${cite}.`).join("\n")}`,
  "in an answer": (rows) => `公司应当通知受影响的个人；若仅怀疑，应在 30 日内完成评估。\n引用 || 说法 || 原文\n${rows.map(([cite, claim]) => `${cite} || ${claim} || “the entity must: (a) act; or (b) give notice; and (c) keep a record”`).join("\n")}\n以上原文均来自现行文本。`,
  "in a Markdown table": (rows) => `The provisions are set out below.\n\n| Citation | Proposition |\n| --- | --- |\n${rows.map(([cite, claim]) => `| ${cite} | ${claim} |`).join("\n")}`,
  "in a Word table": (rows) => `No\tProposition\tAuthority\n${rows.map(([cite, claim], i) => `${i + 1}\t${claim}\t${cite}`).join("\n")}`,
};
for (const [layout, lay] of Object.entries(LAYOUTS)) test(`489 citations written by AI models, ${layout}`, () => {
  for (const rows of WRITTEN) {
    const { sources } = resolve(readFootnotes(lay(rows)), names);
    assert.deepEqual(sources.map(({ form, raw }) => keyOf(form.core || raw)), rows.map(([cite]) => keyOf(cite)), lay(rows));
    sources.forEach(({ claim }, i) => assert.equal(bareClaim(claim), bareClaim(rows[i][1]), lay(rows)));
  }
});

test("a section number with a hyphen can open a span", () => {
  const law = "A New Tax System (Goods and Services Tax) Act 1999 (Cth)";
  assert.equal(written(separate(`${law} s 9-5(a)-(b)`, names).parts[0]), `${law} ss 9-5(a)–(b)`);
  assert.equal(written(separate(`${law} ss 9-5–9-10`, names).parts[0]), `${law} ss 9-5–9-10`);
});
test("a covering clause is not a section of the Constitution", async () => {
  for (const typed of ["Commonwealth of Australia Constitution Act 1900 (Imp) s 9", "Constitution covering cl 9", "covering clause 9 of the Constitution"]) {
    const report = await setUp().check(typed);
    assert.match(report.text[0].text, /^The Constitution of the Commonwealth shall be as follows/, typed);
    assert.match(report.form.corrected, /^\*Commonwealth of Australia Constitution Act 1900\* \(Imp\) 63 & 64 Vict, c 12, (?:s|cl) 9$/, typed);
  }
  const section = await setUp().check("Constitution (Cth) s 9");
  assert.match(section.text[0].text, /method of choosing senators/);
});

for (const { text, want } of [...MIXED, ...LAYOUTS_LATER, ...LAYOUTS_LAST]) test(`layout: ${text.slice(0, 60).replace(/\s+/g, " ")}`, () => {
  const { sources } = resolve(readFootnotes(text), names);
  assert.deepEqual(sources.map(({ form, raw, claim }) => [(form?.core || raw).replace(/\*/g, ""), claim]), want);
});
test("italics in the text around the citations raise no advice on the citations", () => {
  const { sources } = resolve(readFootnotes("An entity must act (Privacy Act 1988 (Cth) s 13G).\n\n*This is general information only.*"), names);
  assert.deepEqual(sources[0].form.issues, []);
});
test("a definition, a note or a guide is not offered as the closer provision for a duty", () => {
  const act = parseAct([{ path: "a", html: '<p class="ActHead5">10  Annual turnover</p><p class="subsection">(1) The annual turnover of an entity is the amount notified to the Commissioner.</p><p class="ActHead5">20  Notice</p><p class="subsection">(1) An entity must notify the Commissioner as soon as practicable.</p><p class="ActHead5">30  Forms</p><p class="subsection">(1) A form is approved in writing.</p><p class="notetext">Note: An entity must notify the Commissioner of each form.</p><p class="ActHead5">40  Guide to this Part</p><p class="subsection">(1) An entity must notify the Commissioner.</p>' }]);
  assert.deepEqual(closest("An entity must notify the Commissioner within 72 hours", act).map(({ pin }) => pin), ["s 20(1)"]);
});
