// What agents may do here, defined once. The page and the bridge that other agent sites
// call both register from this file, so a rule cannot differ between them.
import { parseCitation } from "./citation.js";
import { checkAll, jobsOf } from "./triage.js";
import { VERDICTS } from "./support.js";

const CITATION = { type: "string", minLength: 3, maxLength: 400, description: "One citation, such as “Privacy Act 1988 (Cth) s 26WK(2)”. Keep the pinpoint." };
const CLAIM = { type: "string", maxLength: 1500, description: "The claim it should support, in the visitor's own words, quotation marks included. Leave out to check only that the citation is real." };
const TEXT = { type: "string", minLength: 3, maxLength: 20000, description: "The text, word for word, with its footnotes if it has any." };
const MOST_SOURCES = 60;
const AS_AT = { type: "string", format: "date", description: "Read the law as at this date. Leave out for the latest text." };
const CHECK_ID = { type: "string", minLength: 2, maxLength: 12, description: "The check's id on the desk, such as C4." };
const object = (properties, required = []) => ({ type: "object", additionalProperties: false, properties, required });
const MOST_TEXT = 9000;

/** The provision as numbered lines, cut to a size a model call can carry. */
function plainText(lines) {
  const text = lines.map((line) => `${line.kind === "heading" ? "# " : line.kind === "note" ? "[note] " : ""}${"  ".repeat(Math.max(0, (line.path?.length || 1) - 1))}${line.label ? `${line.label} ` : ""}${line.text}`).join("\n");
  return text.length > MOST_TEXT ? { text: text.slice(0, MOST_TEXT), cut: `Only the first ${MOST_TEXT} of ${text.length} characters. Ask for a narrower pinpoint to read the rest.` } : { text };
}

const sourceOf = (report) => (report.source ? {
  name: report.source.name, registerId: report.source.registerId, compilation: report.source.compilation, inForceFrom: report.source.start,
  position: report.location?.label, trail: report.location?.trail, link: report.location?.officialUrl || report.source.url || report.links[0]?.url,
} : null);

/** A report without the parts only the page needs. */
export function brief(report) {
  return {
    kindOfSource: report.category.label, checked: `${report.content.label}. ${report.content.why}`,
    verdict: report.verdict.code, meaning: `${report.verdict.label}. ${report.verdict.meaning}`, why: report.verdict.reasons, forThePerson: report.verdict.review, needsPerson: report.verdict.needsReview,
    source: sourceOf(report), notices: report.notices.map((notice) => notice.text), provision: plainText(report.text),
    readAs: report.readAs, didYouMean: report.suggestions, ifAnotherYearWasMeant: report.related, sameNumberInTheSchedule: report.namesake || undefined, closerProvisions: report.elsewhere.map(({ pin, heading, exact, text }) => ({ pin, heading, holdsTheQuotation: exact, text })),
    aglc4: report.form?.applies ? { corrected: report.form.corrected, italics: "between asterisks", fixes: report.form.issues.filter((issue) => issue.level === "fix").map((issue) => `r ${issue.rule}: ${issue.message}`) } : null,
  };
}

/** One result of many, short enough to send a list of them. */
const line = (report) => ({
  place: report.place, citation: report.input.citation, claim: report.input.claim || null, verdict: report.verdict.code, finding: report.verdict.label,
  why: report.verdict.code === "inferred" ? report.verdict.meaning : report.verdict.reasons[0], checked: report.content.label, readAs: report.readAs,
  corrected: report.form?.applies && report.form.issues.some((issue) => issue.level === "fix") ? report.form.corrected.replace(/\*/g, "") : null,
  instead: report.elsewhere[0]?.strong ? `${report.elsewhere[0].pin} ${report.elsewhere[0].heading}` : report.related?.[0]?.citation || null,
  link: report.location?.officialUrl || report.source?.url || report.links[0]?.url || null,
});

