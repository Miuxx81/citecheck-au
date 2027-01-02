// A model may give an opinion. Only a person decides, and nothing is overwritten.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Desk } from "../js/desk.js";
import { now, newDesk } from "./helpers.mjs";

const CLAIM = "An entity must prepare a statement and give a copy of the statement to the Commissioner as soon as practicable.";
const CITE = "Privacy Act 1988 (Cth) s 26WK(2)";
const reading = (changes = {}) => ({ reader: "Provision reader", verdict: "direct", quote: "give a copy of the statement to the Commissioner", reason: "The words impose this on the entity.", ...changes });

test("a model cannot claim support with words that are not in the Act", async () => {
  const { desk } = newDesk();
  const { id } = await desk.check({ citation: CITE, claim: CLAIM });
  assert.equal(desk.addReading(id, reading({ quote: "notify the Commissioner within seventy-two hours" })).ok, false);
  assert.equal(desk.addReading(id, reading({ quote: "" })).ok, false);
  assert.equal(desk.addReading(id, reading({ quote: "the entity" })).ok, false, "too short to mean anything");
  assert.equal(desk.find(id).readings.length, 0);
  assert.equal(desk.addReading(id, reading()).ok, true);
});

test("a model's reading leaves the finding and the decision alone", async () => {
  const { desk } = newDesk();
  const { id } = await desk.check({ citation: CITE, claim: "Penguins elect the governor of the lighthouse." });
  assert.equal(desk.addReading(id, reading({ reason: "I think this is close enough to count." })).agrees, false);
  const item = desk.find(id);
  assert.equal(item.report.verdict.code, "no_basis");
  assert.equal(item.decision, null);
  assert.equal(desk.needsReview(item), true);
});

test("a disagreement sends even a clean result to a person", async () => {
  const { desk } = newDesk();
  const item = await desk.check({ citation: "Constitution s 92", claim: "Trade among the States “shall be absolutely free”." });
  assert.equal(desk.needsReview(item), false);
  desk.addReading(item.id, reading({ verdict: "inferred", quote: "", reason: "The section starts with a condition about customs duties." }));
  assert.equal(desk.needsReview(item), true);
});

test("a person's decision needs a name and keeps the finding beside it", async () => {
  const { desk } = newDesk();
  const { id } = await desk.check({ citation: "Constitution s 92", claim: "Trade among the States “shall be absolutely free”." });
  assert.equal(desk.decide(id, { verdict: "inferred", by: " " }).ok, false);
  assert.equal(desk.decide(id, { verdict: "certain", by: "TK" }).ok, false);
  assert.equal(desk.decide(id, { verdict: "inferred", by: "TK", note: "Applies only once the entity is aware." }).ok, true);
  const row = desk.rows()[0];
  assert.equal(row.Finding, "Directly supported");
  assert.equal(row.Decision, "Inferred");
  assert.match(row["Decided by"], /^TK, 2027-01-01/);
});

test("the desk survives a reload and a damaged store", async () => {
  const { desk, storage, checker } = newDesk();
  await desk.check({ citation: CITE, claim: CLAIM });
  const again = new Desk({ checker, storage, now });
  assert.equal(again.items.length, 1);
  assert.equal((await again.check({ citation: CITE })).id, "C2");
  assert.equal(new Desk({ checker, storage: { getItem: () => "{broken", setItem() {} }, now }).items.length, 0);
});

test("the record says what was found, what was decided and where the text came from", async () => {
  const { desk } = newDesk();
  const { id } = await desk.check({ citation: CITE, claim: CLAIM });
  desk.decide(id, { verdict: "direct", by: "TK" });
  const text = desk.toCsv();
  for (const part of ["Privacy Act 1988 (Cth) s 26WK(2)", "C2026C00555", "compilation 105", "TK", "CC BY 4.0"]) assert.ok(text.includes(part), part);
});

test("a spreadsheet cannot run a claim as a formula", async () => {
  const { desk } = newDesk();
  await desk.check({ citation: CITE, claim: '=HYPERLINK("https://evil.example","x")' });
  assert.ok(desk.toCsv().includes(`"'=HYPERLINK(""https://evil.example"",""x"")"`));
});

test("a real quotation cannot carry a figure the provision does not have", async () => {
  const { desk } = newDesk();
  const { id } = await desk.check({ citation: "Privacy Act 1988 (Cth) s 26WK(2)", claim: "An entity must notify the Commissioner of an eligible data breach within 72 hours." });
  const quote = "do so as soon as practicable after the entity becomes so aware";
  const refused = desk.addReading(id, { reader: "Exception finder", verdict: "direct", quote, reason: "It requires notification within 72 hours, matching the claim." });
  assert.equal(refused.ok, false);
  assert.match(refused.reason, /72 hours/);
  assert.equal(desk.addReading(id, { reader: "Exception finder", verdict: "no_basis", quote, reason: "The timing is different." }).ok, true);
});

test("nothing is left on the computer unless it is asked for", async () => {
  const { desk, storage } = newDesk();
  await desk.check({ citation: CITE, claim: CLAIM });
  const kept = new Map();
  const computer = { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, value), removeItem: (key) => kept.delete(key) };
  storage.removeItem = (key) => storage.setItem(key, null);
  desk.moveTo(computer);
  assert.match([...kept.values()][0], /26WK/);
  assert.equal(storage.getItem("citecheck-au.desk.v1"), null);
  desk.moveTo(storage);
  assert.equal(kept.size, 0);
  assert.equal(desk.items.length, 1);
});
