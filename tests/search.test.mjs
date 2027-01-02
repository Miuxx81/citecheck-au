// The search for an Act by part of its name, a misspelt name or its initials.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTS, FORMER, RULES } from "../data/titles.js";
import { nameTyped, suggested } from "../js/citation.js";
import { NameSearch, distance } from "../js/search.js";
import { TYPED, TYPED_LATER } from "./search-cases.mjs";

const search = new NameSearch([...Object.keys(ACTS), ...Object.keys(FORMER), ...Object.keys(RULES)]);

test("misspelt, shortened and reordered names lead to the Act that was meant", () => {
  const missed = [...TYPED, ...TYPED_LATER].filter(([typed, name]) => name && search.find(typed)[0]?.name !== name).map(([typed]) => typed);
  // "Protected Disclosure Act" is the name of several State Acts. The Commonwealth's shares one word with it.
  assert.deepEqual(missed, ["Protected Disclosure Act"]);
});

test("nothing is suggested for what is not the name of an Act", () => {
  for (const [typed] of [...TYPED, ...TYPED_LATER].filter(([, name]) => !name)) assert.deepEqual(search.find(typed), [], typed);
});

test("a search takes a few thousandths of a second", () => {
  const start = performance.now();
  for (const [typed] of TYPED) search.find(typed);
  assert.ok((performance.now() - start) / TYPED.length < 40);
});

test("the pinpoint stays when a name is chosen, and the Australian Consumer Law keeps its schedule", () => {
  const choose = (text, name) => suggested(name, nameTyped(text));
  assert.equal(choose("privcy act s 6(1)", "Privacy Act 1988"), "Privacy Act 1988 (Cth) s 6(1)");
  assert.equal(choose("See CCA, s 45", "Competition and Consumer Act 2010"), "Competition and Consumer Act 2010 (Cth) s 45");
  assert.equal(choose("ACL s 18", "Competition and Consumer Act 2010"), "Competition and Consumer Act 2010 (Cth) sch 2 s 18");
  for (const other of ["Mabo v Queensland", "Crimes Act 1900 (NSW) s 18", "Data Protection Act 2018 (UK)", "Jane Citizen, ‘Costs’", "Ibid 45", "Citizen (n 4) 12"]) assert.equal(nameTyped(other), null, other);
});

test("edits are counted, with a swap as one", () => {
  assert.deepEqual([distance("privacy", "privcy"), distance("clr", "crl"), distance("abc", "abc"), distance("short", "much longer")], [1, 1, 0, 3]);
});
