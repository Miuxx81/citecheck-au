// Runs real checks against the live Register. Needs the internet, so it is not part of
// npm test. Run it after any change to js/frl.js, and before a release: npm run live
import { Checker } from "../js/checker.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";

const CASES = [
  ["Privacy Act 1988 (Cth) s 15", "An APP entity must not do an act, or engage in a practice, that breaches an Australian Privacy Principle.", "direct"],
  ["Privacy Act 1988 (Cth) s 26WK(2)", "An entity must prepare a statement and give a copy of the statement to the Commissioner as soon as practicable.", "inferred"],
  ["Criminal Code Act 1995 (Cth) sch 1 s 5.1(1)", "A fault element for a particular physical element may be intention, knowledge, recklessness or negligence.", "direct"],
  ["Privacy Act 1988 (Cth) s 26WK(2)", "An entity must notify the Commissioner of an eligible data breach within 72 hours.", "no_basis"],
  ["Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.", "direct"],
  ["Constitution s 92", "Trade among the States “shall be absolutely free”.", "direct"],
  ["Trade Practices Act 1974 (Cth) s 45", "", "exists"],
  ["Workplace Relations Act 1996 (Cth) s 5", "", "exists"],
  ["Competition and Consumer Act 2010 (Cth) s 44ZZOAAA", "", "exists"],
  ["Privacy Protection Act 1997 (Cth) s 12", "", "no_basis"],
  ["Privacy Act 1988 (Cth) s 999", "", "no_basis"],
];
const checker = new Checker({ register: new Register({ readEpub, parseAct }) });
let failed = 0;
for (const [citation, claim, want] of CASES) {
  const began = Date.now();
  const report = await checker.check({ citation, claim });
  const ok = report.verdict.code === want;
  if (!ok) failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${report.verdict.code.padEnd(12)} ${citation}  [${report.source?.registerId || "-"}]  ${report.verdict.reasons[0]}  (${((Date.now() - began) / 1000).toFixed(1)} s)${report.notices.some((notice) => notice.kind === "incomplete") ? "  INCOMPLETE TEXT" : ""}`);
}
console.log(failed ? `${failed} of ${CASES.length} differ from what was expected.` : `All ${CASES.length} as expected.`);
process.exitCode = failed ? 1 : 0;
