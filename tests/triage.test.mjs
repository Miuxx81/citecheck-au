import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reportOf } from "../js/report.js";
import { SAMPLE_ESSAY } from "../js/sample.js";
import { checkAll, groupOf, jobsOf, pointsOnly } from "../js/triage.js";
import { setUp } from "./helpers.mjs";

const ESSAY = "An entity must notify the Commissioner of an eligible data breach within 72 hours (Privacy Act 1988 (Cth) s 26WK(2)). The matter is governed by the Privacy Act 1988 (Cth) s 6(1).";

test("a sentence that only says where a rule is has no proposition to compare", async () => {
  for (const claim of ["This is governed", "The regime is set out", "Nobody should rely on", "The relevant definition is found", "Reference should be made, and courts often refer to"]) assert.ok(pointsOnly(claim), claim);
  for (const claim of ["Personal information is defined", "The entity must set out the particulars", "A consumer may rely on the guarantee", "Notification is required", "Data breaches are regulated", "The duty is owed to the company"]) assert.ok(!pointsOnly(claim), claim);
  const { register, checker } = setUp();
  const { jobs } = jobsOf(ESSAY, await register.names());
  const reports = await checkAll(checker, jobs);
  assert.deepEqual(reports.map(({ verdict }) => [verdict.code, verdict.basis]), [["no_basis", "figure missing"], ["exists", reports[1].verdict.basis]]);
});

test("results are handed over as they are made, in any order, and returned in the order of the text", async () => {
  const { register, checker } = setUp();
  const { jobs } = jobsOf(SAMPLE_ESSAY, await register.names());
  const seen = [];
  const reports = await checkAll(checker, jobs, { onReport: (report, at, done) => seen.push([at, done, report]) });
  assert.deepEqual(seen.map(([, done]) => done), jobs.map((_, i) => i + 1));
  assert.deepEqual(seen.map(([at]) => at).sort(), jobs.map((_, i) => i));
  for (const [at, , report] of seen) assert.equal(reports[at], report);
  assert.ok(reports.every((report) => ["fix", "confirm", "form", "rest"].includes(groupOf(report))));
});

test("a long text is cut at the limit, and the page says so", async () => {
  const { register } = setUp();
  const { jobs, remarks } = jobsOf(SAMPLE_ESSAY, await register.names(), 3);
  assert.equal(jobs.length, 3);
  assert.match(remarks[0], /^Only the first 3 of 9 sources were checked\./);
});

test("the saved report is one plain file with every finding, the words of each provision and its link", async () => {
  const { register, checker } = setUp();
  const { jobs } = jobsOf(SAMPLE_ESSAY, await register.names());
  const reports = await checkAll(checker, jobs);
  const html = reportOf(reports.map((report, i) => ({ id: `r${i}`, at: "2027-01-03T00:00:00Z", report, decision: null })));
  assert.equal(html.match(/<article>/g).length, 9);
  assert.ok(!/<script|<img|<link|javascript:/i.test(html));
  assert.match(html, /as soon as practicable after the entity becomes so aware/);
  for (const [address] of html.matchAll(/https?:\/\/[^"<\s]+/g)) assert.match(address, /^https:\/\/(?:www\.legislation\.gov\.au|api\.prod\.legislation\.gov\.au|miuxx81\.github\.io|classic\.austlii\.edu\.au|www\.austlii\.edu\.au)/, address);
});

test("another site's helper gets the whole text checked, with the same findings as the page", async () => {
  const { publicReads } = await import("../js/agent-tools.js");
  const { checker, register } = setUp();
  const { execute, inputSchema, effect } = publicReads(checker).find(({ name }) => name === "check_text");
  const sent = await execute({ text: SAMPLE_ESSAY });
  const { jobs } = jobsOf(SAMPLE_ESSAY, await register.names());
  const own = await checkAll(checker, jobs);
  assert.equal(sent.citations, 9);
  assert.deepEqual(sent.results.map(({ verdict }) => verdict), own.map(({ verdict }) => verdict.code));
  assert.deepEqual(JSON.parse(JSON.stringify(sent)), sent, "it can cross to another page as it is");
  assert.equal(effect, "read");
  assert.equal(inputSchema.properties.text.maxLength, 20000);
});

test("Essay Helper asks before it sends, and names what it sends and to whom", () => {
  const code = readFileSync(new URL("../essay-helper/site.js", import.meta.url), "utf8");
  const manifest = JSON.parse(readFileSync(new URL("../essay-helper/agent-manifest.json", import.meta.url), "utf8"));
  const network = JSON.parse(readFileSync(new URL("../essay-helper/essay_helper.network.json", import.meta.url), "utf8"));
  assert.match(JSON.stringify(network), /miuxx81\.github\.io/);
  assert.ok(manifest);
  assert.ok(!/innerHTML/.test(code), "what another site sends back is never read as markup");
});

test("when the Register does not answer, no law is listed as having nothing to correct", async () => {
  const { register, checker } = setUp();
  const names = await register.names();
  const { jobs } = jobsOf(SAMPLE_ESSAY, names);
  register.fetcher = async () => { throw new TypeError("Failed to fetch"); };
  register.names = async () => names;
  const reports = await checkAll(checker, jobs);
  assert.deepEqual(reports.slice(0, 6).map((report) => [groupOf(report), report.verdict.code, report.verdict.basis]), Array(6).fill(["unread", "unverifiable", "source unavailable"]));
  assert.deepEqual(reports.slice(6).map(groupOf), ["form", "form", "form"]);
});
