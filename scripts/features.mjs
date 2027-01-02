import { Checker } from "../js/checker.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct, trail } from "../js/statute.js";
import { has, subjectsOf } from "../js/related.js";
import { indexOf } from "../js/support.js";
import { CASES } from "../tests/evaluation/cases.mjs";
import { FINAL } from "../tests/evaluation/final.mjs";
import { UNSEEN } from "../tests/evaluation/unseen.mjs";
import { GENERAL, misplaced } from "../tests/evaluation/general.mjs";
const register = new Register({ readEpub, parseAct });
let act = null; const read = register.readAct.bind(register); register.readAct = async (...args) => (act = await read(...args));
const checker = new Checker({ register });
const supported = [...CASES, ...UNSEEN, ...FINAL].filter(([truth]) => truth === "supported").map(([, citation, claim]) => [citation, claim]);
const { others, same } = misplaced(supported); const { others: loose } = misplaced(GENERAL);
for (const [name, set] of [["G", GENERAL], ["X", others], ["L", loose], ["S", same]]) for (const [citation, claim] of set) {
  const report = await checker.check({ citation, claim }); const law = report.text.map((line) => line.text).join(" ");
  const number = report.location.trail.at(-1).match(/ ([\w.-]+)(?::|$)/)?.[1]; const p = act.provisions.find((one) => one.number === number && (!/sch/.test(citation) || one.schedule));
  const whole = p ? p.lines.map((line) => line.text).join(" ") : law; const heads = report.location.trail.join(" ");
  const all = indexOf(act).rules.map((rule) => rule.text).join(" ") + " " + act.provisions.map((one) => one.heading + " " + trail(one).slice(0, -1).join(" ")).join(" ");
  const words = subjectsOf(claim); const count = (text) => words.filter((keys) => has(text, keys)).length;
  console.log(`FEAT ${name} ${report.verdict.code}/${report.verdict.basis.replace(/ /g, "_")} n=${words.length} pin=${count(law)} sec=${count(whole)} head=${count(heads)} near=${count(`${whole} ${heads}`)} act=${count(all)} title=${count(report.source?.name || "Constitution")} | ${citation} | ${claim.slice(0, 90)} | ${words.filter((keys) => has(`${whole} ${heads}`, keys)).map((keys) => keys[0]).join(",")} | missing ${words.filter((keys) => !has(all, keys)).map((keys) => keys[0]).join(",")}`);
}
