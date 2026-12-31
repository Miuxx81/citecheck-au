// The page: the form, the result sheet and the review desk. App.desk is shared with the
// assistant's actions, so the page and the agents work on the same checks.
import { Checker } from "./checker.js";
import { splitCitations } from "./citation.js";
import { Desk } from "./desk.js";
import { readEpub } from "./epub.js";
import { Register, localDay } from "./frl.js";
import { parseAct } from "./statute.js";
import { VERDICTS, contentTerms, stem } from "./support.js";

const SAMPLES = [
  { label: "A deadline the Act never set", claim: "An entity must notify the Commissioner of an eligible data breach within 72 hours.", citation: "Privacy Act 1988 (Cth) s 26WK(2)" },
  { label: "The right words, the wrong section", claim: "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.", citation: "Competition and Consumer Act 2010 (Cth) s 18" },
  { label: "“Must” where the Act says “may”", claim: "A court must have regard to the number of individuals affected by the interference with privacy.", citation: "Privacy Act 1988 (Cth) s 13G(1B)" },
  { label: "An Act that does not exist", claim: "", citation: "Privacy Protection Act 1997 (Cth) s 12" },
  { label: "An exact quotation", claim: "Trade among the States “shall be absolutely free”.", citation: "Constitution s 92" },
  { label: "A case with a database's citation", claim: "", citation: "Mabo v Queensland (No 2) [1992] HCA 23 at 45" },
];

const $ = (selector) => document.querySelector(selector);

/** Make an element. Text is always set as text, so nothing from a source runs as code. */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === null || value === undefined || value === false) continue;
    if (name === "class") node.className = value;
    else if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? "" : value);
  }
  for (const child of children.flat()) if (child !== null && child !== undefined && child !== "") node.append(child);
  return node;
}

