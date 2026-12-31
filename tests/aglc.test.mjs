import assert from "node:assert/strict";
import { test } from "node:test";
import { austliiLink, checkForm } from "../js/aglc.js";
import { parseCitation } from "../js/citation.js";

const form = (text, known) => checkForm(parseCitation(text), known);
const rules = (text, known) => form(text, known).issues.filter((issue) => issue.level === "fix").map((issue) => issue.rule);

test("a correct citation needs no fix", () => {
  for (const text of ["*Privacy Act 1988* (Cth) s 26WK(2)", "Privacy Act 1988 (Cth) ss 5–7", "Competition and Consumer Act 2010 (Cth) sch 2 s 18", "Mabo v Queensland (No 2) (1992) 175 CLR 1, 42", "Smith v Jones [2015] FCA 12, [45]–[47]"]) {
    assert.deepEqual(rules(text), [], text);
  }
});

test("writes the citation the AGLC4 way", () => {
  const table = [
    ["privacy act 1988, Section 26WK (2)", { name: "Privacy Act 1988" }, "*Privacy Act 1988* (Cth) s 26WK(2)"],
    ["Privacy Act 1988 (CTH) s.6", null, "*Privacy Act 1988* (Cth) s 6"],
    ["Privacy Act 1988 (Cth) ss 26WK-26WL and 13G", null, "*Privacy Act 1988* (Cth) ss 26WK–26WL, 13G"],
    ["Corporations Act 2001 (Cth) s 180(1)(a) and (b)", null, "*Corporations Act 2001* (Cth) ss 180(1)(a), (b)"],
    ["Privacy Act 1988 (Cth) sub-section 6(1)", null, "*Privacy Act 1988* (Cth) s 6(1)"],
    ["Smith vs Jones [2015] FCA 12 at 45-47", null, "*Smith v Jones* [2015] FCA 12, [45]–[47]"],
    ["Mabo v Queensland (No 2) [1992] 175 CLR 1 at 42", null, "*Mabo v Queensland (No 2)* (1992) 175 CLR 1, 42"],
  ];
  for (const [text, known, want] of table) assert.equal(form(text, known).corrected, want);
});

test("names the rule for each fix", () => {
  assert.ok(rules("Privacy Act 1988 s 6").includes("3.1.3"));
  assert.ok(rules("*Privacy Act* 1988 (Cth) s 6").includes("3.1.2"));
  assert.ok(rules("Privacy Act 1988 (Cth) ss 5-7").includes("3.1.5"));
  assert.ok(rules("Mabo v Queensland (No 2) [1992] 175 CLR 1").includes("2.2.1"));
});

test("a neutral citation from before the court gave them is flagged", () => {
  assert.ok(rules("Mabo v Queensland (No 2) [1992] HCA 23").includes("2.3.1"));
  assert.ok(!rules("Smith v Jones [1998] HCA 1").includes("2.3.1"));
});

test("an AustLII link is built from the citation alone", () => {
  assert.equal(austliiLink(parseCitation("Smith v Jones [2015] NSWCA 12")), "https://www.austlii.edu.au/cgi-bin/viewdoc/au/cases/nsw/NSWCA/2015/12.html");
  assert.equal(austliiLink(parseCitation("Privacy Act 1988 (Cth) s 6")), null);
});
