import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCitation } from "../js/citation.js";
import { locate, parseAct } from "../js/statute.js";
import { file, realConstitution } from "./helpers.mjs";

const find = (act, text) => { const cite = parseCitation(text); return locate(act, cite.pins[0], cite.definition); };
const last = (located) => located.lines.at(-1).text;

test("the real Constitution file: every section but the repealed 127, and the covering clauses apart", async () => {
  const act = await realConstitution();
  const sections = act.provisions.filter((p) => !p.covering && !p.schedule).map((p) => p.number);
  assert.equal(act.provisions.filter((p) => p.covering).length, 9);
  // Section 127 was repealed after the 1967 referendum. Section 105A came in 1929.
  const want = Array.from({ length: 128 }, (_, i) => String(i + 1)).filter((n) => n !== "127").concat("105A").sort();
  assert.deepEqual([...sections].sort(), want);
  assert.equal(find(act, "Constitution s 129").status, "no_provision");
});

test("the real Constitution file: placita are told apart", async () => {
  const act = await realConstitution();
  assert.match(last(find(act, "Constitution s 51(xx)")), /^Foreign corporations/);
  assert.match(last(find(act, "Constitution s 51(xxix)")), /^External affairs/);
  assert.equal(find(act, "Constitution s 51(xl)").status, "no_subprovision");
  assert.match(find(act, "Constitution s 51(xx)").lines[0].text, /shall.*have power to make laws/, "keeps the opening words");
});

const privacy = () => parseAct([{ path: "p", html: file("tests/fixtures/privacy-act-1988.excerpt.html") }]);
const consumer = () => parseAct([{ path: "c", html: file("tests/fixtures/competition-and-consumer-act-2010.excerpt.html") }]);

test("finds a paragraph and where it sits", () => {
  const found = find(privacy(), "Privacy Act 1988 (Cth) s 26WK(2)(a)(ii)");
  assert.equal(last(found), "give a copy of the statement to the Commissioner; and");
  assert.match(found.trail.join(" / "), /Part IIIC.*Division 3.*Section 26WK/);
});

test("a section and a schedule clause with one number are different provisions", () => {
  const act = consumer();
  assert.match(find(act, "Competition and Consumer Act 2010 (Cth) s 18").heading, /Meetings/);
  assert.match(find(act, "Competition and Consumer Act 2010 (Cth) sch 2 s 18").heading, /Misleading/);
});

test("finds a definition with its paragraphs, and only that one", () => {
  const found = find(privacy(), "Privacy Act 1988 (Cth) s 6(1) (definition of ‘personal information’)");
  assert.match(found.lines[0].text, /^personal information means/);
  assert.ok(found.lines.length >= 3);
  assert.ok(found.lines.every((line) => line.definition === "personal information"));
  assert.equal(find(privacy(), "Privacy Act 1988 (Cth) s 6(1) (definition of ‘unicorn’)").status, "no_definition");
});

test("reads a privacy principle's own numbering", () => {
  assert.match(find(privacy(), "Privacy Act 1988 (Cth) sch 1 cl 6.1").lines[0].text, /^If an APP entity holds/);
});

test("stops at the endnotes", () => {
  assert.ok(!privacy().provisions.at(-1).lines.some((line) => /26WK amended/.test(line.text)));
});

test("a long section number is read, and an unnumbered heading is not counted as missing", () => {
  const act = parseAct([{ path: "a", html: '<p class="TOC5">44ZZOAAA Information</p><p class="TOC5">Overview of the principles</p><p class="ActHead5">44ZZOAAA  Information</p><p class="subsection">(1) The Commission must publish it.</p>' }]);
  assert.equal(act.listed, 1);
  assert.equal(act.provisions[0].number, "44ZZOAAA");
});

test("closing words in the middle of a list do not cut the rest of it off", () => {
  const act = consumer();
  for (const sub of ["(f)", "(g)", "(n)"]) assert.equal(find(act, `Competition and Consumer Act 2010 (Cth) sch 2 s 29(1)${sub}`).status, "found", sub);
  assert.match(last(find(act, "Competition and Consumer Act 2010 (Cth) sch 2 s 29(1)(f)")), /^relating to goods or services/);
});

test("a Cyrillic letter in a label is read as the Latin one it looks like", () => {
  const act = parseAct([{ path: "a", html: '<p class="ActHead5">34B  Papers</p><p class="subsection">(1) A reference to:</p><p class="paragraph">(\u0430) presentation; or</p><p class="paragraph">(b) tabling;</p>' }]);
  assert.deepEqual(act.provisions[0].lines.map((line) => line.path.join(".")), ["1", "1.a", "1.b"]);
});

test("the words that close a paragraph, and “unless” above it, stay with it", () => {
  const html = ["ActHead5|18  Messages must have an unsubscribe facility", "subsection|(1) A person must not send a message that:", "paragraph|(a) has an Australian link;", "subsection2|unless:", "paragraph|(c) the message includes a statement; and", "paragraph|(e) the address can receive:", "paragraphsub|(i) the recipient’s message; and", "paragraphsub|(ii) similar messages;", "subsection2|at all times during a period of at least 30 days; and", "paragraph|(f) the address is lawful."]
    .map((line) => line.split("|")).map(([cls, text]) => `<p class="${cls}">${text}</p>`).join("");
  const act = parseAct([{ path: "x", html }]);
  const at = (subs, to) => locate(act, { unit: "s", number: "18", subs, to: to && { number: null, subs: to }, within: {} }).lines.map((line) => line.text).join(" ");
  assert.match(at(["1", "e"]), /^A person must not send a message that: unless: the address can receive: .* similar messages; at all times during a period of at least 30 days; and$/);
  assert.match(at(["1", "c"], ["e"]), /^A person must not .* unless: the message includes .* 30 days; and$/);
  assert.ok(!/30 days|unless/.test(at(["1", "a"])), "and with no other");
});
