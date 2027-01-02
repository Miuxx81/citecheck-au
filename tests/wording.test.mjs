// One set of words for the findings, everywhere they appear, and test results that match the tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { VERDICTS } from "../js/support.js";
import { CASES } from "./evaluation/cases.mjs";
import { FINAL } from "./evaluation/final.mjs";
import { UNSEEN } from "./evaluation/unseen.mjs";
import { file, newDesk, setUp } from "./helpers.mjs";

const LABELS = ["Directly supported", "Inferred", "No basis found", "Cannot verify"];
const pages = ["index.html", "method.html", "README.md", "citecheck_au.hocon", "essay-helper/essay_helper.hocon", "js/app.js", "js/checker.js", "js/support.js", "js/desk.js", "js/agent-tools.js"];

test("the page, the method page, the README and the agents use the same four findings", () => {
  assert.deepEqual(Object.values(VERDICTS).map((one) => one.label), LABELS);
  assert.deepEqual([...file("method.html").matchAll(/<div data-verdict="\w+"><dt>([^<]+)</g)].map((match) => match[1]), LABELS);
  assert.deepEqual([...file("README.md").split("## Test results")[0].matchAll(/^\| ([A-Z][\w ]+) \| /gm)].map((match) => match[1]).filter((label) => label !== "Finding"), LABELS);
  for (const name of ["citecheck_au.hocon", "essay-helper/essay_helper.hocon"]) assert.ok(file(name).includes(LABELS.join(", ").toLowerCase()), name);
  for (const name of pages) assert.ok(!/act not found|partially supported|partly supported|unsupported|not supported/i.test(file(name)), name);
});

test("a check without a proposition says that it is not a finding", async () => {
  const { desk } = newDesk();
  const { report } = await desk.check({ citation: "Constitution s 92" });
  assert.match(report.verdict.label, /^No finding/);
  assert.match(desk.rows()[0].Finding, /^No finding/);
});

test("the first screen says what is not checked, and what is needed", () => {
  const page = file("index.html");
  const top = page.split("<form")[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(top, /Form Every kind of source in AGLC4\. Content Commonwealth legislation only, against the official text\. Cases, State and Territory law and secondary sources are not opened\. No account or AI key needed\./);
  assert.match(page, /Leave blank for today’s law\./);
  assert.match(page, /<h2 id="example-title">Example check<\/h2>/);
});

test("an inferred finding says first that the citation exists, and never that the proposition is right", async () => {
  const checker = setUp();
  const leads = new Map();
  for (const claim of ["It is unlawful for a person, in trade or commerce, to engage in conduct that is misleading or deceptive.", "A person must not engage in conduct that is misleading or deceptive.", "A person must not, in trade or commerce, engage in conduct that is misleading, deceptive or careless."]) {
    const { verdict } = await checker.check("Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", claim);
    assert.equal(verdict.code, "inferred", claim);
    leads.set(verdict.basis, verdict.meaning);
  }
  assert.deepEqual([...leads.keys()], ["own words", "words left out", "words added"]);
  for (const lead of leads.values()) assert.match(lead, /^The citation exists\./);
  assert.ok(!/not confirmed|sound|correct/i.test([...leads.values(), VERDICTS.inferred.meaning].join(" ")));
});

test("words that the proposition states in another way are not also called omitted", async () => {
  const report = await setUp().check("Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "It is unlawful for a person, in trade or commerce, to engage in conduct that is misleading or deceptive.");
  assert.deepEqual(report.verdict.reasons, ["Paraphrase: “unlawful” for “must not”."]);
  assert.deepEqual(report.omitted, []);
});

test("the published test results match the test sets", () => {
  const method = file("method.html");
  const sets = [CASES, UNSEEN, FINAL];
  const count = (set, ...kinds) => set.filter(([kind]) => kinds.includes(kind)).length;
  for (const set of sets) assert.ok(method.includes(`<td>${count(set, "supported")}</td><td>${count(set, "false", "overstated")}</td><td>${count(set, "absent")}</td>`), `${set.length}`);
  const all = sets.flat();
  assert.ok(method.includes(`${all.length} propositions on 36 laws: ${count(all, "supported")} correct, ${count(all, "false")} wrong, ${count(all, "overstated")} overstated, ${count(all, "absent")} with a pinpoint that does not exist`));
  assert.match(method, /not an accuracy rate/);
});

test("the example on the first screen is what the checker finds", async () => {
  const example = file("index.html").match(/<article id="example"[\s\S]*?<\/article>/)[0].replace(/<[^>]+>/g, "\n");
  const [claim, title, pin, quote] = [/A person must not.*deceptive\.\n/, /Competition and Consumer Act 2010/, /s 18$/m, /A person must not.*deceive\./].map((pattern) => example.match(pattern)[0].trim());
  const report = await setUp().check(`${title} (Cth) ${pin}`, claim);
  assert.ok(example.includes(report.verdict.label));
  assert.match(report.location.heading, /Meetings of Commission/);
  assert.equal(report.elsewhere[0].pin, "sch 2 s 18(1)");
  assert.ok(report.elsewhere[0].text.includes(quote));
});
