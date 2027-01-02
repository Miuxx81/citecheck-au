// The results of a whole text: a bar that counts and narrows them, then the citations in groups by
// what the writer has to do. Each is one line until it is opened.
import { CATEGORIES } from "./classify.js";
import { button, copies, el, ending, link, written } from "./dom.js";
import { VERDICTS } from "./support.js";
import { GROUPS, groupOf } from "./triage.js";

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

const placeOf = ({ place, footnote }) => (footnote ? `footnote ${footnote}` : `paragraph ${String(place || "").replace("¶", "")}`);

/** Every corrected citation, with its place. A source that could not be read stays as it was entered. */
function corrected(reports) {
  const notes = new Map();
  for (const report of reports) notes.set(report.place, [...(notes.get(report.place) || []), report]);
  return [...notes].map(([place, sources]) => [`${place} `, sources.map((report, i) => {
    const runs = has(report) ? report.form.runs : [{ text: report.input.citation }];
    // A new signal starts a new sentence (r 1.1.3).
    const next = sources[i + 1]?.form.runs?.[0]?.text || "";
    return [written(runs), i === sources.length - 1 ? ending(runs) : /^(?:See|Cf|But see)\b/.test(next) ? ". " : "; "];
  })]);
}

// What the list can be narrowed to. Worst first.
const FINDINGS = [...["no_basis", "unverifiable", "inferred", "direct"].map((code) => [code, VERDICTS[code].label, (report) => report.verdict.code === code]), ["exists", "No proposition", (report) => report.verdict.code === "exists"]];
const NEEDS = [
  ["form", "Form to correct", (report) => fixesOf(report).length > 0],
  ["confirm", "To confirm", (report) => report.verdict.basis === "few words in common"],
  ["year", "Wrong year", (report) => report.verdict.basis === "another year"],
  ["read", "Name matched", (report) => Boolean(report.readAs)],
  ["broken", "Broken reference", (report) => Boolean(report.repeats?.broken)],
  ["unread", "Not classified", (report) => report.category.id === "unclassified"],
  ["unheard", "Not compared", (report) => report.content.status === "cannot" && report.category.id !== "unclassified"],
  ["gap", "Details to add", (report) => /\{/.test(report.form.corrected || "")],
  ["format", "Content not checked", (report) => report.content.status === "format"],
];
const testOf = (rows, key) => rows.find(([one]) => one === key)?.[2] || (() => true);
/** True when a report is among those asked for. filter is {finding, kind, need}, each empty for all. */
export const shows = (report, { finding, kind, need } = {}) => testOf(FINDINGS, finding)(report) && (!kind || report.category.id === kind) && testOf(NEEDS, need)(report);

/** The bar above a list: what was found, as buttons that narrow the list. */
export function summary(reports, remarks, { filter, onFilter, onRetry, exportCsv, exportReport, text, total = reports.length }) {
  const shown = reports.filter((report) => shows(report, filter));
  // A count says how many would show, given what is chosen in the other rows.
  const chip = (row, key, label, verdict) => {
    const count = reports.filter((report) => shows(report, { ...filter, [row]: key })).length;
    const on = filter[row] === key;
    return el("button", { type: "button", class: "chip", "aria-pressed": String(on), "data-verdict": verdict, "data-filter": key, disabled: !count && !on, onclick: () => onFilter({ ...filter, [row]: on ? null : key }) }, label, el("span", { class: "count" }, String(count)));
  };
  const kinds = Object.keys(CATEGORIES).filter((id) => reports.some((report) => report.category.id === id));
  const needs = NEEDS.filter(([, , test]) => reports.some(test));
  const count = (some, test) => String(some.filter(test).length || "–");
  const row = (head, some, tag = "td") => el("tr", {}, el("th", { scope: "row" }, head), STATUS.map(([status]) => el(tag, {}, count(some, (report) => report.content.status === status))), el(tag, {}, count(some, (report) => fixesOf(report).length > 0)));
  const places = [...new Set(reports.map((report) => report.place))];
  const rows = places.filter((place) => /^Row/.test(place)).length;
  const notes = places.filter((place) => !/^(?:¶|Row)/.test(place)).length;
  const unread = reports.filter(({ verdict }) => verdict.basis === "source unavailable").length;
  const named = (n, one) => n > 0 && `${n} ${one}${n === 1 ? "" : "s"}`;
  return el("section", { class: "sheet summary", "aria-label": "Summary" },
    el("div", { class: "line-up" }, el("h2", {}, named(total, "citation")), total > reports.length ? el("span", { role: "status" }, `${reports.length} checked so far`) : el("span", { class: "hint" }, `in ${[named(places.length - notes - rows, "paragraph"), named(rows, "table row"), named(notes, "footnote")].filter(Boolean).join(", ")}`),
      (filter.finding || filter.kind || filter.need) && el("span", { role: "status" }, `Showing ${shown.length}. `, button("Show all", () => onFilter({}), { class: "plain" }))),
    el("div", { class: "chips findings", role: "group", "aria-label": "Show by finding" }, FINDINGS.filter(([code, , test]) => code !== "exists" || reports.some(test)).map(([code, label]) => chip("finding", code, label, code))),
    needs.length > 0 && el("div", { class: "chips", role: "group", "aria-label": "Show by what to do" }, needs.map(([key, label]) => chip("need", key, label))),
    unread > 0 && total === reports.length && el("p", { class: "warn" }, `The Federal Register of Legislation did not answer for ${named(unread, "citation")}. The form was checked, the content was not. `, button("Check again", onRetry, { class: "plain" })),
    remarks.filter((remark) => !/no citation\.$/.test(remark)).map((remark) => el("p", { class: "warn" }, remark)),
    el("div", { class: "line-up" }, copies(() => corrected(shown), text ? "Copy corrected citations" : "Copy corrected footnotes"), button("Save report", exportReport), button("Export CSV", exportCsv),
      el("details", { class: "table", open: Boolean(filter.kind) }, el("summary", {}, "By kind of source"),
        kinds.length > 1 && el("div", { class: "chips", role: "group", "aria-label": "Show by kind of source" }, kinds.map((id) => chip("kind", id, CATEGORIES[id][0]))),
        el("table", {},
          el("thead", {}, el("tr", {}, ["Kind of source", ...STATUS.map(([, label]) => label), "Form to correct"].map((head) => el("th", { scope: "col" }, head)))),
          el("tbody", {}, kinds.map((id) => row(CATEGORIES[id][0], reports.filter((report) => report.category.id === id)))),
          el("tfoot", {}, row("Total", reports, "th"))))));
}

/** What the results do not show, under them. */
export const scopeNote = (text) => el("div", { class: "scope-note hint" },
  el("p", {}, text && "Compare this list with your text: in an unusual layout a citation can be missed. ", "Form is checked for every citation. Content is checked for Commonwealth legislation only. Whether a case, a State or foreign law, or a secondary source exists, and what it says, is not checked."));

/** One source with no finding to sign: what it is, its corrected form, what changed and what was checked. */
export function entry(report, details) {
  const { input, form, category, content, place: at, repeats, verdict, links, location: place, source, notices } = report;
  const fixes = fixesOf(report);
  const rule = (issue, lead = "") => el("li", {}, `${lead}${issue.message}`, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`));
  const notes = form.issues.filter((issue) => issue.level !== "fix");
  return el("article", { class: "entry", "data-content": content.status, "data-kind": category.id, tabindex: "-1", "data-finding": verdict.code, "aria-label": `${placeOf(report)}: ${category.label}` },
    el("header", { class: "line-up" }, el("span", { class: "number" }, at), el("strong", {}, category.label), category.rule && el("span", { class: "hint" }, `AGLC4 r ${category.rule}`), el("span", { class: "capsule" }, VERDICTS[verdict.code] ? verdict.label : content.label)),
    input.claim && el("p", { class: "claim" }, input.claim),
    formLabel(report),
    has(report) ? el("p", { class: "law" }, written(form.runs), ending(form.runs), " ", copies(() => [[written(form.runs), ending(form.runs)]])) : el("p", { class: "law" }, input.citation),
    fixes.length > 0 && el("p", { class: "hint" }, `Entered as: ${input.citation}`),
    (fixes.length > 0 || notes.length > 0) && el("ul", {}, fixes.map((issue) => rule(issue)), notes.map((issue) => rule(issue, "Check: "))),
    el("p", {}, repeats?.label && `Refers to ${repeats.label}. `, content.status === "checked" ? verdict.reasons.join(" ") : verdict.basis === "not classified" ? verdict.reasons.join(" ") : `${content.status === "format" ? "Content not checked" : content.label}. ${content.why}`, " ",
      [link(place?.officialUrl || source?.url, "Federal Register of Legislation"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " "])),
    notices.map((notice) => el("p", { class: notice.review ? "warn" : "hint" }, notice.text)),
    details);
}

const clip = (text, most) => (text.length > most ? `${text.slice(0, most).replace(/\s+\S*$/, "")} …` : text);
/** One citation on one line: where it is, what it is cited for, what was found and why. build() makes the rest when it is opened. */
export function row(report, { id, open, build }) {
  const { input, form, verdict, content, place, repeats, category } = report;
  const why = repeats?.broken || (verdict.code === "inferred" ? verdict.meaning.replace(/^The citation exists\. /, "") : verdict.basis === "different topic" ? verdict.meaning : VERDICTS[verdict.code] || content.status === "checked" ? verdict.reasons[0] : content.why);
  const fixes = fixesOf(report).length;
  const body = el("div", { class: "more" });
  const fill = () => { if (!body.childNodes.length) body.append(build()); };
  if (open) fill();
  return el("article", { class: "row", "data-id": id, "data-verdict": verdict.code, "data-finding": verdict.code, "data-kind": category.id, "data-content": content.status, "aria-label": `${placeOf(report)}: ${VERDICTS[verdict.code] ? verdict.label : category.label}` },
    el("details", { open, ontoggle: ({ target }) => { if (target.open) fill(); } },
      el("summary", {},
        el("span", { class: "number" }, place),
        el("span", { class: "what" },
          input.claim && el("span", { class: "law" }, clip(input.claim, 160)),
          el("span", { class: "cited" }, has(report) ? [written(form.runs)] : input.citation, fixes > 0 && el("span", { class: "hint" }, ` ${fixes} form ${fixes === 1 ? "correction" : "corrections"}`)),
          el("span", { class: "why" }, why)),
        el("span", { class: "capsule" }, VERDICTS[verdict.code] ? verdict.label : category.label)),
      body));
}

/** The groups that rows go into. Those with something to do are open. */
export const groups = () => GROUPS.map(({ id, title, hint }) => el("details", { class: "group", "data-group": id, open: id !== "rest", hidden: true },
  el("summary", {}, el("h2", {}, title, " ", el("span", { class: "count" })), hint && el("span", { class: "hint" }, hint)), el("div", { class: "rows-in" })));
export { groupOf };
