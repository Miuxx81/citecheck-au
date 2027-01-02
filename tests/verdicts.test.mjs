// The rules that matter most: what may be called "directly supported", and what may not.
import assert from "node:assert/strict";
import { test } from "node:test";
import { quoteAppears } from "../js/support.js";
import { setUp } from "./helpers.mjs";

const { check } = setUp();
const S26WK = "Privacy Act 1988 (Cth) s 26WK(2)";
const CASES = [
  // [claim, citation, verdict, basis]
  ["An APP entity must not do an act, or engage in a practice, that breaches an Australian Privacy Principle.", "Privacy Act 1988 (Cth) s 15", "direct", "close wording"],
  // Right in substance, but it leaves out words. A person decides.
  ["An entity must prepare a statement and give a copy of the statement to the Commissioner as soon as practicable.", S26WK, "inferred", "words left out"],
  ["Trade among the States “shall be absolutely free”.", "Constitution s 92", "direct", "verbatim"],
  ["A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.", "Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "direct", "close wording"],
  ["Justices of the High Court retire at 70 years.", "Constitution s 72", "inferred", null],
  // A figure the Act does not have.
  ["An entity must notify the Commissioner of an eligible data breach within 72 hours.", S26WK, "no_basis", "figure missing"],
  ["The maximum penalty for a person other than a body corporate is $50 million.", "Privacy Act 1988 (Cth) s 13G(2)", "no_basis", "figure missing"],
  // "Must" is not "may".
  ["A court must have regard to the number of individuals affected by the interference with privacy.", "Privacy Act 1988 (Cth) s 13G(1B)", "no_basis", "different force"],
  ["An APP entity may use personal information for a secondary purpose without the consent of the individual.", "Privacy Act 1988 (Cth) sch 1 cl 6.1", "inferred", "different force"],
  // The same words with the people swapped.
  ["The Commissioner must prepare a statement and give a copy of the statement to the entity as soon as practicable.", S26WK, "inferred", null],
  // A condition left out.
  ["An APP entity must not use or disclose personal information for a secondary purpose.", "Privacy Act 1988 (Cth) sch 1 cl 6.1", "inferred", null],
  // An exact quotation with its meaning turned round by the words outside it.
  ["An entity is not required to “prepare a statement that complies with subsection (3)”.", S26WK, "no_basis", "different force"],
  ["The Commissioner must “prepare a statement that complies with subsection (3)”.", S26WK, "inferred", null],
  ["An APP entity may “use or disclose the information for another purpose”.", "Privacy Act 1988 (Cth) sch 1 cl 6.1", "inferred", "different force"],
  ["Entities “use or disclose the information for another purpose”.", "Privacy Act 1988 (Cth) sch 1 cl 6.1", "inferred", null],
  ["The entity must “prepare a statement that complies with subsection (3)”.", S26WK, "direct", "verbatim"],
  // Words nobody enacted.
  ["The entity must act “without undue delay and in any event”.", S26WK, "no_basis", "quotation missing"],
  // Right rule, wrong place.
  ["A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.", "Competition and Consumer Act 2010 (Cth) s 18", "no_basis", null],
];
for (const [claim, citation, verdict, basis] of CASES) {
  test(`${verdict}: ${claim} [${citation}]`, async () => {
    const report = await check(citation, claim);
    assert.equal(report.verdict.code, verdict, report.verdict.reasons.join(" "));
    if (basis) assert.equal(report.verdict.basis, basis);
  });
}

// Found in January 2027 in answers written by AI models: right propositions that the site called "no basis found".
test("a span of paragraphs is read to its end", async () => {
  const { lines } = (await check("Privacy Act 1988 (Cth) s 26WK(2)(a)–(b)", "")).text.length ? { lines: (await check("Privacy Act 1988 (Cth) s 26WK(2)(a)–(b)", "")).text } : { lines: [] };
  assert.ok(lines.some(({ path }) => path.includes("a")) && lines.some(({ path }) => path.includes("b")), "both paragraphs are shown");
  assert.equal((await check("Privacy Act 1988 (Cth) s 26WK(2)(a)–(z)", "")).verdict.code, "no_basis");
  assert.match((await check("Privacy Act 1988 (Cth) s 26WK(2)(a)–(z)", "")).verdict.reasons.join(" "), /Part of .*\(z\) does not\. It has \(a\), \(b\)/);
});
test("what a provision does not ask for, and what a court may restrain, are not read as “must” and “must not”", async () => {
  const basis = async (claim, citation) => (await check(citation, claim)).verdict.basis;
  assert.equal((await check(S26WK, "The entity must notify the Commissioner, but this subsection does not impose a 72-hour deadline.")).verdict.code, "inferred");
  assert.equal(await basis("The entity need not prepare a statement that complies with subsection (3).", S26WK), "different force");
  assert.equal((await check(S26WK, "An “eligible data breach” must be notified to the Commissioner.")).verdict.code, "inferred", "the heading of the section in quotation marks");
});

test("anything short of an exact quotation asks for a person", async () => {
  for (const [claim, citation, , basis] of CASES) {
    if (basis === "verbatim") continue;
    assert.equal((await check(citation, claim)).verdict.needsReview, true, claim);
  }
});

test("points to where the words really are", async () => {
  const wrong = await check("Competition and Consumer Act 2010 (Cth) s 18", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.");
  assert.equal(wrong.elsewhere[0].pin, "sch 2 s 18(1)");
  const quoted = await check("Privacy Act 1988 (Cth) s 26WL(2)", "The entity must act “as soon as practicable after the entity becomes so aware”.");
  assert.equal(quoted.verdict.code, "no_basis");
  assert.ok(quoted.elsewhere.some((found) => found.exact && found.pin.startsWith("s 26WK")));
});

test("quotations: exact words, ellipses and marked changes only", () => {
  const law = "(2) The entity must: (a) both: (i) prepare a statement that complies with subsection (3); and";
  assert.ok(quoteAppears("prepare a statement that complies", law));
  assert.ok(quoteAppears("[t]he entity must … prepare a statement", law));
  assert.ok(!quoteAppears("prepare the statement that complies", law));
  assert.ok(!quoteAppears("prepare a statement … the entity must", law), "order matters");
  assert.ok(!quoteAppears("pare a statement", law), "whole words only");
});

test("a multiple that the provision does not have is a missing figure", async () => {
  const { check } = setUp();
  for (const claim of ["A claimant may recover three times the amount of the loss or damage.", "A claimant may recover treble damages.", "A claimant may recover twice the amount of the loss or damage."]) {
    const { verdict } = await check("Competition and Consumer Act 2010 (Cth) sch 2 s 236(1)", claim);
    assert.equal(verdict.code, "no_basis", claim);
    assert.equal(verdict.basis, "figure missing", claim);
  }
  assert.notEqual((await check("Competition and Consumer Act 2010 (Cth) sch 2 s 236(1)", "The claimant may recover the amount of the loss or damage.")).verdict.code, "no_basis");
});

test("a right but general proposition is for a person to confirm. A provision on another matter has no basis", async () => {
  const checker = setUp();
  const of = async (citation, claim) => (await checker.check(citation, claim)).verdict;
  for (const claim of ["Organisations must tell the regulator about serious breaches.", "The Act imposes notification obligations.", "A company must inform the privacy regulator promptly."]) {
    const { code, basis, meaning } = await of("Privacy Act 1988 (Cth) s 26WK(2)", claim);
    assert.deepEqual([code, basis], ["inferred", "few words in common"], claim);
    assert.match(meaning, /^The citation exists\. .*read it and confirm\.$/);
  }
  for (const claim of ["Directors must lodge tax returns on time.", "A person must not engage in misleading conduct."]) assert.equal((await of("Privacy Act 1988 (Cth) s 26WK(2)", claim)).code, "no_basis", claim);
});
test("s 18 of the Act points to s 18 of the Australian Consumer Law", async () => {
  const checker = setUp();
  const law = "Competition and Consumer Act 2010 (Cth) s 18";
  assert.deepEqual((await checker.check(law)).namesake, { pin: "sch 2 s 18", heading: "Misleading or deceptive conduct", schedule: "The Australian Consumer Law", here: "Meetings of Commission" });
  for (const claim of ["Misleading conduct is prohibited.", "Businesses must not deceive consumers."]) {
    const { verdict, elsewhere } = await checker.check(law, claim);
    assert.equal(verdict.code, "no_basis", claim);
    assert.match(elsewhere[0].pin, /^sch 2 s 18/, claim);
  }
  assert.equal((await checker.check("Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)")).namesake, null);
});
