import assert from "node:assert/strict";
import { test } from "node:test";
import { API } from "../js/frl.js";
import { setUp } from "./helpers.mjs";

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
  for (const citation of ["Mabo v Queensland (No 2) (1992) 175 CLR 1", "Crimes Act 1900 (NSW) s 18", "Example Bill 2026 (Cth) cl 4", "hello world", "Privacy Act (Cth) s 6"]) {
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
  const fresh = await site.register.findTitle("Lately Renamed Act 1991");
  assert.equal(fresh.title.name, "Newly Named Act 2026");
  assert.equal(site.fake.log.filter((address) => /\/versions\?/.test(address)).length, 0);
});

test("a law that never existed is settled by quick questions only", async () => {
  const site = setUp();
  const report = await site.check("Privacy Protection Act 1997 (Cth) s 12", "");
  assert.equal(report.verdict.code, "no_basis");
  assert.equal(site.fake.log.filter((address) => /\/versions\?/.test(address)).length, 0);
});
