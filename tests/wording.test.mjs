// One set of words for the findings, everywhere they appear, and test results that match the tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { SAMPLE_ESSAY } from "../js/sample.js";
import { VERDICTS } from "../js/support.js";
import { GROUPS, checkAll, jobsOf } from "../js/triage.js";
import { CASES } from "./evaluation/cases.mjs";
import { FINAL } from "./evaluation/final.mjs";
import { UNSEEN } from "./evaluation/unseen.mjs";
import { shared, table } from "../evaluation/tables.mjs";
import { file, newDesk, setUp } from "./helpers.mjs";

const LABELS = ["Directly supported", "Inferred", "No basis found", "Cannot verify"];
const pages = ["index.html", "method.html", "README.md", "citecheck_au.hocon", "essay-helper/essay_helper.hocon", "js/app.js", "js/view.js", "js/checker.js", "js/support.js", "js/desk.js", "js/agent-tools.js"];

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
  const first = file("index.html").split('<section id="record"')[0].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  assert.match(first, /Commonwealth legislation is checked against its official text\. Cases, State and Territory law and secondary sources are checked for AGLC4 form only\./);
  assert.match(first, /No account or key needed\. Your text stays in this browser\. The Register receives only the names of laws\./);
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

test("the sample essay on the first screen is what the checker finds", async () => {
  const { checker, register } = setUp();
  const { jobs } = jobsOf(SAMPLE_ESSAY, await register.names());
  const reports = await checkAll(checker, jobs);
  assert.deepEqual(reports.map((report) => [report.place, report.verdict.code, report.verdict.basis]), [
    ["1", "no_basis", "different topic"], ["2", "inferred", "few words in common"], ["3", "no_basis", "figure missing"], ["4", "no_basis", "another year"], ["5", "no_basis", "title not found"],
    ["6", "direct", "verbatim"], ["7", "unverifiable", "case law"], ["8", "unverifiable", "other source"], ["9", "unverifiable", "repeat reference"]]);
  // The counts that the page, the report, the video and the submission give.
  assert.deepEqual(GROUPS.map(({ id, title }) => `${reports.filter(({ verdict }) => verdict.code === id).length} ${title}`), ["4 No basis found", "1 Inferred", "3 Cannot verify", "1 Directly supported", "0 No proposition"]);
  const [, claim, cite, found] = file("index.html").match(/<article id="example"[\s\S]*?<p class="law">(.*?)\.<\/p>\s*<p class="cited">(.*?)\.<\/p>\s*<p class="why">The Act says “(.*?)”\.<\/p>/);
  const report = reports.find(({ input }) => input.claim === claim);
  assert.equal(report.verdict.code, "no_basis");
  assert.ok(report.input.citation.startsWith(cite.replace(/<[^>]+>/g, "")));
  assert.ok(report.verdict.reasons.join(" ").includes(`“${found}”`));
});

test("the report on AI answers gives the figures that its data gives", () => {
  const report = file("evaluation/README.md");
  for (const row of [...table(), ...table(shared)]) assert.ok(report.includes(row), row);
  assert.deepEqual(shared, ["q04", "q05", "q06", "q07", "q09", "q10"]);
});

test("the page asks for all its code at once, and not file after file", () => {
  const needed = new Set();
  const follow = (path) => { for (const [, next] of file(path).matchAll(/^import [^;]*? from "([^"]+)"/gm)) { const at = new URL(next, `http://site/${path}`).pathname.slice(1); if (!needed.has(at)) { needed.add(at); follow(at); } } };
  follow("js/app.js");
  const asked = [...file("index.html").matchAll(/rel="modulepreload" href="([^"]+)"/g)].map(([, path]) => path);
  assert.deepEqual(asked.sort(), [...needed].sort());
});
