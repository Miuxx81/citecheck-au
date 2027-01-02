// The results of a list of footnotes: a count by kind and status, then one entry for each source.
import { CATEGORIES } from "./classify.js";
import { button, copies, el, ending, link, written } from "./dom.js";

const STATUS = [["checked", "Content checked"], ["format", "Format only"], ["cannot", "Cannot verify"]];
const fixesOf = ({ form }) => form.issues.filter((issue) => issue.level === "fix");
const has = (report) => report.form.runs?.length > 0;
const bare = (text) => text.replace(/\*/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\s.]+$/, "").trim();
/** What stands above a citation: whether it was put right, was right, or needs the writer. */
export const formLabel = ({ form, input }) => {
  if (!form.runs?.length) return null;
  const count = form.issues.filter((issue) => issue.level === "fix").length;
  const text = !count ? "AGLC4 form, correct as entered" : bare(form.corrected) === bare(input.citation) ? "AGLC4 form, still to correct" : `Corrected to AGLC4, ${count} ${count === 1 ? "change" : "changes"}`;
  return el("p", { class: "exhibit" }, text);
};

/** Every corrected footnote, with its number. A source that could not be read stays as it was entered. */
function footnotes(reports) {
  const notes = new Map();
  for (const report of reports) notes.set(report.footnote, [...(notes.get(report.footnote) || []), report]);
  return [...notes].map(([number, sources]) => [`${number} `, sources.map((report, i) => {
    const runs = has(report) ? report.form.runs : [{ text: report.input.citation }];
    // A new signal starts a new sentence (r 1.1.3).
    const next = sources[i + 1]?.form.runs?.[0]?.text || "";
    return [written(runs), i === sources.length - 1 ? ending(runs) : /^(?:See|Cf|But see)\b/.test(next) ? ". " : "; "];
  })]);
}

/** :param goTo: Shows the entry of one report. */
export function summary(reports, remarks, { goTo, exportCsv }) {
  const kinds = Object.keys(CATEGORIES).filter((id) => reports.some((report) => report.category.id === id));
  const row = (head, some, tag = "td") => el("tr", {}, el("th", { scope: "row" }, head), STATUS.map(([status]) => el(tag, {}, count(some, (report) => report.content.status === status))), el(tag, {}, count(some, (report) => fixesOf(report).length > 0)));
  const count = (some, test) => String(some.filter(test).length || "–");
  const list = (label, some) => some.length > 0 && el("p", {}, `${label}: `, some.map((report, i) => [i > 0 && ", ", button(`footnote ${report.footnote}`, () => goTo(report), { class: "plain" })]), ".");
  return el("section", { class: "sheet summary", "aria-label": "Summary" },
    el("h2", {}, `${reports.length} ${reports.length === 1 ? "source" : "sources"} in ${new Set(reports.map((report) => report.footnote)).size} footnotes`),
    el("p", {}, "Form is checked for every source. Content is checked for Commonwealth legislation only: whether a case, a State or foreign law, or a secondary source exists, and what it says, is not checked."),
    el("table", {},
      el("thead", {}, el("tr", {}, ["Kind of source", ...STATUS.map(([, label]) => label), "Form to correct"].map((head) => el("th", { scope: "col" }, head)))),
      el("tbody", {}, kinds.map((id) => row(CATEGORIES[id][0], reports.filter((report) => report.category.id === id)))),
      el("tfoot", {}, row("Total", reports, "th"))),
    remarks.map((remark) => el("p", { class: "warn" }, remark)),
    list("References that lead nowhere", reports.filter((report) => report.repeats?.broken)),
    list("Not classified", reports.filter((report) => report.category.id === "unclassified")),
    list("Details to add, shown in {braces}", reports.filter((report) => /\{/.test(report.form.corrected || ""))),
    el("p", { class: "line-up" }, copies(() => footnotes(reports), "Copy corrected footnotes"), button("Export CSV", exportCsv)));
}

/** One source with no finding to sign: what it is, its corrected form, what changed and what was checked. */
export function entry(report, details) {
  const { input, form, category, content, footnote, repeats, verdict, links, location: place, source, notices } = report;
  const fixes = fixesOf(report);
  const rule = (issue, lead = "") => el("li", {}, `${lead}${issue.message}`, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`));
  const notes = form.issues.filter((issue) => issue.level !== "fix");
  return el("article", { class: "entry", "data-content": content.status, "data-kind": category.id, tabindex: "-1", "aria-label": `Footnote ${footnote}: ${category.label}` },
    el("header", { class: "line-up" }, el("span", { class: "number" }, footnote), el("strong", {}, category.label), category.rule && el("span", { class: "hint" }, `AGLC4 r ${category.rule}`), el("span", { class: "capsule" }, content.label)),
    formLabel(report),
    has(report) ? el("p", { class: "law" }, written(form.runs), ending(form.runs), " ", copies(() => [[written(form.runs), ending(form.runs)]])) : el("p", { class: "law" }, input.citation),
    fixes.length > 0 && el("p", { class: "hint" }, `Entered as: ${input.citation}`),
    (fixes.length > 0 || notes.length > 0) && el("ul", {}, fixes.map((issue) => rule(issue)), notes.map((issue) => rule(issue, "Check: "))),
    el("p", {}, repeats?.label && `Refers to ${repeats.label}. `, content.status === "checked" ? verdict.reasons.join(" ") : verdict.basis === "not classified" ? verdict.reasons.join(" ") : `${content.status === "format" ? "Content not checked" : content.label}. ${content.why}`, " ",
      [link(place?.officialUrl || source?.url, "Federal Register of Legislation"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " "])),
    notices.map((notice) => el("p", { class: notice.review ? "warn" : "hint" }, notice.text)),
    details);
}
