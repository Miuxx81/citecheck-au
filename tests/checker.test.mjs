import assert from "node:assert/strict";
import { test } from "node:test";
import { parseCitation } from "../js/citation.js";
import { API } from "../js/frl.js";
import { locate, parseAct } from "../js/statute.js";
import { assess } from "../js/support.js";
import { newDesk, setUp } from "./helpers.mjs";

test("an Act that is not on the Register", async () => {
  const report = await setUp().check("Privacy Protection Act 1997 (Cth) s 12");
  assert.equal(report.verdict.code, "no_basis");
  assert.equal(report.verdict.basis, "title not found");
  assert.equal(report.text.length, 0);
});

test("a failed suggestion does not change the finding", async () => {
  const report = await setUp({ noSuggestions: true }).check("Privacy Protection Act 1997 (Cth) s 12");
  assert.equal(report.verdict.code, "no_basis");
});

test("a wrong year suggests the right Act and does not switch to it", async () => {
  const report = await setUp().check("Privacy Act 1998 (Cth) s 6");
  assert.equal(report.verdict.code, "no_basis");
  assert.match(report.verdict.reasons.join(" "), /Privacy Act 1988/);
});

test("without a jurisdiction, a missing title is unknown, not wrong", async () => {
  assert.equal((await setUp().check("Residential Tenancies Act 2010 s 5")).verdict.code, "unverifiable");
});

test("a pinpoint that does not exist, with what does", async () => {
  const { check } = setUp();
  assert.match((await check("Privacy Act 1988 (Cth) s 26WK(9)")).verdict.reasons[0], /exists\. s 26WK\(9\) does not\. It has \(1\), \(2\), \(3\), \(4\)/);
  assert.equal((await check("Privacy Act 1988 (Cth) s 999")).verdict.basis, "pinpoint not found");
});

test("sources it cannot read are never called wrong", async () => {
  const { check } = setUp();
  for (const citation of ["Mabo v Queensland (No 2) (1992) 175 CLR 1", "Crimes Act 1900 (NSW) s 18", "Example Bill 2026 (Cth) cl 4", "hello world", "Evidence Protection Act (Cth) s 6"]) {
    assert.equal((await check(citation, "Anything at all is true here.")).verdict.code, "unverifiable", citation);
  }
});

test("when the Register is down, the verdict is “cannot verify”", async () => {
  for (const changes of [{ down: true }, { error: 500 }, { error: 429 }]) {
    const report = await setUp(changes).check("Privacy Act 1988 (Cth) s 6(1)", "An entity must do something.");
    assert.equal(report.verdict.code, "unverifiable");
    assert.match(report.verdict.reasons.join(" "), /not a finding about the citation/);
  }
});

test("a failed request is not remembered", async () => {
  const { check, fake } = setUp({ down: true });
  assert.equal((await check("Privacy Act 1988 (Cth) s 15")).verdict.code, "unverifiable");
  fake.changes.down = false;
  assert.equal((await check("Privacy Act 1988 (Cth) s 15")).verdict.code, "exists");
});

test("reads the web text when the EPUB will not open", async () => {
  assert.equal((await setUp({ brokenEpub: true }).check("Privacy Act 1988 (Cth) s 26WK(2)")).verdict.code, "exists");
});

test("warns when amendments have started that the text does not have", async () => {
  const report = await setUp().check("Privacy Act 1988 (Cth) s 15");
  const notice = report.notices.find((item) => /not yet in this text/.test(item.text));
  assert.match(notice.text, /1 January 2027/);
  assert.equal(report.verdict.needsReview, true);
});

test("a renamed Act is found and the old name explained", async () => {
  const report = await setUp().check("Trade Practices Act 1974 (Cth) s 45");
  assert.match(report.notices[0].text, /Formerly “Trade Practices Act 1974”, until 1 January 2011/);
  assert.match(report.form.corrected, /^\*Trade Practices Act 1974\*/, "the citation keeps the name the writer used");
});

test("a repealed Act is flagged", async () => {
  const report = await setUp().check("Old Example Act 1990 (Cth) s 15");
  assert.ok(report.notices.some((item) => /Repealed/.test(item.text)));
});

test("a date before the law existed", async () => {
  assert.equal((await setUp().check("Privacy Act 1988 (Cth) s 6", "", "1980-01-01")).verdict.basis, "no text for that date");
});

test("sections lost in reading are reported, not hidden", async () => {
  const { register, check } = setUp();
  const read = register.parseAct;
  register.parseAct = (documents) => ({ ...read(documents), listed: 9999 });
  assert.ok((await check("Privacy Act 1988 (Cth) s 15")).notices.some((item) => /listed sections were read/.test(item.text)));
});

