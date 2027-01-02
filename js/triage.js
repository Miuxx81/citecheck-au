// One way through for every text: an essay, footnotes, a table, an AI answer, a Word file, or a
// draft sent by another agent site. It finds the citations, checks each one with the proposition
// it stands for, and sorts the results by what the writer has to do.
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

const fixes = ({ form }) => form.issues.some((issue) => issue.level === "fix");
/** What the writer has to do about a citation, the most pressing first. Each result is in one group. */
export const GROUPS = [
  { id: "fix", title: "No basis found", hint: "Correct the citation or the proposition.", test: ({ verdict, repeats }) => verdict.code === "no_basis" || Boolean(repeats?.broken) },
  { id: "confirm", title: "To confirm", hint: "The citation exists. Read the provision and decide.", test: ({ verdict }) => verdict.code === "inferred" },
  { id: "unread", title: "Not compared", hint: "The content should have been checked, and was not. The reason is given for each.", test: ({ content, category }) => content.status === "cannot" && category.id !== "unclassified" },
  { id: "form", title: "Form to correct", hint: "The corrected form is given. The content of the source was not compared with a proposition.", test: (report) => fixes(report) || report.category.id === "unclassified" },
  { id: "rest", title: "Nothing to correct", hint: "", test: () => true },
];
export const groupOf = (report) => GROUPS.find((group) => group.test(report)).id;