const niceDay = (day) => new Date(`${String(day).slice(0, 10)}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** Mark whole phrases, such as a figure the provision does not have. */
function markPhrases(text, phrases, className, rest) {
  const wanted = (phrases || []).filter(Boolean).map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!wanted.length) return rest(text);
  return text.split(new RegExp(`(${wanted.join("|")})`, "i")).flatMap((piece, i) => (i % 2 ? [el("mark", { class: className }, piece)] : rest(piece)));
}

/** Split text so that words in a set of stems can be marked. */
function markWords(text, stems, className) {
  if (!stems?.size) return [text];
  const out = [];
  let plain = "";
  for (const piece of text.split(/([A-Za-z][A-Za-z'’]*)/)) {
    if (/^[A-Za-z]/.test(piece) && stems.has(stem(piece.replace(/’/g, "'")))) {
      if (plain) out.push(plain);
      plain = "";
      out.push(el("mark", { class: className }, piece));
    } else plain += piece;
  }
  if (plain) out.push(plain);
  return out;
}

export class App {
  static start() {
    const register = new Register({ readEpub, parseAct });
    let storage = null;
    try { storage = window.localStorage; } catch { /* Private windows can block it. The desk then lasts until the page closes. */ }
    App.register = register;
    App.desk = new Desk({ checker: new Checker({ register }), storage });
    App.current = null;
    App.desk.onChange(() => { App.showDesk(); App.refreshResult(); });
    App.listen();
    App.showSamples();
    App.showDesk();
  }

  static listen() {
    $("#check-form").addEventListener("submit", (event) => { event.preventDefault(); App.submit(); });
    for (const radio of document.querySelectorAll('input[name="mode"]')) radio.addEventListener("change", App.changeMode);
    $("#desk-filter").addEventListener("change", App.showDesk);
    $("#export-csv").addEventListener("click", () => App.save("citecheck-record.csv", "text/csv", App.desk.toCsv()));
    $("#export-md").addEventListener("click", () => App.save("citecheck-record.md", "text/markdown", App.desk.toMarkdown()));
    $("#clear-desk").addEventListener("click", App.clearDesk);
    // Ctrl or Command with Enter checks from inside a text box.
    $("#check-form").addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); App.submit(); } });
  }

  static changeMode() {
    const list = $('input[name="mode"]:checked').value === "list";
    $("#one-fields").hidden = list;
    $("#list-fields").hidden = !list;
    $("#check-button").textContent = list ? "Check all" : "Check";
  }

  static say(text) { $("#check-status").textContent = text; }

  static async submit() {
    if (App.busy) return;
    const list = $('input[name="mode"]:checked').value === "list";
    const jobs = list ? App.readList($("#list").value) : [{ claim: $("#claim").value, citation: $("#citation").value }];
    if (!jobs.length || !jobs[0].citation.trim()) {
      App.say(list ? "Paste at least one footnote." : "Enter a citation.");
      $(list ? "#list" : "#citation").focus();
      return;
    }
    await App.run(jobs, $("#as-at").value);
  }

  /** "Claim | citation" lines. A footnote with several sources becomes several checks. */
  static readList(text) {
    const jobs = [];
    for (const line of text.split(/\n/).map((part) => part.trim()).filter(Boolean)) {
      const bar = line.lastIndexOf("|");
      const claim = bar > 0 ? line.slice(0, bar).trim() : "";
      for (const citation of splitCitations(bar > 0 ? line.slice(bar + 1) : line)) jobs.push({ claim, citation });
    }
    return jobs.slice(0, 60);
  }

  static async run(jobs, asAt) {
    App.busy = true;
    const button = $("#check-button");
    button.disabled = true;
    try {
      let last = null;
      for (const [index, job] of jobs.entries()) {
        App.say(jobs.length > 1 ? `Checking ${index + 1} of ${jobs.length}…` : "Opening the Register… A long Act can take a few seconds.");
        last = await App.desk.check({ ...job, asAt });
      }
      if (jobs.length > 1) {
        const { waiting } = App.desk.counts();
        App.say(`Checked ${jobs.length}. ${waiting} on the desk ${waiting === 1 ? "waits" : "wait"} for you.`);
        $("#desk").scrollIntoView({ block: "start" });
      } else {
        App.say("");
        App.show(last.id, true);
      }
    } catch (error) {
      console.error(error);
      App.say("Something in this page failed, so there is no result. Reload and try again.");
    } finally {
      App.busy = false;
      button.disabled = false;
    }
  }

  static showSamples() {
    $("#samples").replaceChildren(...SAMPLES.map((sample) => el("li", {}, el("button", { type: "button", onclick: () => App.useSample(sample) }, sample.label))));
  }

  static useSample(sample) {
    $('input[name="mode"][value="one"]').checked = true;
    App.changeMode();
    $("#claim").value = sample.claim;
    $("#citation").value = sample.citation;
    $("#as-at").value = "";
    App.submit();
  }

  // The result sheet

  static show(id, move = false) {
    const item = App.desk.find(id);
    const sheet = $("#result");
    App.current = item ? id : null;
    sheet.hidden = !item;
    if (!item) return;
    sheet.replaceChildren(...App.sheet(item));
    sheet.dataset.verdict = item.report.verdict.code;
    if (move) {
      sheet.focus({ preventScroll: true });
      sheet.scrollIntoView({ block: "start" });
    }
  }

  static refreshResult() {
    if (App.current && !App.desk.find(App.current)) App.show(null);
    else if (App.current && !$("#result").contains(document.activeElement)) App.show(App.current);
  }

  static sheet(item) {
    const { report } = item;
    const { verdict } = report;
    const matched = new Set((report.matched || []).map((word) => stem(word)));
    for (const { quote, found } of report.quotes || []) if (found) for (const term of contentTerms(quote).keys()) matched.add(term);
    const missing = new Set((report.missing || []).map((word) => stem(word)));
    const words = (text) => markPhrases(text, report.figures, "absent", (piece) => markWords(piece, missing, "absent"));
    const [first, ...others] = verdict.reasons;
    const claim = el("div", { class: "side claim" },
      el("h3", {}, "You say"),
      report.input.claim ? el("p", { class: "words" }, words(report.input.claim)) : el("p", { class: "words empty" }, "No claim given. Only the citation was checked."),
      el("p", { class: "cited" }, report.input.citation || "No citation"));
    const law = el("div", { class: "side law" }, el("h3", {}, report.kind === "case" ? "The source" : "The Act says"), App.lawText(report, matched));
    return [
      el("div", { class: "finding" }, el("h2", {}, verdict.label), el("p", { class: "meaning" }, verdict.meaning), el("p", { class: "because" }, first)),
      el("div", { class: "compare" }, claim, el("div", { class: "tie", "aria-hidden": "true" }), law),
      el("div", { class: "more-found" },
        others.length ? el("ul", { class: "reasons" }, others.map((reason) => el("li", {}, reason))) : null,
        report.elsewhere.length ? App.elsewhere(report) : null,
        report.notices.length ? el("div", { class: "notices" }, report.notices.map((notice) => el("p", { class: notice.review ? "warn" : "" }, notice.text))) : null),
      el("div", { class: "under" }, App.formCheck(report), App.review(item)),
    ];
  }

  static lawText(report, matched) {
    const { source, location } = report;
    const box = el("div", { class: "statute" });
    if (location?.trail?.length) box.append(el("ol", { class: "trail", "aria-label": "Position in the Act" }, location.trail.map((step) => el("li", {}, step))));
    if (report.text.length) {
      const long = report.text.length > 60;
      const lines = report.text.slice(0, long ? 60 : undefined).map((line) => App.lawLine(line, matched));
      box.append(el("div", { class: "lines", tabindex: "0", role: "group", "aria-label": "Text of the provision" }, lines, long ? el("p", { class: "more" }, `The first 60 of ${report.text.length} paragraphs. Open the official text for the rest.`) : null));
    } else {
      box.append(el("p", { class: "words empty" }, report.kind === "case" ? report.source.name : "There is no text to show."));
    }
    const links = [];
    if (location?.officialUrl) links.push(el("a", { href: location.officialUrl, target: "_blank", rel: "noopener noreferrer" }, "Open this provision in the official text"));
    if (source?.url) links.push(el("a", { href: source.url, target: "_blank", rel: "noopener noreferrer" }, "See the law on the Register"));
    for (const link of report.links) links.push(el("a", { href: link.url, target: "_blank", rel: "noopener noreferrer" }, link.label), el("span", { class: "soft" }, link.note));
    if (source?.registerId) links.unshift(el("span", {}, `${source.name}, compilation ${source.compilation ?? "unnumbered"}, in force from ${niceDay(source.start)}. Read ${niceDay(localDay(new Date(report.checkedAt)))}.`));
    if (links.length) box.append(el("p", { class: "source" }, links));
    return box;
  }

  static lawLine(line, matched) {
    const depth = Math.min(line.path?.length || 0, 4);
    if (line.kind === "heading") return el("p", { class: "line heading" }, line.label ? `${line.label} ` : "", line.text);
    return el("p", { class: `line ${line.kind}${line.opening ? " opening" : ""}`, "data-depth": line.label ? depth : Math.max(depth, line.kind === "text" ? 1 : 0) },
      line.label ? el("span", { class: "label" }, line.label) : null, el("span", {}, markWords(line.text, matched, "present")));
  }

  static elsewhere(report) {
    const again = (found) => {
      const cite = report.form.corrected?.replace(/\*/g, "") || report.input.citation;
      const base = cite.match(/^(.*?\((?:Cth)\)|(?:Australian |Commonwealth )?Constitution)/)?.[1];
      if (!base) return null;
      return el("button", { type: "button", onclick: () => { $("#claim").value = report.input.claim; $("#citation").value = `${base} ${found.pin}`; App.submit(); } }, `Check ${found.pin}`);
    };
    return el("div", { class: "elsewhere" },
      el("h3", {}, report.elsewhere[0].exact ? "Your quotation is here" : "Closer provisions in the same Act"),
      report.elsewhere.map((found) => el("div", { class: "found" }, el("p", {}, el("strong", {}, `${found.pin} `), found.heading), el("p", { class: "snippet" }, found.text), again(found))));
  }

  static formCheck(report) {
    const { form } = report;
    if (!form?.applies) return null;
    const fixes = form.issues.filter((issue) => issue.level === "fix");
    const checks = form.issues.filter((issue) => issue.level === "check");
    const line = (issue) => el("li", {}, issue.message, el("span", { class: "rule" }, ` AGLC4 r ${issue.rule}`));
    const copy = el("button", { type: "button", onclick: () => App.copyCitation(form, copy) }, "Copy with italics");
    return el("section", { class: "form", "aria-label": "Citation form" },
      el("h3", {}, fixes.length ? `Citation form: ${fixes.length} to fix` : "Citation form: nothing to fix"),
      el("p", { class: "corrected" }, el("i", {}, form.parts.italic), form.parts.roman, "."),
      copy,
      fixes.length ? el("ul", { class: "fixes" }, fixes.map(line)) : null,
      checks.length ? el("details", {}, el("summary", {}, `${checks.length} to check yourself`), el("ul", {}, checks.map(line))) : null);
  }

  static async copyCitation(form, button) {
    const plain = `${form.parts.italic}${form.parts.roman}`;
    const html = el("p", {}, el("i", {}, form.parts.italic), form.parts.roman).innerHTML;
    try {
      if (window.ClipboardItem && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([plain], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      } else await navigator.clipboard.writeText(plain);
      button.textContent = "Copied";
    } catch {
      button.textContent = "Copying is blocked. Select the text instead.";
    }
    setTimeout(() => { button.textContent = "Copy with italics"; }, 2500);
  }

  // A person's review

  static review(item) {
    const { report, readings, decision } = item;
    const box = el("section", { class: "review", "aria-label": "Your review" }, el("h3", {}, decision ? "Decided" : App.desk.needsReview(item) ? "This needs a person" : "Your review"));
    // A notice is already shown beside the finding. Point to it here instead of repeating it.
    const shown = new Set(report.notices.map((notice) => notice.text));
    const points = report.verdict.review.filter((point) => !shown.has(point));
    if (points.length < report.verdict.review.length) points.push("Read the notice about this text above.");
    if (!decision && points.length) box.append(el("ul", {}, points.map((point) => el("li", {}, point))));
    for (const reading of readings) {
      box.append(el("div", { class: "reading" },
        el("p", {}, el("strong", {}, `${reading.reader} read it as: ${VERDICTS[reading.verdict].label.toLowerCase()}`)),
        reading.quote ? el("blockquote", {}, reading.quote) : null,
        el("p", {}, reading.reason),
        el("p", { class: "soft" }, reading.verdict === report.verdict.code ? "An AI model's opinion. It agrees with the check." : "An AI model's opinion. It differs from the check, so a person should decide.")));
    }
    if (decision) {
      box.append(
        el("p", { class: "decision", "data-verdict": decision.verdict }, el("strong", {}, VERDICTS[decision.verdict].label), ` by ${decision.by}, ${niceDay(localDay(new Date(decision.at)))}`),
        decision.note ? el("p", {}, decision.note) : null,
        decision.verdict !== report.verdict.code ? el("p", { class: "soft" }, `The check found: ${report.verdict.label.toLowerCase()}. Both are kept in the record.`) : "",
        el("button", { type: "button", onclick: () => { App.desk.undecide(item.id); App.show(item.id); } }, "Reopen"));
      return box;
    }
    const error = el("p", { class: "status", role: "status" });
    const form = el("form", { class: "decide", novalidate: true },
      el("fieldset", {}, el("legend", {}, "After reading the source, I find the claim"),
        Object.values(VERDICTS).map((verdict) => el("label", {}, el("input", { type: "radio", name: `decide-${item.id}`, value: verdict.code }), ` ${verdict.label}`))),
      el("label", { for: `by-${item.id}` }, "Your name or initials"), el("input", { id: `by-${item.id}`, type: "text", maxlength: "60", autocomplete: "name" }),
      el("label", { for: `note-${item.id}` }, "Note ", el("span", { class: "soft" }, "(optional)")), el("textarea", { id: `note-${item.id}`, rows: "2", maxlength: "1000" }),
      el("button", { type: "submit" }, "Record my decision"), error);
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const result = App.desk.decide(item.id, { verdict: form.querySelector("input[type=radio]:checked")?.value, by: form.querySelector(`#by-${item.id}`).value, note: form.querySelector("textarea").value });
      if (!result.ok) {
        error.textContent = result.reason;
        (result.field === "by" ? form.querySelector(`#by-${item.id}`) : form.querySelector("input[type=radio]"))?.focus();
        return;
      }
      App.show(item.id);
      $("#result .review")?.scrollIntoView({ block: "nearest" });
    });
    box.append(form);
    return box;
  }

  // The desk

  static showDesk() {
    const { total, waiting, decided } = App.desk.counts();
    const filter = $("#desk-filter").value;
    const items = App.desk.items.filter((item) => filter === "all" || (filter === "waiting" ? App.desk.needsReview(item) : item.decision));
    $("#desk-summary").textContent = total ? `${total} checked. ${waiting} waiting for a person. ${decided} decided.` : "Nothing checked yet. Each check you run is kept here until you clear it.";
    const badge = $("#nav-waiting");
    badge.hidden = !waiting;
    badge.textContent = waiting;
    badge.setAttribute("aria-label", `${waiting} waiting`);
    for (const id of ["#export-csv", "#export-md", "#clear-desk", "#desk-filter"]) $(id).disabled = !total;
    $("#desk-list").replaceChildren(...items.map(App.deskRow));
    if (App.desk.storageFull) $("#desk-summary").textContent += " This browser's storage is full, so new checks will be lost when you close the page.";
  }

  static deskRow(item) {
    const { report, decision } = item;
    const state = decision ? `${VERDICTS[decision.verdict].label}, decided by ${decision.by}` : App.desk.needsReview(item) ? "Waiting for a person" : "No review needed";
    return el("li", { "data-verdict": report.verdict.code },
      el("button", { class: "open", type: "button", onclick: () => App.show(item.id, true) },
        el("span", { class: "row-verdict" }, report.verdict.label),
        el("span", { class: "row-cite" }, report.input.citation),
        report.input.claim ? el("span", { class: "row-claim" }, report.input.claim) : null,
        el("span", { class: decision ? "row-state done" : "row-state" }, state)),
      el("button", { class: "drop", type: "button", "aria-label": `Remove ${report.input.citation}`, onclick: () => App.desk.remove(item.id) }, "Remove"));
  }

  static clearDesk() {
    const button = $("#clear-desk");
    if (button.dataset.sure) {
      delete button.dataset.sure;
      button.textContent = "Clear desk";
      App.desk.clear();
      return;
    }
    button.dataset.sure = "yes";
    button.textContent = "Clear all, including decisions?";
    setTimeout(() => { delete button.dataset.sure; button.textContent = "Clear desk"; }, 4000);
  }

  static save(name, type, body) {
    const url = URL.createObjectURL(new Blob([body], { type: `${type};charset=utf-8` }));
    const link = el("a", { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Node tests import this file without a page.
if (typeof document !== "undefined" && document.querySelector("#check-form")) App.start();
