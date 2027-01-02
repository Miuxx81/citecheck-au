// One way through for every text: an essay, footnotes, a table, an AI answer, a Word file, or a
// draft sent by another agent site. It finds the citations, checks each one with the proposition
// it stands for, and hands over each result as soon as it is made.
import { readFootnotes, resolve } from "./footnotes.js";

export const MOST = 400;
const LANES = 6;

// "This is governed by s 26WK": it says where the rule is, not what it is. There is nothing to compare.
const POINTER = /^(?:(?:this|that|it|these|those|they|(?:the|this|that|these|those|such) (?:\w+ ){0,2}(?:matter|issue|question|position|law|rule|regime|scheme|framework|test|requirement|provision|procedure|process|topic|area|answer|definition|power|duty|obligation)s?) (?:(?:is|are|was|were|can be) )?(?:now |also |principally |mainly |currently )?(?:governed|regulated|covered|addressed|set out|set down|laid down|found|contained|located|provided|provided for|dealt with|defined|prescribed|codified|stated|outlined|come|comes|derive|derives|arise|arises)|.{0,60}\b(?:refer|referred|rely|relied|turn|look|have regard|point|points) (?:to|on|upon))$/i;
export const pointsOnly = (claim) => POINTER.test(claim.trim().replace(/[.,;:]+$/, ""));

/** :return: {jobs, remarks, text}. Each job is one check: {claim, citation, source}. */
export function jobsOf(written, names, most = MOST) {
  const { sources, remarks, text } = resolve(typeof written === "string" ? readFootnotes(written) : written, names);
  return {
    text, remarks: sources.length > most ? [`Only the first ${most} of ${sources.length} sources were checked. Check the rest separately.`, ...remarks] : remarks,
    jobs: sources.slice(0, most).map((source) => ({ claim: pointsOnly(source.claim || "") ? "" : source.claim, citation: source.raw, source })),
  };
}

/** Check several at a time. Each report is handed over as soon as it is made. */
export async function checkAll(checker, jobs, { asAt = "", onReport = () => {} } = {}) {
  const reports = [];
  let next = 0;
  let done = 0;
  await Promise.all(Array.from({ length: Math.min(LANES, jobs.length) }, async () => {
    while (next < jobs.length) {
      const at = next++;
      reports[at] = await checker.check({ ...jobs[at], asAt });
      done += 1;
      onReport(reports[at], at, done);
    }
  }));
  return reports;
}

/** The results are grouped by finding, the most pressing first. */
export const GROUPS = [["no_basis", "No basis found"], ["inferred", "Inferred"], ["unverifiable", "Cannot verify"], ["direct", "Directly supported"], ["exists", "No proposition"]].map(([id, title]) => ({ id, title }));