test("only the Register is contacted, and the claim never leaves the page", async () => {
  const { check, fake } = setUp();
  const secret = "zebracrossing confidential client matter";
  await check("Privacy Act 1988 (Cth) s 26WK(2)", `An entity must tell the ${secret}.`);
  await check("Mabo v Queensland (No 2) [1992] HCA 23", secret);
  assert.ok(fake.log.length > 0);
  for (const address of fake.log) {
    assert.ok(address.startsWith(API), address);
    assert.ok(!/zebra|confidential|austlii/i.test(address), address);
  }
});

test("an old name is found without the Register's slow search", async () => {
  const site = setUp();
  const listed = await site.check("Trade Practices Act 1974 (Cth) s 18", "");
  assert.match(listed.notices.map((notice) => notice.text).join(" "), /Formerly “Trade Practices Act 1974”, until 1 January 2011/);
  // A name that the site's list does not have: renamed since the list was made.
  site.register.today = () => "2028-01-01";
  const fresh = await site.register.findTitle("Lately Renamed Act 1991");
  assert.equal(fresh.title.name, "Newly Named Act 2026");
  assert.equal(site.fake.log.filter((address) => /\/versions\?/.test(address)).length, 0);
});

test("the version and its files are asked for at once, and a law's text takes one request", async () => {
  const site = setUp();
  await site.check("Privacy Act 1988 (Cth) s 26WK(2)", "");
  const at = (part) => site.fake.log.findIndex((address) => address.includes(part));
  assert.ok(at("/documents?") >= 0 && Math.abs(at("/documents?") - at("/versions/Find")) === 1, site.fake.log.join("\n"));
  assert.equal(site.fake.log.length, 4);
  // For a law on another date, the files follow the version.
  const older = setUp();
  await older.checker.check({ citation: "Privacy Act 1988 (Cth) s 26WK(2)", claim: "", asAt: "2026-12-20" });
  assert.match(older.fake.log.find((address) => address.includes("/documents?")), /registerId eq/);
});

test("a small question with no answer after three seconds is asked once more, and no others", async () => {
  const site = setUp();
  const fast = site.fake.fetch;
  let stuck = 0;
  site.register.fetcher = (url, options) => { if (/titles\?/.test(String(url)) && !stuck) { stuck += 1; return new Promise(() => {}); } return fast(url, options); };
  const report = await site.check("Privacy Protection Act 1997 (Cth) s 12", "");
  assert.equal(report.verdict.basis, "title not found");
  assert.equal(stuck, 1);
});

test("a law that never existed is settled by quick questions only", async () => {
  const site = setUp();
  const report = await site.check("Privacy Protection Act 1997 (Cth) s 12", "");
  assert.equal(report.verdict.code, "no_basis");
  assert.equal(site.fake.log.filter((address) => /\/versions\?/.test(address)).length, 0);
  assert.deepEqual(site.fake.log.filter((address) => /\/titles\?/.test(address)).length, 1, "the list has every older name, so one question is enough");
});

test("each kind of source says what was checked: content, form only, or nothing", async () => {
  const { desk } = newDesk();
  const check = (citation, claim = "") => desk.checker.check({ citation, claim });
  const want = {
    "Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)": ["act", "checked"], "Mabo v Queensland (No 2) (1992) 175 CLR 1": ["reported", "format"], "Comcare v Banerji [2019] HCA 23": ["unreported", "format"],
    "Retail Leases Act 2003 (Vic) s 52": ["stateAct", "format"], "Uniform Civil Procedure Rules 2005 (NSW) r 42.1": ["delegated", "format"], "Privacy Amendment Bill 2024 (Cth) cl 4": ["bill", "format"],
    "Jane Citizen, ‘Costs’ (2015) 38(2) Sydney Law Review 467": ["journal", "format"], "Jane Citizen, Contract Law (Federation Press, 2014) 45": ["book", "format"], "Equality Act 2010 (UK) s 4": ["foreignLaw", "format"],
    "Paris Agreement, opened for signature 22 April 2016, [2016] ATS 24 (entered into force 4 November 2016)": ["treaty", "format"], "Notes from the seminar": ["unclassified", "cannot"], "Ibid 45": ["ibid", "cannot"],
  };
  for (const [citation, [kind, status]] of Object.entries(want)) {
    const report = await check(citation);
    assert.deepEqual([report.category.id, report.content.status], [kind, status], citation);
    assert.ok(report.content.why, citation);
    // What was not opened is never given a finding on its content.
    if (status === "format") assert.equal(report.verdict.label, "No finding: format only", citation);
    if (status !== "checked") assert.equal((await check(citation, "Anything at all is true here.")).verdict.code, "unverifiable", citation);
  }
  assert.match((await check("Notes from the seminar")).verdict.reasons[1], /^Closest form, book: Author, Title/);
});

