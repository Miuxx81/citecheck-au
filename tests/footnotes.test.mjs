// Chains of repeat references: ibid, (n 5), and the older "above n 5".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { readWord } from "../js/docx.js";
import { readFootnotes, resolve } from "../js/footnotes.js";

const run = (text) => { const { sources, remarks } = resolve(readFootnotes(text)); return { remarks, all: sources.map(({ number, form, link, cite }) => ({ n: number, category: cite.category, out: form.corrected, rules: form.issues.filter((issue) => issue.level === "fix").map((issue) => issue.rule), to: link?.to ?? null, broken: link?.broken || null, expanded: link?.expanded || null })) }; };

test("a right chain is left alone and every link is found", () => {
  const { all, remarks } = run(`1 *Mabo v Queensland (No 2)* (1992) 175 CLR 1, 42 (‘*Mabo*’).
2 Ibid 45.
3 Jane Citizen, *Contract Law in Practice* (Federation Press, 2nd ed, 2014) 45.
4 *Privacy Act 1988* (Cth) s 6(1) (‘*Privacy Act*’).
5 Ibid s 13G.
6 Ibid.
7 Citizen (n 3) 50–1.
8 *Mabo* (n 1) 50.
9 See *Privacy Act* (n 4) s 26WK(2); Citizen (n 3) 60.`);
  assert.deepEqual(all.flatMap((one) => one.rules), []);
  assert.deepEqual(all.map((one) => one.to), [null, 1, null, null, 4, 4, 3, 1, 4, 3]);
  assert.deepEqual(all.filter((one) => one.expanded).map((one) => one.expanded), ["Privacy Act 1988 (Cth) s 13G", "Privacy Act 1988 (Cth) s 13G", "Privacy Act 1988 (Cth) s 26WK(2)"]);
  assert.deepEqual(remarks, []);
});

test("an AGLC3 chain is written the AGLC4 way", () => {
  const { all } = run(`1 Jane Citizen, Contract Law in Practice (Federation Press, 2014) 45.
2 ibid, at 46-47.
3 Mabo v Queensland (No 2) (1992) 175 CLR 1.
4 Jane Citizen, above n 1, p 50.
5 Mabo v Queensland (No 2), above n 3, 42.
6 Citizen n 1, 60.`);
  assert.deepEqual(all.map((one) => one.out).slice(1), ["Ibid 46–7", "*Mabo v Queensland (No 2)* (1992) 175 CLR 1", "Citizen (n 1) 50", "*Mabo v Queensland (No 2)* (n 3) 42", "Citizen (n 1) 60"]);
  for (const one of [all[1], all[3], all[4], all[5]]) { assert.equal(one.broken, null); assert.ok(one.rules.some((rule) => /^1\.4\.[13]$/.test(rule))); }
});

test("a link that leads nowhere is reported with the reason", () => {
  const { all } = run(`1 Ibid 4.
2 Jane Citizen, *Contract Law in Practice* (Federation Press, 2014) 45; *Mabo v Queensland (No 2)* (1992) 175 CLR 1.
3 Ibid 46.
4 Brown (n 2) 7.
5 Citizen (n 9) 8.
6 Lee (n 12) 1.
7 Ibid.`);
  assert.match(all[0].broken, /No footnote before/);
  assert.match(all[3].broken, /more than one source/);
  assert.match(all[4].broken, /Footnote 2 does not cite “Brown”/);
  assert.equal(all[5].broken, null, "the name still finds its source");
  assert.equal(all[5].out, "Citizen (n 2) 8");
  assert.match(all[6].broken, /does not come before/);
  assert.match(all[7].broken, /does not lead to a source/);
  for (const one of all) assert.ok(one.out, `footnote ${one.n} is still written out`);
});

test("a reference to a repeat reference is pointed at the full citation", () => {
  const { all } = run(`1 Jane Citizen, *Contract Law in Practice* (Federation Press, 2014) 45.
2 Ibid 46.
3 *Mabo v Queensland (No 2)* (1992) 175 CLR 1.
4 Citizen (n 2) 50.`);
  assert.equal(all[3].out, "Citizen (n 1) 50");
  assert.deepEqual(all[3].rules, ["1.4.1"]);
});

