import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { follow } from "../js/follow.js";
import { parseAct } from "../js/statute.js";
import { breakAct } from "./evaluation/mutate.mjs";
import { realConstitution } from "./helpers.mjs";

const rule = (...texts) => [texts.map((text) => { const label = text.match(/^\(\w+\)/)?.[0] || ""; return { kind: "text", label, path: label ? ["1", label.slice(1, -1)] : ["1"], text: text.slice(label.length).trim() }; })];
const follows = (claim, ...texts) => follow(claim, rule(...texts)).follows;

test("words in another order do not follow", () => {
  const text = "The directors of a company must call a meeting on the request of members with at least 5% of the votes.";
  assert.equal(follows("The directors of a company must call a meeting on the request of members with at least 5% of the votes.", text), true);
  assert.equal(follows("The members of a company must call a meeting on the request of directors with at least 5% of the votes.", text), false);
});

test("an exception in brackets cannot be left out", () => {
  const text = "For each year of service (other than periods of casual employment), an employee is entitled to 4 weeks of paid annual leave.";
  assert.equal(follows("For each year of service an employee is entitled to 4 weeks of paid annual leave.", text), false);
  assert.equal(follow("For each year of service an employee is entitled to 4 weeks of paid annual leave.", rule(text)).left[0], "other than periods of casual employment");
});

test("a bracketed aside can be left out", () => {
  assert.equal(follows("A person (the offender) must not enter protected land.".replace(" (the offender)", ""), "A person (the offender) must not enter protected land."), true);
});

test("all of the conditions, but any one of the duties", () => {
  const conditions = ["A person must not send a commercial message that:", "(a) has an Australian link; and", "(b) is not a designated message."];
  assert.equal(follows("A person must not send a commercial message that has an Australian link.", ...conditions), false);
  const duties = ["The entity must ensure the statement:", "(a) is signed by a responsible member; and", "(b) is given to the Minister within 6 months."];
  assert.equal(follows("The entity must ensure the statement is signed by a responsible member.", ...duties), true);
});

test("a whole list of alternatives cannot be left out", () => {
  const text = ["A person must not send a message that:", "(a) contains a threat; or", "(b) contains private information."];
  assert.equal(follows("A person must not send a message.", ...text), false);
  assert.equal(follows("A person must not send a message that contains private information.", ...text), true);
});

test("the last condition counts, though no “and” follows it", () => {
  const text = ["If:", "(a) an entity finds a breach; and", "(b) the breach is serious;", "the entity must not:", "(a) hide the breach; or", "(b) destroy its records."];
  const lines = [text.map((line) => { const label = line.match(/^\(\w\)/)?.[0] || ""; return { kind: "text", label, path: label ? ["1", label[1]] : ["1"], text: line.slice(label.length).trim() }; })];
  assert.equal(follow("If an entity finds a breach, the entity must not hide the breach.", lines).follows, false);
  assert.equal(follow("If an entity finds a breach and the breach is serious, the entity must not hide the breach.", lines).follows, true);
});

test("one alternative of a bar, but not of a duty", () => {
  assert.equal(follows("A person must not engage in conduct that is misleading.", "A person must not engage in conduct that is misleading or deceptive."), true);
  assert.equal(follows("The holder must give the notice to the Commissioner.", "The holder must give the notice to the Commissioner or the Minister."), false);
});

test("half of a pair is not the pair", () => {
  assert.equal(follows("The payment of the dividend must be fair to the shareholders.", "The payment of the dividend must be fair and reasonable to the shareholders."), false);
});

test("a dash between words does not join them", () => {
  assert.equal(follows("If the person is an employer, the maximum penalty is one year.", "If the person is an employer—the maximum penalty is one year."), true);
});

test("no broken version of a real sentence follows it", async () => {
  const page = async (name) => parseAct([{ path: name, html: await readFile(new URL(`fixtures/${name}`, import.meta.url), "utf8") }]);
  const acts = [await page("privacy-act-1988.excerpt.html"), await page("competition-and-consumer-act-2010.excerpt.html"), await realConstitution()];
  let broken = 0;
  for (const act of acts) {
    const result = breakAct(act);
    broken += result.broken;
    assert.deepEqual(result.missed, []);
    assert.ok(result.followed >= result.sentences * 0.9, `${result.followed} of ${result.sentences} true sentences follow`);
  }
  assert.ok(broken > 500, `${broken} broken versions tried`);
});
