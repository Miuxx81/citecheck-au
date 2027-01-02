// Measures the verdicts on the live Register: every claim in tests/evaluation, then thousands
// of sentences from the same Acts, each broken on purpose. Needs the internet. The run fails
// when a claim labelled wrong comes out as directly supported.
import { Checker } from "../js/checker.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";
import { CASES, dangerous, wrong } from "../tests/evaluation/cases.mjs";
import { GENERAL, GENERAL_FINAL, GENERAL_LAST, GENERAL_LATER, misplaced } from "../tests/evaluation/general.mjs";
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

// Right but general propositions must not be called "no basis found". Propositions set against the
// wrong provision should be.
const supported = [...CASES, ...UNSEEN, ...FINAL].filter(([truth]) => truth === "supported").map(([, citation, claim]) => [citation, claim]);
const { others, same } = misplaced(supported);
const { others: loose } = misplaced([...GENERAL, ...GENERAL_LATER]);
const { others: last } = misplaced(GENERAL_LAST);
const { others: final } = misplaced(GENERAL_FINAL);
for (const [name, cases, want] of [["general, first half", GENERAL, "inferred"], ["general, second half", GENERAL_LATER, "inferred"], ["general, third set", GENERAL_LAST, "inferred"], ["third set, provision of another Act", last, "no_basis"], ["general, fourth set", GENERAL_FINAL, "inferred"], ["fourth set, provision of another Act", final, "no_basis"], ["exact words, provision of another Act", others, "no_basis"], ["general words, provision of another Act", loose, "no_basis"], ["exact words, another provision of the same Act", same, "no_basis"]]) {
  const table = {};
  for (const [citation, claim] of cases) {
    const { verdict, elsewhere } = await checker.check({ citation, claim });
    table[verdict.code] = (table[verdict.code] || 0) + 1;
    if (verdict.code !== want) console.log(`${verdict.code} [${verdict.basis}] ${citation}: ${claim} | ${elsewhere.map(({ pin }) => pin).join(", ")}`);
  }
  console.log(`${name}: ${cases.length} propositions, ${JSON.stringify(table)}\n`);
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