test("numbers, wrapped lines, propositions and closing stops", () => {
  const notes = readFootnotes("1. Jane Citizen, Contract Law\nin Practice (Federation Press, 2014) 45.\n2. Trade is free. | Constitution s 92.");
  assert.deepEqual(notes.map(({ number, claim, raw }) => [number, claim, raw]), [[1, "", "Jane Citizen, Contract Law in Practice (Federation Press, 2014) 45."], [2, "Trade is free.", "Constitution s 92."]]);
  const { all, remarks } = run("1 Constitution s 92.\n2 Constitution s 51.\n4 Constitution s 52");
  assert.ok(all[2].rules.includes("1.1.4"));
  assert.deepEqual(remarks, ["Footnote 3 is missing."]);
});

test("signals, short titles and references within the text", () => {
  const { all } = run(`1 See e.g. Mabo v Queensland (No 2) (1992) 175 CLR 1, 42 ("Mabo").
2 See above n 1 and accompanying text.
3 cf. Privacy Act 1988 (Cth) s 6 (hereinafter 'Privacy Act').`);
  assert.equal(all[0].out, "See, eg, *Mabo v Queensland (No 2)* (1992) 175 CLR 1, 42 (‘*Mabo*’)");
  assert.deepEqual(all[0].rules, ["1.2", "1.4.4"]);
  assert.equal(all[1].category, "within");
  assert.deepEqual(all[1].rules, []);
  assert.equal(all[2].out, "Cf *Privacy Act 1988* (Cth) s 6 (‘*Privacy Act*’)");
});

test("a misspelt name in a repeat reference still leads to its source, and is corrected in the open", () => {
  const { all } = run("1 Jane Citizen, ‘Costs’ (2015) 38(2) Sydney Law Review 467.\n2 Mabo v Queensland (No 2) (1992) 175 CLR 1.\n3 Citzen (n 1) 470.");
  assert.equal(all[2].out, "Citizen (n 1) 470");
  assert.deepEqual(all[2].rules, ["1.4.1"]);
});

test("the footnotes of a Word file are read with their numbers and italics", async () => {
  const bytes = readFileSync(new URL("fixtures/footnotes.docx", import.meta.url));
  const text = await readWord(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
  assert.deepEqual(text.split("\n"), ["Text.[1]Text.[2]Text.[3]Text.[4]Text.[5]", "", "[1] See *Mabo v Queensland (No 2)* (1992) 175 CLR 1, 42.", "[2] Ibid 45.", "[3] Jane Citizen, ‘Costs & Delay’ (2015) 38(2) *Sydney Law Review* 467, 471.", "[4] *Privacy Act* 1988 (Cth) s 6(1).", "[5] Citizen, above n 3, 470."]);
  const { all } = run(text);
  // Italics are known here, so a year left out of them is a mistake.
  assert.deepEqual(all.map((one) => one.rules), [[], [], [], ["3.1.2"], ["1.4.1", "1.4.1"]]);
  await assert.rejects(readWord(new TextEncoder().encode("not a Word file at all, only text").buffer), /not a Word/);
});

test("italics that are missing count only when the text shows some", () => {
  const plain = run("1 Mabo v Queensland (No 2) (1992) 175 CLR 1.\n2 Jane Citizen, Contract Law (Federation Press, 2014) 45.");
  assert.deepEqual(plain.all.flatMap((one) => one.rules), []);
  const mixed = run("1 *Mabo v Queensland (No 2)* (1992) 175 CLR 1.\n2 Jane Citizen, Contract Law (Federation Press, 2014) 45.\n3 Smith v Jones (1998) 195 CLR 337.");
  assert.deepEqual(mixed.all.map((one) => one.rules), [[], ["6.2"], ["2.1.1"]]);
});
