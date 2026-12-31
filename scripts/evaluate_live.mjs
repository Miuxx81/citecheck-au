// Measures the verdicts on the live Register: every claim in tests/evaluation, then thousands
// of sentences from the same Acts, each broken on purpose. Needs the internet. The run fails
// when a claim labelled wrong comes out as directly supported.
import { Checker } from "../js/checker.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";
import { CASES, dangerous, wrong } from "../tests/evaluation/cases.mjs";
import { FINAL } from "../tests/evaluation/final.mjs";
import { breakAct } from "../tests/evaluation/mutate.mjs";
import { UNSEEN } from "../tests/evaluation/unseen.mjs";

const acts = new Map();
const register = new Register({ readEpub, parseAct });
const read = register.readAct.bind(register);
register.readAct = async (...args) => { const act = await read(...args); acts.set(args[0], act); return act; };
const checker = new Checker({ register });
let bad = 0;

for (const [name, cases] of [["first set", CASES], ["second set", UNSEEN], ["third set", FINAL]]) {
  const table = {};
  for (const [truth, citation, claim] of cases) {
    const report = await checker.check({ citation, claim });
    const code = report.verdict.code;
    (table[truth] ??= {})[code] = (table[truth][code] || 0) + 1;
    const danger = dangerous(truth, code);
    if (danger) bad += 1;
    if (danger || wrong(truth, code) || code === "unverifiable") console.log(`${danger ? "DANGER" : "check "} ${truth} -> ${code} [${report.verdict.basis}] ${citation}: ${claim}\n       ${report.verdict.reasons.join(" ")}`);
  }
  console.log(`\n${name}: ${cases.length} claims`);
  console.table(table);
}

let sentences = 0;
let followed = 0;
let broken = 0;
for (const [id, act] of acts) {
  const result = breakAct(act, 300);
  sentences += result.sentences;
  followed += result.followed;
  broken += result.broken;
  bad += result.missed.length;
  for (const miss of result.missed.slice(0, 5)) console.log(`MISSED ${id} s ${miss.section} [${miss.name}]\n       ${miss.wrong}`);
}
console.log(`${acts.size} Acts, ${sentences} real sentences (${followed} recognised as they stand), ${broken} broken versions tried.`);
console.log(bad ? `${bad} wrong claims were called directly supported.` : "No wrong claim was called directly supported.");
process.exitCode = bad ? 1 : 0;
