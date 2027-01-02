// The page: the form, the findings and the record. App.desk is shared with the assistant's
// actions, so the page and the agents work on the same checks.
import { Checker } from "./checker.js";
import { parseCitation, splitCitations } from "./citation.js";
import { Desk, KEY } from "./desk.js";
import { button, copies, el, ending, link, withItalics, written } from "./dom.js";
import { readEpub } from "./epub.js";
import { Register } from "./frl.js";
import { entry, formLabel, groupOf, groups, row, scopeNote, shows, summary } from "./list.js";
import { saveReport } from "./report.js";
import { SAMPLE_ESSAY } from "./sample.js";
import { parseAct } from "./statute.js";
import { suggestActs } from "./suggest.js";
import { VERDICTS, indexOf } from "./support.js";
import { checkAll, jobsOf } from "./triage.js";

const SAMPLES = [
  ["Wrong section", "Competition and Consumer Act 2010 (Cth) s 18", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive."],
  ["No such Act", "Privacy Protection Act 1997 (Cth) s 12", ""],
  ["Exact quote", "Constitution s 92", "Trade among the States “shall be absolutely free”."],
];
const VIEWS = ["check", "record", "assistant"];
const $ = (selector) => document.querySelector(selector);

const niceDay = (day) => new Date(day.length > 10 ? day : `${day}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });

const browserStore = (name) => { try { return window[name]; } catch { return null; } /* A private window can block it. */ };
/** The four findings, with the one given. */
const scale = (code) => el("ul", { class: "scale", "aria-label": "The four findings" }, Object.values(VERDICTS).map((one) => el("li", { "data-verdict": one.code, "aria-current": one.code === code && "true", title: one.meaning }, one.label)));
const noteOf = (...content) => el("p", {}, ...content);

/** Set marks in a text. ranges are {at: [from, to], kind, pair}. Marks of one pair light up together. */
function marked(text, ranges) {
  const out = [];
  let from = 0;
  for (const { at, kind, pair } of [...ranges].sort((a, b) => a.at[0] - b.at[0])) {
    if (at[0] < from) continue;
    out.push(text.slice(from, at[0]), el("mark", { class: kind, "data-pair": pair, tabindex: pair === undefined ? null : "0", title: { same: "In both texts", other: "Paraphrase", none: "Not in the provision", omitted: "Omitted from the proposition" }[kind] }, text.slice(...at)));
    [, from] = at;
  }
  return [...out, text.slice(from)];
}

/** Light a word and its counterpart in the other text. */
function light({ target }) {
  const mark = target.closest?.("mark[data-pair]");
  const sheet = target.closest?.(".finding");
  sheet?.querySelectorAll(".lit").forEach((node) => node.classList.remove("lit"));
  if (mark) sheet.querySelectorAll(`[data-pair="${mark.dataset.pair}"]`).forEach((node) => node.classList.add("lit"));
}

export class App {
  static start() {
    const kept = Boolean(browserStore("localStorage")?.getItem(KEY));
    App.register = new Register({ readEpub, parseAct, store: window.caches });
    App.desk = new Desk({ checker: new Checker({ register: App.register }), storage: browserStore(kept ? "localStorage" : "sessionStorage") });
    $("#keep").checked = kept;
    $("#keep").addEventListener("change", App.keep);
    App.shown = [];
    App.desk.onChange = () => { App.showRecord(); if (!App.busy && !$("#result").contains(document.activeElement?.closest("form"))) App.show(App.shown); };
    $("#samples").append(...SAMPLES.map((sample) => {
      const ahead = () => App.readAhead(sample[1]);
      return button(sample[0], () => App.useSample(sample), { class: "plain", onpointerenter: ahead, onfocus: ahead });
    }));
    const essay = () => ["Competition and Consumer Act 2010 (Cth)", "Privacy Act 1988 (Cth)", "Constitution s 92"].forEach((law) => App.readAhead(law));
    for (const node of document.querySelectorAll("[data-sample-essay]")) { node.addEventListener("click", () => { App.fill({ claim: "", citation: SAMPLE_ESSAY, asAt: "" }, "list"); App.submit(); }); node.addEventListener("pointerenter", essay); node.addEventListener("focus", essay); }
    for (const type of ["pointerover", "focusin", "click"]) $("#result").addEventListener(type, light);
    const form = $("#check-form");
    form.addEventListener("submit", (event) => { event.preventDefault(); App.submit(); });
    form.addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); App.submit(); } });
    form.addEventListener("change", App.setMode);
    form.addEventListener("input", () => {
      if (!App.isList()) { splitCitations($("#citation").value).forEach((citation) => App.readAhead(citation, $("#as-at").value)); return; }
      clearTimeout(App.pausing);
      App.pausing = setTimeout(App.readAheadAll, 250);
    });
    for (const box of [$("#list"), $("#citation")]) box.addEventListener("paste", App.paste);
    $("#word-file").addEventListener("change", App.openWord);
    suggestActs({ input: $("#citation"), list: $("#suggestions"), register: App.register, onPick: () => App.readAhead($("#citation").value, $("#as-at").value) });
    $("#desk-filter").addEventListener("change", App.showRecord);
    $("#export-csv").addEventListener("click", () => App.exportCsv());
    $("#export-report").addEventListener("click", () => saveReport(App.desk.items));
    $("#clear-desk").addEventListener("click", App.clear);
    window.addEventListener("hashchange", () => { App.showView(); window.scrollTo(0, 0); });
    window.addEventListener("popstate", App.showView);
    App.keep();
    App.showView();
  }

  /** Leave something on this computer only when asked. Otherwise the record lasts until the tab closes. */
  static keep() {
    const on = $("#keep").checked;
    App.register.keeping = on;
    App.register.tidy(!on).catch(() => {});
    App.desk.moveTo(browserStore(on ? "localStorage" : "sessionStorage"));
    $("#saved").textContent = on ? "Checks and their propositions are saved in this browser until you clear them." : "Checks are not saved. They are cleared when this tab closes.";
  }

  /** One view at a time, named in the address, so Back and links work. */
  static showView() {
    const view = VIEWS.find((name) => location.hash === `#${name}`) || "check";
    for (const name of VIEWS) $(`#${name}`).hidden = name !== view;
    $(view === "record" ? "#desk-summary" : ".desk").after($("#storage"));
    for (const link of document.querySelectorAll("nav [data-view]")) link.toggleAttribute("aria-current", link.dataset.view === view);
  }

  static go(view) {
    if (location.hash !== `#${view}`) history.pushState(null, "", `#${view}`);
    App.showView();
  }

  // Checking

  static isList() { return $('[name="mode"]:checked').value === "list"; }

  static setMode() {
    $("#one-fields").hidden = App.isList();
    $("#list-fields").hidden = $("#word").hidden = !App.isList();
    $("#one-samples").hidden = App.isList();
  }

  /** Keep the italics of pasted text, so that missing ones can be found. */
  static paste(event) {
    const text = withItalics(event.clipboardData?.getData("text/html") || "");
    if (!text) return;
    event.preventDefault();
    const box = event.target;
    box.setRangeText(box.id === "list" ? text : text.replace(/\s+/g, " "), box.selectionStart, box.selectionEnd, "end");
    box.dispatchEvent(new Event("input", { bubbles: true }));
  }

  static async openWord({ target }) {
    const [file] = target.files;
    target.value = "";
    if (!file) return;
    try {
      const { readWord } = await import("./docx.js");
      $("#list").value = await readWord(await file.arrayBuffer());
      $("#check-status").textContent = "";
    } catch (error) {
      $("#check-status").textContent = error.message;
      return;
    }
    App.submit();
  }

  /** What the form asks for. A paragraph or a footnote with several citations is several checks. */
  static async jobs() {
    const names = await App.register.names();
    const one = $("#citation").value.trim();
    const { jobs, remarks, text } = jobsOf(App.isList() ? $("#list").value : one ? [{ number: null, raw: one, claim: "", body: true }] : [], names);
    App.text = text || !App.isList();
    // One citation that cannot be read is still a check, with its own answer.
    if (!App.isList() && jobs.length < 2) return one ? [{ claim: $("#claim").value, citation: one }] : [];
    App.remarks = remarks;
    return App.isList() ? jobs : jobs.map((job) => ({ ...job, claim: job.claim || $("#claim").value }));
  }

  /** Fetch and index a law while the visitor is still typing or pointing at it. A failure shows when they check. */
  static async readAhead(citation, asAt = "") {
    const cite = parseCitation(citation);
    if (cite.type !== "legislation" || cite.isBill || (cite.jurisdiction && cite.jurisdiction !== "Cth") || !(cite.year || cite.constitution)) return;
    const act = await App.register.warm(cite.constitution ? "Constitution" : `${cite.title} ${cite.year}`, cite.constitution, asAt).catch(() => null);
    if (act) (window.requestIdleCallback || setTimeout)(() => indexOf(act));
  }

  /** The laws that a pasted text cites, fetched before the visitor presses Check. */
  static async readAheadAll() {
    const { jobs } = jobsOf($("#list").value, await App.register.names());
    const laws = new Set(jobs.map(({ source }) => (source.form?.core || "").replace(/\*/g, "")).filter((core) => /\(Cth\)|^(?:Australian )?Constitution/.test(core)).map((core) => core.replace(/(\(Cth\)).*$/, "$1")));
    [...laws].slice(0, 6).forEach((law) => App.readAhead(law, $("#as-at").value));
  }

  static async submit() {
    if (App.busy) return;
    const jobs = await App.jobs();
    const say = (text) => { $("#check-status").textContent = text; };
    if (!jobs.length) {
      say(App.isList() ? ($("#list").value.trim() ? "No citation was found in this text." : "Paste text or footnotes.") : "Enter a citation.");
      $(App.isList() ? "#list" : "#citation").focus();
      return;
    }
    await App.run(jobs, $("#as-at").value, say);
  }

  static async run(jobs, asAt, say = () => {}) {
    App.busy = true;
    $("#check-button").disabled = true;
    const waiting = setTimeout(() => say("Reading the Register…"), 150);
    try {
      App.list = App.isList() || jobs.length > 1;
      Object.assign(App, { jobs, asAt });
      App.filter = {};
      if (App.list) {
        // Each result is shown as soon as it is made, in its place.
        const ids = App.desk.reserve(jobs.length);
        App.show([]);
        App.total = jobs.length;
        App.begin();
        await checkAll(App.desk.checker, jobs, { asAt, onReport: (report, at, done) => {
          App.place(App.desk.put(ids[at], report));
          say(`${done} of ${jobs.length} checked`);
        } });
        App.openFirst();
        App.desk.settle();
      } else {
        const [report] = await checkAll(App.desk.checker, jobs, { asAt });
        App.shown = [];
        App.show(App.desk.add(report).map((item) => item.id), true);
      }
      say("");
    } catch (error) {
      console.error(error);
      say("The check failed. Reload and try again.");
    } finally {
      clearTimeout(waiting);
      App.busy = false;
      $("#check-button").disabled = false;
    }
  }

  static useSample([, citation, claim]) {
    App.fill({ claim: claim || "", citation, asAt: "" }, claim === undefined ? "list" : "one");
    App.submit();
  }

  /** Put one check in the form, as it was asked. */
  static fill({ claim, citation, asAt }, mode = "one") {
    $(`[name="mode"][value="${mode}"]`).checked = true;
    App.setMode();
    $("#claim").value = claim;
    $(mode === "list" ? "#list" : "#citation").value = citation;
    $("#as-at").value = asAt;
  }

  /** Open a check from the record, with the form showing what was asked. */
  static reopen(id) {
    App.fill(App.desk.find(id).report.input);
    App.list = false;
    App.show(id, true);
  }

  // Findings

  /** Show one finding in full, or the results of a whole text in their groups. */
  static show(ids, move = false) {
    const items = [ids].flat().map((id) => App.desk.find(id)).filter(Boolean);
    const box = $("#result");
    const opened = new Set([...box.querySelectorAll(".row > details[open]")].map((node) => node.parentElement.dataset.id));
    const closed = new Set([...box.querySelectorAll(".group:not([open])")].map((node) => node.dataset.group));
    App.shown = items.map((item) => item.id);
    box.hidden = !items.length;
    $("#example").hidden = items.length > 0;
    $(".desk").classList.toggle("alone", items.length > 0);
    if (!App.list) box.replaceChildren(...items.map((item) => App.finding(item)));
    else {
      App.total = items.length;
      box.replaceChildren(...groups());
      for (const group of box.querySelectorAll(".group")) if (closed.size) group.open = !closed.has(group.dataset.group);
      for (const item of items) App.place(item, opened.has(item.id), false);
      if (items.length) App.narrow();
    }
    if (!move || !items.length) return;
    App.reveal();
  }

  static reveal() {
    const box = $("#result");
    App.go("check");
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
  }

  /** Make room for results that are on their way. */
  static begin() {
    $("#result").hidden = false;
    // Room to bring the result to the top of the window before its rows are there.
    $("#result").style.minHeight = "100vh";
    $("#example").hidden = true;
    $(".desk").classList.add("alone");
    App.narrow();
    App.reveal();
  }

  /** Put one result in its group, in the order of the text. */
  static place(item, open = false, now = true) {
    const group = $(`#result .group[data-group="${groupOf(item.report)}"]`);
    const order = (id) => Number(id.slice(1));
    const node = row(item.report, { id: item.id, open, build: () => (App.toSign(item) ? App.finding(item) : entry(item.report, [App.choices(item.report), item.report.namesake && App.namesake(item.report.namesake, item.report), App.more(item, false)])) });
    const after = [...group.querySelectorAll(".row")].find((other) => order(other.dataset.id) > order(item.id));
    if (after) after.before(node); else group.querySelector(".rows-in").append(node);
    if (!App.shown.includes(item.id)) App.shown = [...App.shown, item.id].sort((a, b) => order(a) - order(b));
    if (!now) return;
    cancelAnimationFrame(App.drawing);
    App.drawing = requestAnimationFrame(() => App.narrow());
  }

  /** Show the evidence of the worst result without a click. */
  static openFirst() {
    cancelAnimationFrame(App.drawing);
    App.narrow();
    const first = $('#result .group[data-group="fix"] .row > details');
    if (first) first.open = true;
    $("#result").style.minHeight = "";
  }

  /** Draw the bar again and hide what the filter leaves out. The rows stay as they are. */
  static narrow(filter = App.filter) {
    const box = $("#result");
    const key = document.activeElement?.dataset.filter;
    const items = App.shown.map((id) => App.desk.find(id)).filter(Boolean);
    App.filter = filter;
    const visible = new Set(items.filter(({ report }) => shows(report, filter)).map((item) => item.id));
    for (const node of box.querySelectorAll(".row")) node.hidden = !visible.has(node.dataset.id);
    const narrowed = Boolean(filter.finding || filter.kind || filter.need);
    for (const group of box.querySelectorAll(".group")) {
      const count = group.querySelectorAll(".row:not([hidden])").length;
      group.hidden = !count;
      group.querySelector(".count").textContent = String(count);
      if (narrowed) group.open = true;
    }
    const wanted = () => items.filter((item) => visible.has(item.id));
    const bar = summary(items.map((item) => item.report), App.remarks || [], { filter, total: App.total, text: App.text, onFilter: App.narrow, onRetry: () => App.run(App.jobs, App.asAt), exportCsv: () => App.exportCsv(wanted()), exportReport: () => saveReport(wanted()) });
    if (box.firstElementChild?.matches(".summary")) box.firstElementChild.replaceWith(bar); else box.prepend(bar);
    if (key) $(`.chip[data-filter="${key}"]`)?.focus({ preventScroll: true });
    if (!box.querySelector(":scope > .scope-note")) box.append(scopeNote(App.text));
  }

  /** A source in a list is set out in full when there is a finding on its content. */
  static toSign({ report: { input, content, verdict } }) { return content.status === "checked" && (input.claim || verdict.code !== "exists"); }

  /** The provision of a source in a list, built when it is opened. */
  static more(item, open) {
    if (!item.report.text.length) return null;
    return el("details", { open, "data-id": item.id, ontoggle: ({ target }) => { if (target.open && target.children.length < 2) target.append(App.exhibit(item.report)); } }, el("summary", {}, "Text of the provision"));
  }

  /** Acts with a similar name. Choosing one checks that citation instead. */
  static choices({ suggestions = [], input }) {
    return suggestions.length > 0 && el("div", { class: "choices" }, "Did you mean:", suggestions.map((citation) => button(citation, () => App.swap(input, citation), { class: "plain law" })));
  }

  /** An Act with the same name and another year, with what the same check finds there. */
  static another({ citation, code, label, why }, { input }) {
    return el("figure", { class: "closer another", "data-verdict": code },
      el("figcaption", {}, el("span", { class: "exhibit" }, "If you meant"), el("strong", {}, citation)),
      el("p", {}, el("span", { class: "capsule" }, label), ` ${why}`), button("Check this one instead", () => App.swap(input, citation)));
  }

  /** "s 18" of an Act, when its schedule has an s 18 too. */
  static namesake({ pin, heading, schedule, here }, { input, form }) {
    const number = pin.split(" ").at(-1);
    const law = (form.core || "").replace(/\*/g, "").match(/^.*?\(Cth\)/)?.[0];
    return el("figure", { class: "closer namesake" },
      el("figcaption", {}, el("span", { class: "exhibit" }, "Same number in the schedule"), el("strong", {}, `${pin} ${heading}`)),
      el("p", {}, `Section ${number} of the Act is “${here}”. ${schedule} is in schedule ${pin.split(" ")[1]} and has its own s ${number}.`),
      law && button(`Check ${pin}`, () => App.swap(input, `${law} ${pin}`)));
  }

  /** Put another citation in the place of the one typed, and check again. */
  static swap(input, citation) {
    if (App.isList() && $("#list").value.includes(input.citation)) $("#list").value = $("#list").value.replace(input.citation, () => `${citation}${/[.]$/.test(input.citation) ? "." : ""}`);
    else App.fill({ ...input, citation });
    App.submit();
  }

  static exhibit({ location: place, text }, inLaw = () => []) {
    return el("figure", {},
      el("figcaption", {}, el("span", { class: "exhibit" }, "Exhibit"), el("strong", {}, place.trail.at(-1)), el("span", { class: "hint" }, place.trail.slice(0, -1).join(" / "))),
      el("blockquote", { class: "law", tabindex: "0", "aria-label": "Text of the provision" }, text.slice(0, 60).map((line, index) => App.lawLine(line, inLaw(line, index))), text.length > 60 && el("p", { class: "hint" }, `First 60 of ${text.length} paragraphs.`)));
  }

  /** One result, set out like a page of a brief: proposition, footnote, exhibit, notes in the margin, signature. */
  static finding(item) {
    const { input, verdict, location: place, source, text, elsewhere, links, notices, omitted, marks, form, checkedAt, category, content, repeats } = item.report;
    const number = (App.list && item.report.place) || item.id.slice(1);
    // What differs goes in the margin. The line above it says what the finding means.
    const elsewhereTopic = verdict.basis === "different topic";
    const [first, ...others] = (verdict.code === "inferred" && input.claim) || elsewhereTopic ? [verdict.meaning, ...verdict.reasons] : verdict.reasons;
    // A provision on another topic shares only chance words, and leaves out everything.
    const shared = elsewhereTopic ? marks.filter((mark) => mark.kind === "none") : marks;
    const missed = elsewhereTopic || verdict.basis === "few words in common" ? [] : omitted;
    const inClaim = shared.map(({ kind, claim }, pair) => ({ at: claim, kind, pair: kind === "none" ? undefined : pair }));
    const inLaw = (line, index) => {
      const pairs = shared.flatMap((mark, pair) => (mark.line === index ? [{ at: mark.law, kind: mark.kind, pair }] : [])).sort((a, b) => a.at[0] - b.at[0]);
      // What is left out is set around the words that do have a counterpart.
      const rest = missed.flatMap((phrase) => {
        let from = line.text.indexOf(phrase);
        const end = from + phrase.length;
        return from < 0 ? [] : [...pairs.filter(({ at }) => at[0] >= from && at[1] <= end), { at: [end, end] }].map(({ at }) => { const piece = { at: [from, at[0]], kind: "omitted" }; from = at[1]; return piece; });
      });
      return [...pairs, ...rest.filter(({ at }) => at[1] > at[0])];
    };
    const cite = () => (form.runs?.length ? [written(form.runs), ending(form.runs)] : [input.citation, "."]);
    const fixes = form.issues.filter((issue) => issue.level === "fix");
    // The closest is shown in full, and any other by its name.
    const closer = elsewhere.length > 0 && [App.closer(elsewhere[0], item.report), elsewhere.length > 1 && el("p", { class: "also" }, el("span", { class: "hint" }, "Similar words: "), elsewhere.slice(1).map((found) => [App.goTo(found, item.report, `${found.pin} ${found.heading}`, { class: "plain" }), " "]))];
    return el("article", { class: "finding sheet", "data-verdict": verdict.code, "aria-label": `${number}: ${verdict.label}` },
      el("header", { class: "line-up" }, el("span", { class: "number" }, `[${number}]`), VERDICTS[verdict.code] && scale(verdict.code), el("h2", { class: "stamp" }, verdict.label)),
      el("p", { class: "because" }, first),
      el("div", { class: "matter" },
        input.claim && el("p", { class: "law proposition" }, marked(input.claim, inClaim), el("sup", {}, number)),
        el("div", { class: "footnote" }, formLabel(item.report), el("p", { class: "law" }, input.claim && el("sup", {}, number), " ", cite(), " ", form.runs?.length > 0 && copies(() => [cite()]))),
        App.choices(item.report),
        (item.report.related || []).map((other) => App.another(other, item.report)),
        item.report.namesake && App.namesake(item.report.namesake, item.report),
        // When the citation is wrong, the provision that may be meant comes before the one cited.
        verdict.code === "no_basis" && closer,
        text.length > 0 && App.exhibit(item.report, inLaw),
        verdict.code !== "no_basis" && closer,
        el("p", { class: "hint provenance" }, source?.registerId ? [`Federal Register of Legislation, ${source.registerId}, in force from ${niceDay(source.start)}. `] : content?.status === "checked" ? "Federal Register of Legislation. " : "", `Checked ${new Date(checkedAt).toLocaleString("en-AU", { dateStyle: "long", timeStyle: "short" })}. `,
          [link(place?.officialUrl, "Provision (official text)"), link(source?.url, "Act on the Register"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " "]))),
      el("aside", { "aria-label": "Notes" },
        others.filter((reason) => !/^Similar titles/.test(reason) && !(elsewhereTopic && /^Not in the provision/.test(reason))).map((reason) => noteOf(reason)),
        // Records kept from before 2 January 2027 have no kind and no content status.
        category && el("div", {}, el("p", {}, `${category.label}.`, category.rule && el("span", { class: "hint" }, ` AGLC4 r ${category.rule}`)), el("p", {}, `${content.label}. `, content.status === "format" ? `Content not checked. ${content.why}` : content.status === "checked" && content.why), repeats?.label && el("p", {}, `Refers to ${repeats.label}.`)),
        fixes.length > 0 && el("div", {}, `Entered as: ${input.citation}`, fixes.map((issue) => el("p", {}, issue.message, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`)))),
        form.issues.filter((issue) => issue.level !== "fix").map((issue) => noteOf(issue.message, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`))),
        notices.map((notice) => noteOf(notice.text))),
      item.readings.length > 0 && el("div", { class: "readings" }, el("h3", {}, "Read by AI (advisory)"), item.readings.map((reading) => [
        el("p", {}, el("strong", {}, `${reading.reader}: ${VERDICTS[reading.verdict].label}`), reading.verdict !== verdict.code && " (differs from the finding)"),
        reading.quote && el("p", { class: "law" }, `“${reading.quote}”`), el("p", {}, reading.reason)])),
      // With no finding there is nothing to sign.
      (VERDICTS[verdict.code] || item.decision) && el("div", { class: "sign" }, App.decision(item)));
  }

  static lawLine({ kind, label, text, path, opening }, ranges) {
    return el("p", { class: `line ${kind}${opening ? " opening" : ""}`, style: `--depth: ${Math.min(Math.max(path.length, kind === "text" ? 1 : 0), 4)}` }, label && el("span", { class: "label" }, label), el("span", {}, marked(text, ranges)));
  }

  /** A button that checks the same proposition against another provision of the law cited. */
  static goTo({ pin }, { input, form, repeats }, label, style = {}) {
    const law = (repeats?.stands || form.core || "").replace(/\*/g, "").match(/^.*?\(Cth\)|^(?:Australian |Commonwealth )?Constitution/)?.[0];
    return law ? button(label, () => { App.fill({ claim: input.claim, citation: `${law} ${pin}`, asAt: input.asAt }); App.submit(); }, style) : label;
  }

  static closer(found, report) {
    const { pin, heading, text, exact } = found;
    return el("figure", { class: "closer" }, el("figcaption", {}, el("span", { class: "exhibit" }, exact ? "Quotation found at" : "Closer provision"), el("strong", {}, `${pin} ${heading}`)), el("blockquote", { class: "law" }, text),
      App.goTo(found, report, `Check ${pin}`));
  }

  // A person's decision

  static decision(item) {
    const { decision, id, report } = item;
    const ask = report.text.length > 0 && report.input.claim && el("p", { class: "line-up" }, button("Ask the AI readers", () => App.askReaders(id)), el("span", { class: "hint" }, "Optional. Needs your own AI key. Sends this check to that AI provider."));
    if (decision) {
      return [el("h3", {}, "Signed"), el("p", {}, el("strong", { class: "decided", "data-verdict": decision.verdict }, VERDICTS[decision.verdict].label), decision.note && ` ${decision.note}`), el("p", { class: "signature" }, decision.by, el("span", { class: "hint" }, niceDay(decision.at))),
        el("p", {}, button("Reopen", () => App.desk.decide(id, null))), ask];
    }
    const field = (name, label, control) => el("label", { class: name }, label, control);
    const status = el("p", { class: "warn", role: "status" });
    const form = el("form", {
      class: "decide", novalidate: true, onsubmit: (event) => {
        event.preventDefault();
        const values = Object.fromEntries(new FormData(form));
        App.initials = values.by;
        document.activeElement?.blur();
        const result = App.desk.decide(id, values);
        if (!result.ok) { status.textContent = result.reason; form.elements[result.field]?.focus(); }
      },
    },
    field("verdict", "Decision", el("select", { name: "verdict" }, el("option", { value: "" }, "Choose"), Object.values(VERDICTS).map(({ code, label }) => el("option", { value: code }, label)))),
    field("note", "Note", el("input", { type: "text", name: "note", maxlength: "1000", autocomplete: "off" })),
    field("by", "Initials", el("input", { type: "text", name: "by", maxlength: "60", autocomplete: "off", value: App.initials })),
    el("button", { type: "submit" }, "Sign"), status);
    const review = report.verdict.review.filter((text) => !report.notices.some((notice) => notice.text === text)).join(" ");
    return [el("h3", {}, "Your decision (optional)"), el("p", {}, `${review ? `${review} ` : ""}The check is complete. The final decision is yours: sign to put it on the record.`), form, ask];
  }

  static askReaders(id) {
    App.go("assistant");
    const box = $("#ns-input");
    if (!box) return;
    box.value = `Read check ${id} with both readers.`;
    box.dispatchEvent(new Event("input", { bubbles: true }));
    box.focus();
  }

  // The record

  static showRecord() {
    const { total, waiting, decided } = App.desk.counts();
    const filter = $("#desk-filter").value;
    $("#desk-summary").textContent = `${total ? `${total} checked, ${decided} signed, ${waiting} to review.` : "No checks yet."}${App.desk.storageFull ? " Browser storage is full. New checks will not be kept." : ""}`;
    $("#nav-count").textContent = total ? `(${total})` : "";
    $("#desk-tools").hidden = $("#clear-desk").hidden = !total;
    const days = new Map();
    for (const item of App.desk.items) if (filter === "all" || (filter === "decided" ? item.decision : !item.decision && VERDICTS[item.report.verdict.code])) days.set(niceDay(item.report.checkedAt), [...(days.get(niceDay(item.report.checkedAt)) || []), item]);
    $("#desk-list").replaceChildren(...[...days].map(([day, items]) => el("div", { class: "sheet" }, el("h2", {}, day), el("ol", {}, items.map(({ id, report: { verdict, input }, decision }) => el("li", { "data-verdict": verdict.code },
      el("button", { class: "open", type: "button", onclick: () => App.reopen(id) },
        el("span", { class: "number" }, `[${id.slice(1)}]`), el("span", { class: "law" }, input.citation), el("span", { class: "capsule" }, verdict.label), el("span", { class: "state" }, decision ? `${VERDICTS[decision.verdict].label}, ${decision.by}` : VERDICTS[verdict.code] ? "Unsigned" : ""), input.claim && el("span", { class: "hint" }, input.claim)),
      button("Remove", () => App.desk.remove(id), { class: "plain", "aria-label": `Remove ${input.citation}` })))))));
  }

  static clear({ target }) {
    const sure = target.textContent !== "Clear";
    target.textContent = sure ? "Clear" : "Clear all checks?";
    if (sure) { App.desk.remove(); App.register.tidy(true).catch(() => {}); } else setTimeout(() => { target.textContent = "Clear"; }, 4000);
  }

  static exportCsv(items) {
    const url = URL.createObjectURL(new Blob([App.desk.toCsv(items)], { type: "text/csv;charset=utf-8" }));
    el("a", { href: url, download: "citecheck-record.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Node tests import this file without a page.
if (typeof document !== "undefined" && $("#check-form")) App.start();