/** Reads of public law. They change nothing and see nothing of the visitor's desk. */
export function publicReads(checker) {
  return [
    {
      name: "check_citation",
      description: "Check one citation without adding it to the desk. Its AGLC4 form is checked for any kind of source. Its content is checked for Commonwealth legislation only, against the Federal Register of Legislation. Returns the verdict (direct, inferred, no_basis, unverifiable, or exists when there is no claim), what was checked, the reasons, the provision's text and position, AGLC4 fixes, closer provisions, and Acts with a similar name when the one cited is not found. Call it before you say anything about whether a citation is real or supports a claim.",
      effect: "read",
      inputSchema: object({ citation: CITATION, claim: CLAIM, as_at: AS_AT }, ["citation"]),
      execute: async ({ citation, claim, as_at: asAt }) => brief(await checker.check({ citation, claim, asAt })),
    },
    {
      name: "check_text",
      description: "Check a whole text at once: an essay, a list of footnotes, a table or an AI answer. Finds each citation, takes the sentence it stands for as the claim, and gives every one its own finding. Returns the count of each finding, then for each citation its place, the claim, the finding and the reason, the corrected AGLC4 form and a link to the official text. Use check_citation for one citation, or to read more about one of these.",
      effect: "read",
      inputSchema: object({ text: TEXT, as_at: AS_AT }, ["text"]),
      execute: async ({ text, as_at: asAt }) => {
        const { jobs, remarks } = jobsOf(text, await checker.register.names(), MOST_SOURCES);
        const reports = await checkAll(checker, jobs, { asAt });
        const count = Object.fromEntries(Object.keys(VERDICTS).map((code) => [code, reports.filter(({ verdict }) => verdict.code === code).length]));
        return { citations: reports.length, findings: { ...count, withoutProposition: reports.filter(({ verdict }) => !VERDICTS[verdict.code]).length }, remarks, results: reports.map(line) };
      },
    },
    {
      name: "read_provision",
      description: "Read the text of one Commonwealth provision from the Federal Register of Legislation, with its position and notices. Call it before you say what a provision says, and quote only from it. Does not read cases or state law.",
      effect: "read",
      inputSchema: object({ citation: CITATION, as_at: AS_AT }, ["citation"]),
      execute: async ({ citation, as_at: asAt }) => {
        const report = await checker.check({ citation, claim: "", asAt });
        if (!report.text.length) return { ok: false, reason: [...report.verdict.reasons, ...(parseCitation(citation).type === "legislation" ? [] : ["This page reads Commonwealth legislation only."])].join(" "), source: sourceOf(report) };
        return { ok: true, source: sourceOf(report), notices: report.notices.map((notice) => notice.text), provision: plainText(report.text) };
      },
    },
  ];
}

/** Actions on this page's desk. None of them can record or change a person's decision. */
export function deskActions(getDesk, show = () => {}) {
  return [
    {
      name: "list_checks",
      description: "List the checks on this page's desk, newest first: id, citation, claim, what the check found, model readings and whether a person has decided. Call it before you refer to a check, and again in each turn that needs it.",
      effect: "read",
      inputSchema: object({}),
      execute: () => {
        const desk = getDesk();
        return {
          ...desk.counts(),
          checks: desk.items.slice(0, 25).map((item) => ({ id: item.id, citation: item.report.input.citation, claim: item.report.input.claim, found: item.report.verdict.code, why: item.report.verdict.reasons, readings: item.readings.map(({ reader, verdict, reason }) => ({ reader, verdict, reason })), decision: item.decision ? { verdict: item.decision.verdict, by: item.decision.by } : null, waitingForPerson: desk.needsReview(item) })),
        };
      },
    },
    {
      name: "add_check",
      description: "Run a check and put it on this page's desk, where the visitor sees it. Use it when the visitor asks you to check a citation. Returns the id and the same result as website_check_citation. The visitor can remove it.",
      effect: "write",
      inputSchema: object({ citation: CITATION, claim: CLAIM, as_at: AS_AT }, ["citation"]),
      execute: async ({ citation, claim, as_at: asAt }) => {
        const item = await getDesk().check({ citation, claim, asAt }, "assistant");
        show(item.id);
        return { id: item.id, ...brief(item.report) };
      },
    },
    {
      name: "get_check_text",
      description: "Read one check's claim and the provision's text, so you can judge them yourself. What the check found is held back on purpose: read first.",
      effect: "read",
      inputSchema: object({ check_id: CHECK_ID }, ["check_id"]),
      execute: ({ check_id: id }) => {
        const item = getDesk().find(id);
        if (!item) return { ok: false, reason: `There is no check ${id} on the desk.` };
        const { report } = item;
        if (!report.text.length) return { ok: false, reason: `Check ${id} has no provision text. ${report.verdict.reasons.join(" ")}` };
        return { ok: true, id, claim: report.input.claim || null, citation: report.input.citation, source: sourceOf(report), notices: report.notices.map((notice) => notice.text), provision: plainText(report.text) };
      },
    },
    {
      name: "add_reading",
      description: "Record your own reading of a check beside its result. It never changes the result or decides for a person. “direct” needs a quotation of at least four words, copied exactly from the provision: the page looks for it and refuses the reading if it is not there. First call website_get_check_text in this turn.",
      effect: "write",
      inputSchema: object({
        check_id: CHECK_ID,
        reader: { type: "string", enum: ["Provision reader", "Exception finder"], description: "Which agent you are." },
        verdict: { type: "string", enum: ["direct", "inferred", "no_basis"], description: "direct: the words say it. inferred: on topic, but the claim goes further or leaves something out. no_basis: the words do not say it." },
        quote: { type: "string", maxLength: 600, description: "The provision's words you rely on, copied exactly." },
        reason: { type: "string", minLength: 10, maxLength: 800, description: "Why, in one to three plain sentences." },
      }, ["check_id", "reader", "verdict", "reason"]),
      execute: ({ check_id: id, reader, verdict, quote, reason }) => {
        const result = getDesk().addReading(id, { reader, verdict, quote, reason });
        // Saving a key reloads the page, so the check may not be on screen any more.
        if (result.ok) show(id);
        return result;
      },
    },
  ];
}
