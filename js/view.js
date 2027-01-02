// What checks look like: counts that narrow the list, a line for each citation under its finding,
// and the evidence under that line when it is opened.
import { button, copies, el, ending, link, written } from "./dom.js";
import { VERDICTS } from "./support.js";
import { GROUPS } from "./triage.js";

export const niceDay = (day) => new Date(day.length > 10 ? day : `${day}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });
const many = (n, one) => `${n} ${one}${n === 1 ? "" : "s"}`;
const hint = (...text) => el("span", { class: "hint" }, ...text);
const fixesOf = ({ form }) => form.issues.filter((issue) => issue.level === "fix");
const cited = ({ form, input }) => (form.runs?.length ? [written(form.runs), ending(form.runs)] : [input.citation]);
const plain = (text) => text.replace(/\*/g, "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[\s.]+$/, "").trim();
const lawOf = ({ repeats, form }) => (repeats?.stands || form.core || "").replace(/\*/g, "").match(/^.*?\(Cth\)|^(?:Australian |Commonwealth )?Constitution/)?.[0];

/** What the list can be narrowed to: a finding, or something to put right. */
const FILTERS = [...GROUPS.map(({ id, title }) => [id, title, ({ verdict }) => verdict.code === id]),
  ["form", "Form to correct", (report) => fixesOf(report).length > 0], ["year", "Wrong year", ({ verdict }) => verdict.basis === "another year"]];
export const shows = (report, filter) => !filter || FILTERS.find(([id]) => id === filter)[2](report);

/** Every corrected citation with its place. A source that could not be read stays as it was entered. */
function corrected(reports) {
  const notes = new Map();
  for (const report of reports) notes.set(report.place, [...(notes.get(report.place) || []), report]);
  // A new signal starts a new sentence (r 1.1.3).
  return [...notes].map(([place, sources]) => [`${place} `, sources.map((report, i) => [written(report.form.runs || [{ text: report.input.citation }]), i === sources.length - 1 ? ending(report.form.runs || []) : /^(?:See|Cf|But see)\b/.test(sources[i + 1].form.runs?.[0]?.text || "") ? ". " : "; "])]);
}

/** The counts, and what can be done with the list. */
export function summary(reports, { filter, total, text, remarks, onFilter, onRetry, exportCsv, exportReport }) {
  const shown = reports.filter((report) => shows(report, filter));
  const places = [...new Set(reports.map(({ place }) => place))];
  const unread = reports.filter(({ verdict }) => verdict.basis === "source unavailable").length;
  const count = (test) => places.filter((place) => test.test(place)).length;
  const where = [[count(/^¶/), "paragraph"], [count(/^Row/), "table row"], [count(/^(?!¶|Row)/), "footnote"]].filter(([n]) => n).map(([n, one]) => many(n, one)).join(", ");
  return el("section", { class: "summary", "aria-label": "Summary" },
    el("h2", {}, many(total, "citation"), " ", hint(total > reports.length ? `${reports.length} checked so far` : `in ${where}`)),
    [FILTERS.slice(0, 5), FILTERS.slice(5)].map((some) => el("div", { class: "counts", role: "group", "aria-label": "Show only" }, some.map(([id, title, test]) => {
      const n = reports.filter(test).length;
      return (n > 0 || VERDICTS[id]) && el("button", { type: "button", "aria-pressed": String(filter === id), "data-filter": id, "data-verdict": id, disabled: !n, onclick: () => onFilter(filter === id ? "" : id) }, el("b", {}, String(n)), ` ${title}`);
    }))),
    unread > 0 && total === reports.length && el("p", { class: "warn" }, `The Federal Register of Legislation did not answer for ${many(unread, "citation")}. The form was checked, the content was not. `, button("Check again", onRetry, { class: "plain" })),
    remarks.filter((remark) => !/no citation\.$/.test(remark)).map((remark) => el("p", { class: "warn" }, remark)),
    el("p", { class: "line-up" }, copies(() => corrected(shown), text ? "Copy corrected citations" : "Copy corrected footnotes"), button("Save report", exportReport, { class: "plain" }), button("Export CSV", exportCsv, { class: "plain" })),
    text && total === reports.length && el("p", { class: "hint" }, "Compare this list with your text. In an unusual layout a citation can be missed."));
}

/** One place for each finding. What needs nothing is closed. */
export const groups = () => GROUPS.map(({ id, title }) => el("details", { class: "group", "data-group": id, "data-verdict": id, open: id !== "direct", hidden: true },
  el("summary", { class: "side" }, el("h2", {}, title), el("span", { class: "count" })), el("div", { class: "rows" })));

/** Set marks in a text. ranges are {at: [from, to], kind}. */
const MARKS = { same: "In both texts", other: "Paraphrase", none: "Not in the provision", omitted: "Not in your text" };
function marked(text, ranges) {
  const out = [];
  let from = 0;
  for (const { at, kind } of [...ranges].sort((a, b) => a.at[0] - b.at[0])) {
    if (at[0] < from) continue;
    out.push(text.slice(from, at[0]), el("mark", { class: kind, title: MARKS[kind] }, text.slice(...at)));
    [, from] = at;
  }
  return [...out, text.slice(from)];
}

/** One citation: where it is, what it is cited for, what was found and why. The rest is built when it is opened. */
export function row(item, on, { open = false, number = item.report.place || "" } = {}) {
  const { input, verdict, content, repeats, category, marks } = item.report;
  // A provision on another topic shares only chance words.
  const marking = verdict.basis === "different topic" ? [] : marks;
  const why = repeats?.broken || (verdict.code === "inferred" && input.claim ? verdict.meaning.replace(/^The citation exists\. /, "") : verdict.basis === "different topic" ? verdict.meaning : content.status === "checked" || VERDICTS[verdict.code] ? verdict.reasons[0] : content.why);
  const fixes = fixesOf(item.report).length;
  const body = el("div", { class: "more" });
  const fill = () => { if (!body.childNodes.length) body.append(evidence(item, marking, why, on)); };
  if (open) fill();
  return el("details", { class: "row", open, "data-id": item.id, "data-verdict": verdict.code, "data-kind": category?.id, "data-content": content.status, ontoggle: ({ target }) => target.open && fill() },
    el("summary", {}, el("span", { class: "number" }, number),
      el("span", { class: "what" },
        input.claim && el("span", { class: "law claim" }, marked(input.claim, marking.map(({ kind, claim }) => ({ at: claim, kind })))),
        el("span", { class: "cited" }, cited(item.report), fixes > 0 && hint(` ${many(fixes, "form correction")}`), item.decision && hint(` Signed ${item.decision.by}: ${VERDICTS[item.decision.verdict].label}`)),
        el("span", { class: "why" }, why))),
    body);
}

// Notes that only list what the marks in the text show. They stay in the report and the CSV file, and
// for an inferred finding, where the reader has to weigh each difference.
const SHOWN = /^(?:Not in the provision|The provision has few words|Paraphrase|Same words|Omitted)/;

/** The evidence, as a list of named parts. */
function evidence(item, marking, said, on) {
  const { report } = item;
  const { input, verdict, location: place, source, text, elsewhere, links, notices, omitted, form, category, content, repeats, suggestions = [], related = [], namesake } = report;
  const law = lawOf(report);
  const parts = [];
  const part = (name, ...children) => { const filled = children.flat(3).filter(Boolean); if (filled.length) parts.push(el("dt", {}, name), el("dd", {}, filled)); };
  const swap = (label, citation) => button(label, () => on.swap(input, citation), { class: "plain" });

  part("Did you mean", suggestions.map((citation) => el("p", { class: "law" }, swap(citation, citation))));
  for (const { citation, label, why } of related) part("If you meant", el("p", { class: "law" }, citation), el("p", {}, `${label}. ${why}`), swap("Use this citation", citation));
  if (namesake) {
    const number = namesake.pin.split(" ").at(-1);
    part("Same number", el("p", { class: "law" }, `${namesake.pin} ${namesake.heading}`), el("p", {}, `Section ${number} of the Act is “${namesake.here}”. ${namesake.schedule} is in schedule ${namesake.pin.split(" ")[1]} and has its own s ${number}.`), law && swap(`Use ${namesake.pin}`, `${law} ${namesake.pin}`));
  }
  // The closest is shown in full, and any other by its name.
  const [near, ...others] = elsewhere;
  const closer = () => near && part(near.exact ? "Quotation found at" : "Closer provision", el("p", {}, el("b", {}, `${near.pin} ${near.heading}`)), el("blockquote", { class: "law" }, near.text), law && swap(`Use ${near.pin}`, `${law} ${near.pin}`),
    others.length > 0 && el("p", { class: "hint" }, `Similar words: ${others.map(({ pin, heading }) => `${pin} ${heading}`).join("; ")}.`));
  // When the citation is wrong, the provision that may be meant comes before the one cited.
  if (verdict.code === "no_basis") closer();
  if (text.length) {
    const words = provision(text, marking, /different topic|few words in common/.test(verdict.basis) ? [] : omitted);
    // With a closer one found, the provision cited is only worth a look.
    part(near && verdict.code === "no_basis" ? "Provision cited" : "The provision", near && verdict.code === "no_basis" ? el("details", {}, el("summary", {}, place.trail.at(-1)), words) : [el("p", {}, el("b", {}, place.trail.at(-1)), " ", hint(place.trail.slice(0, -1).join(" / "))), words]);
  }
  if (verdict.code !== "no_basis") closer();
  const fixes = fixesOf(report);
  if (form.runs?.length) {
    part("AGLC4 form", el("p", { class: "law" }, cited(report), " ", copies(() => [cited(report)])),
      !fixes.length ? hint("Correct as entered.") : [el("p", { class: "hint" }, `${plain(form.corrected) === plain(input.citation) ? "Still to correct" : "Entered as"}: ${input.citation}`), fixes.map((issue) => el("p", {}, issue.message, hint(` r ${issue.rule}`)))]);
  }
  part("Notes", [...(verdict.meaning === said ? verdict.reasons : verdict.reasons.slice(1)), ...form.issues.filter((issue) => issue.level !== "fix").map((issue) => `${issue.message} (AGLC4 r ${issue.rule})`), ...notices.map((notice) => notice.text), repeats?.label && `Refers to ${repeats.label}.`, content.status === "format" && content.why]
    .filter((note, i, all) => note && note !== said && !/^Similar titles/.test(note) && !(verdict.code === "no_basis" && SHOWN.test(note)) && all.indexOf(note) === i).map((note) => el("p", {}, note)));
  part("Source", el("p", {}, category && `${category.label}. `, source?.registerId && `Federal Register of Legislation, ${source.registerId}, in force from ${niceDay(source.start)}. `, [link(place?.officialUrl, "Provision"), link(source?.url, "Act"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " "])));
  part("Read by AI", item.readings.map((reading) => [el("p", {}, el("b", {}, `${reading.reader}: ${VERDICTS[reading.verdict].label}`), reading.verdict !== verdict.code && " (differs from the finding)", ` ${reading.reason}`), reading.quote && el("p", { class: "law" }, `“${reading.quote}”`)]));
  part("Your decision", decision(item, on));
  return el("dl", {}, parts);
}

function provision(text, marking, omitted) {
  const inLine = (line, index) => {
    const same = marking.filter((mark) => mark.line === index).map(({ law, kind }) => ({ at: law, kind })).sort((a, b) => a.at[0] - b.at[0]);
    // What is left out is set around the words that do have a counterpart.
    const rest = omitted.flatMap((phrase) => {
      let from = line.text.indexOf(phrase);
      const end = from + phrase.length;
      return from < 0 ? [] : [...same.filter(({ at }) => at[0] >= from && at[1] <= end), { at: [end, end] }].map(({ at }) => { const piece = { at: [from, at[0]], kind: "omitted" }; [, from] = at; return piece; });
    });
    return [...same, ...rest.filter(({ at }) => at[1] > at[0])];
  };
  return el("blockquote", { class: "law", tabindex: "0", "aria-label": "Text of the provision" }, text.slice(0, 60).map((line, index) => el("p", { class: `line ${line.kind}${line.opening ? " opening" : ""}`, style: `--depth: ${Math.min(Math.max(line.path.length, 1), 4) - 1}` }, line.label && el("span", { class: "label" }, line.label), el("span", {}, marked(line.text, inLine(line, index))))),
    text.length > 60 && hint(`First 60 of ${text.length} paragraphs.`));
}

/** A person's own finding. With nothing found there is nothing to sign. */
function decision({ id, decision: made, report }, on) {
  const ask = report.text.length > 0 && report.input.claim && el("p", {}, button("Ask the AI readers", () => on.ask(id), { class: "plain" }), hint(" Needs your own AI key. Sends this check to that provider."));
  const remove = on.remove && el("p", {}, button("Check again", () => on.again(report.input), { class: "plain" }), " ", button("Remove", () => on.remove(id), { class: "plain" }));
  if (made) return [el("p", {}, el("b", { "data-verdict": made.verdict }, VERDICTS[made.verdict].label), ` ${made.note}`), el("p", {}, `${made.by}, ${niceDay(made.at)} `, button("Reopen", () => on.decide(id, null), { class: "plain" })), ask, remove];
  if (!VERDICTS[report.verdict.code]) return [remove];
  const status = el("p", { class: "warn", role: "status" });
  const form = el("form", {
    class: "line-up", novalidate: true, onsubmit: (event) => {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form));
      decision.by = values.by;
      const { ok, reason, field } = on.decide(id, values);
      if (!ok) { status.textContent = reason; form.elements[field]?.focus(); }
    },
  }, el("select", { name: "verdict", "aria-label": "Decision" }, el("option", { value: "" }, "Choose a finding"), Object.values(VERDICTS).map(({ code, label }) => el("option", { value: code }, label))),
  el("input", { type: "text", name: "note", maxlength: "1000", autocomplete: "off", placeholder: "Note", "aria-label": "Note" }),
  el("input", { type: "text", name: "by", maxlength: "60", autocomplete: "off", placeholder: "Initials", "aria-label": "Initials", value: decision.by }), el("button", { type: "submit" }, "Sign"));
  return [el("details", {}, el("summary", {}, "Unsigned. Sign it"), form, status, ask), remove];
}