test("an untidy name that can be only one Act is read as that Act, and the report says so", async () => {
  const { desk } = newDesk();
  const check = (citation, claim = "") => desk.checker.check({ citation, claim });
  for (const typed of ["privacy act 1988 cth s6(1)", "Privcy Act 1988 (Cth) s 6(1)", "Privacy Act s 6(1)", "Privacy Act 1988（Cth）s 6（1）", "PRIVACY ACT 1988 (CTH) S 6(1)"]) {
    const report = await check(typed);
    assert.equal(report.source?.name, "Privacy Act 1988", typed);
    assert.equal(report.form.core.replace(/\*/g, ""), "Privacy Act 1988 (Cth) s 6(1)", typed);
    assert.ok(report.form.issues.some((issue) => issue.level === "fix"), typed);
  }
  const { readAs, form } = await check("Privcy Act 1988 (Cth) s 6(1)");
  assert.equal(readAs, "Privacy Act 1988");
  assert.match(form.issues.map((issue) => issue.message).join(" "), /Read as “Privacy Act 1988”/);
});

test("words in front of a citation are its proposition, and never part of the Act's name", async () => {
  const { desk } = newDesk();
  const wanted = "An entity must notify the Commissioner within 72 hours";
  for (const typed of [`${wanted} Privacy Act 1988 (Cth) s 26WK(2)`, `${wanted}. Privacy Act 1988 (Cth) s 26WK(2).`, `${wanted}: s 26WK(2) of the Privacy Act 1988 (Cth)`]) {
    const report = await desk.checker.check({ citation: typed, claim: "" });
    assert.equal(report.input.claim, wanted, typed);
    assert.equal(report.source.name, "Privacy Act 1988", typed);
    assert.equal(report.verdict.basis, "figure missing", typed);
  }
});

test("a wrong year is told apart from an Act that does not exist, and the related Act is checked too", async () => {
  const { desk } = newDesk();
  const slip = await desk.checker.check({ citation: "Privacy Act 1998 (Cth) s 26WK(2)", claim: "The entity must give a copy of the statement to the Commissioner." });
  assert.equal(slip.verdict.code, "no_basis");
  assert.equal(slip.verdict.basis, "another year");
  assert.equal(slip.source, null);
  assert.deepEqual(slip.related.map(({ citation, exists }) => [citation, exists]), [["Privacy Act 1988 (Cth) s 26WK(2)", true]]);
  assert.notEqual(slip.related[0].code, "no_basis");
  const invented = await desk.checker.check({ citation: "Privacy Protection Act 1997 (Cth) s 12", claim: "" });
  assert.equal(invented.verdict.basis, "title not found");
  assert.deepEqual(invented.related, []);
});

test("a wrong section is answered in the first line: what it is about, and where the words may be", async () => {
  const { verdict } = await setUp().check("Competition and Consumer Act 2010 (Cth) s 18", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.");
  assert.equal(verdict.meaning, "Section 18 concerns another matter, “Meetings of Commission”. Closer provision: sch 2 s 18(1), “Misleading or deceptive conduct”.");
});

test("“must notify” is a duty, not a bar: “not” inside another word is not “not”", () => {
  const act = (text) => parseAct([{ path: "a", html: `<p class="ActHead5">5  Notice</p><p class="subsection">(1) ${text}</p>` }]);
  const of = (claim, text) => { const law = act(text); const { verdict, reasons } = assess(claim, locate(law, parseCitation("Example Act 2001 (Cth) s 5(1)").pins[0]), law); return [verdict, reasons[0]]; };
  assert.deepEqual(of("An entity must notify the Commissioner.", "An entity may notify the Commissioner."), ["no_basis", "The proposition says “must”. The provision says “may”."]);
  assert.equal(of("An entity must notify the Commissioner.", "An entity must notify the Commissioner.")[0], "direct");
  assert.equal(of("An entity may notify the Commissioner.", "An entity must notify the Commissioner.")[0], "inferred");
  assert.equal(of("An entity must not notify the Commissioner.", "An entity must notify the Commissioner.")[0], "inferred");
});
