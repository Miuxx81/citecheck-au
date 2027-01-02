// The report: one file with every result, its evidence and who signed it. It opens in any browser,
// prints, and holds no script.
import { VERDICTS } from "./support.js";
import { GROUPS, groupOf } from "./triage.js";

const safe = (text) => String(text ?? "").replace(/[&<>"]/g, (sign) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[sign]));
const italic = (text) => safe(text).replace(/\*([^*]+)\*/g, "<i>$1</i>");
const day = (at) => new Date(at).toLocaleString("en-AU", { dateStyle: "long", timeStyle: "short" });
const web = (url) => /^https?:\/\//.test(url || "");

function one({ id, report, readings = [], decision }) {
  const { input, form, verdict, content, source, location: place, text = [], elsewhere = [], related = [], namesake, notices = [], links = [], checkedAt, repeats } = report;
  const fixes = form.issues.filter((issue) => issue.level === "fix");
  const line = (name, value) => (value ? `<dt>${name}</dt><dd>${value}</dd>` : "");
  const url = place?.officialUrl || source?.url || links[0]?.url;
  return `<article><h3>${safe(report.place || id)}. ${safe(VERDICTS[verdict.code] ? verdict.label : content?.label || verdict.label)}</h3><dl>${[
    line("Proposition", safe(input.claim)), line("Entered as", safe(input.citation)), line("AGLC4 form", form.corrected && italic(form.corrected)),
    line("Form corrected", fixes.map((issue) => `${safe(issue.message)} (r ${safe(issue.rule)})`).join("<br>")),
    line("Refers to", safe(repeats?.label || repeats?.broken)), line("Why", safe([verdict.code === "inferred" ? verdict.meaning : "", ...verdict.reasons].filter(Boolean).join(" "))),
    line("Provision", text.length ? `<blockquote>${text.slice(0, 40).map(({ label, text: words, path = [] }) => `<p style="margin-left:${Math.max(0, path.length - 1) * 1.5}em">${safe(label ? `${label} ${words}` : words)}</p>`).join("")}${text.length > 40 ? `<p>First 40 of ${text.length} paragraphs.</p>` : ""}</blockquote>` : ""),
    line("Closer provision", elsewhere.map((other) => `${safe(other.pin)} ${safe(other.heading)}`).join("<br>")), line("Another year", related.map((other) => `${safe(other.citation)}: ${safe(other.label)}`).join("<br>")),
    line("Same number in the schedule", namesake && `${safe(namesake.pin)} ${safe(namesake.heading)}`), line("Notices", notices.map((notice) => safe(notice.text)).join("<br>")),
    line("Source", source?.registerId ? `${safe(source.name)}, ${safe(source.registerId)}, in force from ${safe(source.start)}. Federal Register of Legislation.` : safe(`${content?.label || ""}. ${content?.why || ""}`)),
    line("Link", web(url) && `<a href="${safe(url)}">${safe(url)}</a>`), line("AI readings (advisory)", readings.map((reading) => `${safe(reading.reader)}: ${safe(VERDICTS[reading.verdict].label)}. ${safe(reading.reason)}`).join("<br>")),
    line("Decision", decision ? `${safe(VERDICTS[decision.verdict].label)}, signed ${safe(decision.by)}, ${safe(decision.at.slice(0, 10))}. ${safe(decision.note)}` : VERDICTS[verdict.code] ? "Unsigned" : ""), line("Checked", day(checkedAt)),
  ].join("")}</dl></article>`;
}

/** :return: The report as one HTML document. */
export function reportOf(items, now = new Date()) {
  const ordered = [...items].sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1)));
  const groups = GROUPS.map((group) => [group, ordered.filter((item) => groupOf(item.report) === group.id)]).filter(([, some]) => some.length);
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>CiteCheck AU report</title><style>
body{max-width:46rem;margin:2rem auto;padding:0 1.25rem;color:#1C2434;font:400 1rem/1.5 Georgia,"Times New Roman",serif}h1,h2,h3{color:#1C3557;line-height:1.25}h1{font-size:1.75rem;margin-bottom:.25rem}h2{font-size:1.25rem;margin:2rem 0 0;padding-top:.75rem;border-top:2px solid #1C3557}h3{font-size:1.0625rem;margin:1.5rem 0 .25rem}article{break-inside:avoid-page}dl{display:grid;grid-template-columns:10rem minmax(0,1fr);gap:.2rem 1rem;margin:0}dt{color:#5B6373}dd{margin:0;overflow-wrap:anywhere}blockquote{margin:0;padding-left:.75rem;border-left:3px solid #B08D4F}blockquote p{margin:0 0 .25rem}@media(max-width:36rem){dl{display:block}dt{margin-top:.5rem}}
</style></head><body><h1>CiteCheck AU report</h1><p>${ordered.length} ${ordered.length === 1 ? "citation" : "citations"}, ${day(now)}. ${groups.map(([group, some]) => `${group.title}: ${some.length}`).join(". ")}.</p>
<p>Form is checked against AGLC4 for every citation. Content is checked for Commonwealth legislation only, against the Federal Register of Legislation. The check compares wording and does not reason about law. Not legal advice. Legislation: © Commonwealth of Australia, CC BY 4.0.</p>
${groups.map(([group, some]) => `<section><h2>${safe(group.title)} (${some.length})</h2>${some.map(one).join("")}</section>`).join("")}</body></html>`;
}

export function saveReport(items) {
  const url = URL.createObjectURL(new Blob([reportOf(items)], { type: "text/html;charset=utf-8" }));
  Object.assign(document.createElement("a"), { href: url, download: "citecheck-report.html" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
