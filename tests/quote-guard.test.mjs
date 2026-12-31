import assert from "node:assert/strict";
import { test } from "node:test";
import { findingsNamed, quotations, sortQuotations, wordsOf } from "../js/quote-guard.js";
import { setUp } from "./helpers.mjs";

const ACT = "Privacy Act 1988 (Cth) s 26WK(2)";
const CLAIM = "An entity must notify the Commissioner of an eligible data breach within 72 hours.";

test("an invented quotation is caught, a real one is not", async () => {
  const report = await setUp().check(ACT, CLAIM);
  const sources = { law: wordsOf(report), visitor: [CLAIM] };
  const real = "The provision says “give a copy of the statement to the Commissioner”.";
  const invented = "The provision states, \"An entity must notify the Commissioner without any delay to the consumer.\"";
  assert.deepEqual(sortQuotations(real, sources), { unknown: [], yours: [] });
  assert.equal(sortQuotations(invented, sources).unknown.length, 1);
});

test("the visitor's own words are named as theirs, not the Act's", async () => {
  const report = await setUp().check(ACT, CLAIM);
  const { unknown, yours } = sortQuotations(`The Act says “${CLAIM}”`, { law: wordsOf(report), visitor: [CLAIM] });
  assert.deepEqual(unknown, []);
  assert.deepEqual(yours, [CLAIM]);
});

test("with nothing read, every quotation is unknown", () => {
  assert.equal(sortQuotations("It says “a person must not mislead anyone”.", { law: [], visitor: [] }).unknown.length, 1);
});

test("titles and two-word terms are not treated as quotations", () => {
  assert.deepEqual(quotations("See “personal information” and “as soon as”."), []);
});

test("a check remembers what it read", async () => {
  const site = setUp();
  await site.check(ACT, CLAIM);
  assert.ok(site.checker.read.some((text) => /as soon as practicable/.test(text)));
});

test("the page puts its own finding beside an answer about a check", () => {
  const findings = [{ id: "C2", citation: "Constitution s 92", found: "Directly supported" }, { id: "C1", citation: ACT, found: "No basis found" }];
  assert.deepEqual(findingsNamed("Have both readers read check C1.", findings), ["This page's own finding for C1: No basis found."]);
  assert.deepEqual(findingsNamed(`The position is **${ACT}**. It requires notice within 72 hours.`, findings), ["This page's own finding for C1: No basis found."]);
  assert.deepEqual(findingsNamed("Hello there, what is AGLC4?", findings), []);
});
