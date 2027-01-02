// The form of every kind of source: right ones are left alone, wrong ones are put right with a rule.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkForm } from "../js/aglc.js";
import { parseCitation } from "../js/citation.js";
import { CATEGORIES } from "../js/classify.js";
import { UNSEEN_FORMS, UNSEEN_FORMS_LATER } from "./forms-unseen.mjs";
import { RIGHT, WRONG } from "./sources.mjs";

const read = (text) => { const cite = parseCitation(text); const form = checkForm(cite); return { cite, form, fixes: form.issues.filter((issue) => issue.level === "fix") }; };
const plain = (text) => text.replace(/\*/g, "");

for (const [category, text] of RIGHT) {
  test(`right, ${category}: ${text.slice(0, 70)}`, () => {
    for (const typed of [text, plain(text), plain(text).replace(/[‘’]/g, "'"), `${text}.`]) {
      const { cite, form, fixes } = read(typed);
      assert.equal(cite.category, category, typed);
      assert.deepEqual(fixes, [], typed);
      assert.equal(plain(form.corrected), plain(text));
    }
    assert.equal(read(text).form.corrected, text);
  });
}

for (const [category, text, corrected, rules] of WRONG) {
  test(`wrong, ${category}: ${text.slice(0, 70)}`, () => {
    const { cite, form, fixes } = read(text);
    assert.equal(cite.category, category);
    assert.equal(form.corrected, corrected);
    const named = fixes.map((issue) => issue.rule);
    for (const rule of rules) assert.ok(named.includes(rule), `${rule} is not among ${named.join(", ")}`);
    // What was put right is right.
    if (!/\{/.test(corrected)) assert.deepEqual(read(corrected).fixes, [], "the corrected form needs no more fixes");
  });
}

test("every rule a fix names is a rule number", () => {
  for (const [, text] of WRONG) for (const { rule, message } of read(text).fixes) { assert.match(rule, /^\d+(\.\d+)*(–[\d.]+)?$/, message); assert.ok(message.length < 160, message); }
});

test("each kind of source has a label and a pattern", () => {
  for (const [id, [label, , pattern]] of Object.entries(CATEGORIES)) assert.ok(label && (pattern || id === "unclassified"), id);
});

// A batch written with its answers first. tests/forms-unseen.mjs says how the first run went.
for (const [category, text, corrected] of [...UNSEEN_FORMS, ...UNSEEN_FORMS_LATER]) {
  test(`unseen, ${category}: ${text.slice(0, 70)}`, () => {
    const { cite, form, fixes } = read(text);
    assert.equal(cite.category, category);
    assert.equal(form.corrected, corrected);
    // No change in silence, and no complaint about a right form.
    if (corrected) assert.equal(fixes.length > 0, plain(text).replace(/\.$/, "") !== plain(corrected));
  });
}

test("a name close to a known one is pointed out, and not changed", () => {
  const notes = (text) => { const { form } = read(text); return [plain(form.corrected), form.issues.map((issue) => issue.message).join(" ")]; };
  const [journal, why] = notes("Jane Citizen, ‘Costs’ (2015) 38(2) Melborne University Law Review 467");
  assert.match(journal, /Melborne/);
  assert.match(why, /Did you mean “Melbourne University Law Review”\?/);
  assert.match(notes("Smith v Jones (1998) 195 CRL 337")[1], /Did you mean “CLR”\?/);
  assert.match(notes("Smith v Jones [2019] HAC 12")[1], /Did you mean “HCA”\?/);
  assert.doesNotMatch(notes("Jane Citizen, ‘Costs’ (2015) 38(2) Journal of Imaginary Costs 467")[1], /Did you mean/);
});

test("every kind of source has at least one right and one wrong example", () => {
  const all = [...RIGHT.map(([kind, text]) => [kind, text, plain(text)]), ...WRONG, ...UNSEEN_FORMS, ...UNSEEN_FORMS_LATER];
  const lacks = [];
  for (const kind of Object.keys(CATEGORIES)) {
    // Repeat references need their footnotes: tests/footnotes.test.mjs has them.
    if (["ibid", "again", "within", "unclassified"].includes(kind)) continue;
    const some = all.filter(([one, , right]) => one === kind && right);
    if (!some.some(([, text, right]) => plain(text) === plain(right))) lacks.push(`${kind}: right`);
    if (!some.some(([, text, right]) => plain(text).replace(/\.$/, "") !== plain(right))) lacks.push(`${kind}: wrong`);
  }
  assert.deepEqual(lacks, []);
});
