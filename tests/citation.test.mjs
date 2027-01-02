import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPin, parseCitation, splitCitations } from "../js/citation.js";

const pins = (text) => parseCitation(text).pins.map(formatPin);

test("reads an Act, its year, jurisdiction and pinpoint", () => {
  const cite = parseCitation("12 See Privacy Act 1988 (Cth) s 26WK(2)(a)(i).");
  assert.equal(cite.type, "legislation");
  assert.equal(`${cite.title}|${cite.year}|${cite.jurisdiction}`, "Privacy Act|1988|Cth");
  assert.deepEqual(cite.pins[0].subs, ["2", "a", "i"]);
});

test("reads pinpoints the way people type them", () => {
  assert.deepEqual(pins("Privacy Act 1988 (Cth), section 6 (1)"), ["s 6(1)"]);
  assert.deepEqual(pins("s 6(1) of the Privacy Act 1988 (Cth)"), ["s 6(1)"]);
  assert.deepEqual(pins("Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)"), ["sch 2 s 18(1)"]);
  assert.deepEqual(pins("Privacy Act 1988 (Cth) ss 26WK-26WL and 13G"), ["ss 26WK–26WL", "s 13G"]);
  assert.deepEqual(pins("Corporations Act 2001 (Cth) s 180(1)(a) and (b)"), ["s 180(1)(a)", "s 180(1)(b)"]);
  assert.deepEqual(pins("Privacy Act 1988 (Cth) s 6(1), (2)"), ["s 6(1)", "s 6(2)"]);
  assert.deepEqual(pins("Privacy Act 1988 (Cth) pt IIIC div 3"), ["pt IIIC div 3"]);
});

test("a hyphen inside a section number is not a span", () => {
  assert.deepEqual(pins("Income Tax Assessment Act 1997 (Cth) s 6-5"), ["s 6-5"]);
  assert.equal(parseCitation("Corporations Act 2001 (Cth) ss 180–4").pins[0].to.full, "184");
});

test("reads a definition pinpoint and the Constitution", () => {
  assert.equal(parseCitation("Privacy Act 1988 (Cth) s 6(1) (definition of ‘personal information’)").definition.term, "personal information");
  assert.equal(parseCitation("Australian Constitution s 51(xx)").constitution, true);
});

test("tells cases from legislation", () => {
  assert.equal(parseCitation("Mabo v Queensland (No 2) (1992) 175 CLR 1, 42").form, "reported");
  assert.equal(parseCitation("Smith v Jones [2015] FCA 12, [45]").form, "neutral");
});

test("says so when it cannot read something", () => {
  assert.equal(parseCitation("hello world").type, "unknown");
  assert.equal(parseCitation("").type, "empty");
  assert.equal(parseCitation("Privacy Act (Cth) s 6").yearMissing, true);
});

test("splits a footnote with several sources", () => {
  assert.equal(splitCitations("Privacy Act 1988 (Cth) s 6; Mabo v Queensland (No 2) (1992) 175 CLR 1.").length, 2);
});

test("a jurisdiction after the Constitution does not hide the pinpoint", () => {
  assert.deepEqual(pins("Constitution (Cth) s 51(xx)"), ["s 51(xx)"]);
});
