// The page: the form, the findings and the record. App.desk is shared with the assistant's
// actions, so the page and the agents work on the same checks.
import { Checker } from "./checker.js";
import { parseCitation, splitCitations } from "./citation.js";
import { Desk, KEY } from "./desk.js";
import { readEpub } from "./epub.js";
import { Register } from "./frl.js";
import { parseAct } from "./statute.js";
import { VERDICTS, indexOf } from "./support.js";

const MISLEADING = "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.";
const SAMPLES = [
  ["Wrong figure", "Privacy Act 1988 (Cth) s 26WK(2)", "An entity must notify the Commissioner of an eligible data breach within 72 hours."],
  ["Wrong section", "Competition and Consumer Act 2010 (Cth) s 18", MISLEADING],
  ["“Must” for “may”", "Privacy Act 1988 (Cth) s 13G(1B)", "A court must have regard to the number of individuals affected by the interference with privacy."],
  ["No such Act", "Privacy Protection Act 1997 (Cth) s 12", ""],
  ["Exact quotation", "Constitution s 92", "Trade among the States “shall be absolutely free”."],
  ["Case (form only)", "Mabo v Queensland (No 2) [1992] HCA 23 at 45", ""],
  ["Three footnotes", `${MISLEADING} | Competition and Consumer Act 2010 (Cth) sch 2 s 18(1).\n${MISLEADING} | Competition and Consumer Act 2010 (Cth) s 18.\nPrivacy Protection Act 1997 (Cth) s 12.`],
];
const VIEWS = ["check", "record", "assistant"];
const $ = (selector) => document.querySelector(selector);

/** Make an element. Text is always set as text, so nothing from a source runs as code. */
function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat(3).filter((child) => child || child === 0));
  return node;
}
const button = (text, onclick, attributes = {}) => el("button", { type: "button", onclick, ...attributes }, text);
const niceDay = (day) => new Date(day.length > 10 ? day : `${day}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "Australia/Sydney" });

const browserStore = (name) => { try { return window[name]; } catch { return null; } /* A private window can block it. */ };
/** The four findings, with the one given. Given none, it is a key to them. */
const scale = (code) => el("ul", { class: "scale", "aria-label": "The four findings" }, Object.values(VERDICTS).map((one) => el("li", { "data-verdict": one.code, "aria-current": one.code === code && "true", title: one.meaning }, one.label)));

/** Mark phrases in a text: what the provision lacks, or what the proposition leaves out. */
function mark(text, phrases, kind) {
  const wanted = phrases.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return wanted.length ? text.split(new RegExp(`((?<!\\w)(?:${wanted.join("|")})(?!\\w))`, "i")).map((piece, i) => (i % 2 ? el("mark", { class: kind }, piece) : piece)) : text;
}

export class App {
  static start() {
    const kept = Boolean(browserStore("localStorage")?.getItem(KEY));
    App.register = new Register({ readEpub, parseAct, store: window.caches });
    App.desk = new Desk({ checker: new Checker({ register: App.register }), storage: browserStore(kept ? "localStorage" : "sessionStorage") });
    $("#keep").checked = kept;
    $("#keep").addEventListener("change", App.keep);
    $("#scale").append(scale());
    App.shown = [];
    App.desk.onChange = () => { App.showRecord(); if (!$("#result").contains(document.activeElement?.closest("form"))) App.show(App.shown); };
    $("#samples").append(...SAMPLES.map((sample) => {
      const ahead = () => splitCitations(sample[1].replace(/^.*\|/gm, "").replace(/\n/g, ";")).forEach((citation) => App.readAhead(citation));
      return el("li", {}, button(sample[0], () => App.useSample(sample), { class: "plain", onpointerenter: ahead, onfocus: ahead }));
    }));
    const form = $("#check-form");
    form.addEventListener("submit", (event) => { event.preventDefault(); App.submit(); });
    form.addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); App.submit(); } });
    form.addEventListener("change", App.setMode);
    form.addEventListener("input", () => App.jobs().slice(0, 6).forEach((job) => App.readAhead(job.citation, $("#as-at").value)));
    $("#desk-filter").addEventListener("change", App.showRecord);
    $("#export-csv").addEventListener("click", App.exportCsv);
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
    $("#saved").textContent = on ? "Kept on this computer, with the propositions and the provision text, until you clear them." : "Cleared when this tab closes. To keep them, tick “Keep checks on this computer”.";
  }

  /** One view at a time, named in the address, so Back and links work. */
  static showView() {
    const view = VIEWS.find((name) => location.hash === `#${name}`) || "check";
    for (const name of VIEWS) $(`#${name}`).hidden = name !== view;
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
    $("#list-fields").hidden = !App.isList();
  }

  /** What the form asks for. In a list, each line is "proposition | citation", and a footnote with several sources is several checks. */
  static jobs() {
    if (!App.isList()) return $("#citation").value.trim() ? [{ claim: $("#claim").value, citation: $("#citation").value }] : [];
    return $("#list").value.split("\n").flatMap((line) => {
      const bar = line.lastIndexOf("|");
      return splitCitations(line.slice(bar + 1)).map((citation) => ({ claim: line.slice(0, Math.max(bar, 0)).trim(), citation }));
    }).slice(0, 60);
  }

  /** Fetch and index a law while the visitor is still typing or pointing at it. A failure shows when they check. */
  static async readAhead(citation, asAt = "") {
    const cite = parseCitation(citation);
    if (cite.type !== "legislation" || cite.isBill || (cite.jurisdiction && cite.jurisdiction !== "Cth") || !(cite.year || cite.constitution)) return;
    const act = await App.register.warm(cite.constitution ? "Constitution" : `${cite.title} ${cite.year}`, cite.constitution, asAt).catch(() => null);
    if (act) (window.requestIdleCallback || setTimeout)(() => indexOf(act));
  }

  static async submit() {
    if (App.busy) return;
    const jobs = App.jobs();
    const say = (text) => { $("#check-status").textContent = text; };
    if (!jobs.length) {
      say(App.isList() ? "Enter a footnote." : "Enter a citation.");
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
      const reports = [];
      let next = 0;
      let done = 0;
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (next < jobs.length) {
          const at = next++;
          reports[at] = await App.desk.checker.check({ ...jobs[at], asAt });
          done += 1;
          if (jobs.length > 1) say(`${done} of ${jobs.length} checked`);
        }
      }));
      App.shown = [];
      App.show(reports.map((report) => App.desk.add(report).id), true);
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
    $(`[name="mode"][value="${claim === undefined ? "list" : "one"}"]`).checked = true;
    App.setMode();
    $(claim === undefined ? "#list" : "#citation").value = citation;
    $("#claim").value = claim || "";
    $("#as-at").value = "";
    App.submit();
  }

  // Findings

  /** Show one finding, or several from a list of footnotes. */
  static show(ids, move = false) {
    const items = [ids].flat().map((id) => App.desk.find(id)).filter(Boolean);
    const box = $("#result");
    App.shown = items.map((item) => item.id);
    box.hidden = !items.length;
    box.replaceChildren(...items.map(App.finding));
    if (!move || !items.length) return;
    App.go("check");
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
  }

  static finding(item) {
    const { input, verdict, location: place, source, text, elsewhere, links, notices, absent, omitted, form } = item.report;
    const row = (label, ...content) => (content.flat(3).some(Boolean) ? el("div", {}, el("dt", {}, label), el("dd", {}, ...content)) : null);
    const link = (url, label) => url && el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, label);
    const [first, ...others] = verdict.reasons;
    const similar = (reason) => reason.match(/^Similar titles: (.*)\.$/)?.[1].split("; ");
    // A provision on another topic differs in every word, so marking the words says nothing.
    const marks = verdict.basis === "different topic" ? [] : omitted;
    const issues = form.issues;
    const fixed = issues.some((issue) => issue.level === "fix");
    return el("article", { class: "finding", "data-verdict": verdict.code, "aria-label": `${item.id}: ${verdict.label}` },
      scale(verdict.code), el("h2", {}, verdict.label), el("p", { class: "because" }, first),
      el("dl", { class: "rows" },
        row("Proposition", input.claim && el("p", { class: "law" }, mark(input.claim, verdict.basis === "different topic" ? [] : absent, "absent"))),
        form.applies ? row("Citation (AGLC4)", fixed && el("p", { class: "hint" }, `Entered: ${input.citation}`),
          el("p", { class: "line-up" }, el("span", { class: "law" }, el("i", {}, form.parts.italic), form.parts.roman), button("Copy", App.copy(form.parts), { class: "plain" })),
          issues.map((issue) => el("p", {}, issue.message, el("span", { class: "hint" }, ` r ${issue.rule}`)))) : row("Citation", el("p", { class: "law" }, input.citation)),
        row("Provision", text.length > 0 && [
          el("p", { class: "hint" }, el("strong", {}, place.trail.at(-1)), place.trail.slice(0, -1).join(" / ")),
          el("div", { class: "law law-text", tabindex: "0", role: "group", "aria-label": "Text of the provision" }, text.slice(0, 60).map((line) => App.lawLine(line, marks)), text.length > 60 && el("p", { class: "hint" }, `First 60 of ${text.length} paragraphs.`)),
        ]),
        row("Differences", others.filter((reason) => !similar(reason)).map((reason) => el("p", {}, reason))),
        row("Similar titles", others.flatMap((reason) => similar(reason) || []).map((title) => el("p", { class: "law" }, title))),
        row(elsewhere[0]?.exact ? "Quotation found at" : "Closer provision", elsewhere.map((found) => App.closer(found, item.report))),
        row("Source", source?.registerId && el("p", {}, `${source.name}, ${source.registerId}, in force from ${niceDay(source.start)}`),
          [link(place?.officialUrl, "Provision (official text)"), link(source?.url, "Act on the Register"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " \u2003"]),
          notices.map((notice) => el("p", { class: notice.review ? "warn" : null }, notice.text))),
        row("AI readings", item.readings.map((reading) => [
          el("p", {}, el("strong", {}, `${reading.reader}: ${VERDICTS[reading.verdict].label}`), reading.verdict !== verdict.code && " (differs from the finding)"),
          reading.quote && el("p", { class: "law" }, `“${reading.quote}”`), el("p", {}, reading.reason)])),
        row("Decision", App.decision(item))));
  }

  static lawLine({ kind, label, text, path, opening }, omitted) {
    return el("p", { class: `line ${kind}${opening ? " opening" : ""}`, style: `--depth: ${Math.min(Math.max(path.length, kind === "text" ? 1 : 0), 4)}` }, label && el("span", { class: "label" }, label), el("span", {}, mark(text, omitted, "omitted")));
  }

  static closer({ pin, heading, text }, { input, form }) {
    const law = (form.corrected || "").replace(/\*/g, "").match(/^.*?\(Cth\)|^(?:Australian |Commonwealth )?Constitution/)?.[0];
    return el("div", { class: "found" }, el("p", {}, el("strong", {}, `${pin} `), heading), el("p", { class: "law" }, text),
      law && button(`Check ${pin}`, () => App.run([{ claim: input.claim, citation: `${law} ${pin}` }], input.asAt)));
  }

  static copy({ italic, roman }) {
    return async ({ target }) => {
      const html = el("p", {}, el("i", {}, italic), roman).innerHTML;
      try {
        await navigator.clipboard.write([new ClipboardItem(Object.fromEntries([["text/plain", italic + roman], ["text/html", html]].map(([type, body]) => [type, new Blob([body], { type })])))]);
        target.textContent = "Copied";
      } catch {
        target.textContent = "Blocked by the browser";
      }
      setTimeout(() => { target.textContent = "Copy"; }, 2500);
    };
  }

  // A person's decision

  static decision(item) {
    const { decision, id, report } = item;
    const ask = report.text.length > 0 && report.input.claim && button("Ask the AI readers", () => App.askReaders(id));
    if (decision) {
      return [el("p", {}, el("strong", { class: "decided", "data-verdict": decision.verdict }, VERDICTS[decision.verdict].label), ` – ${decision.by}, ${niceDay(decision.at)}`), el("p", {}, decision.note),
        el("p", { class: "line-up" }, button("Change decision", () => App.desk.decide(id, null)), ask)];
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
    field("by", "Initials", el("input", { type: "text", name: "by", maxlength: "60", autocomplete: "off", value: App.initials })),
    field("note", "Note", el("input", { type: "text", name: "note", maxlength: "1000", autocomplete: "off" })),
    el("button", { type: "submit" }, "Record"), status);
    return [report.verdict.review.filter((text) => !report.notices.some((notice) => notice.text === text)).map((text) => el("p", {}, text)), form, ask && el("p", {}, ask)];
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
    $("#desk-summary").textContent = `${total ? `${total} checked. ${waiting} to review. ${decided} decided.` : "No checks yet."}${App.desk.storageFull ? " Browser storage is full. New checks will not be kept." : ""}`;
    $("#nav-count").textContent = total ? `(${total})` : "";
    $("#desk-tools").hidden = !total;
    $("#desk-list").replaceChildren(...App.desk.items.filter((item) => filter === "all" || (filter === "waiting" ? App.desk.needsReview(item) : item.decision)).map((item) => {
      const { id, report: { verdict, input }, decision } = item;
      return el("li", { "data-verdict": verdict.code },
        el("button", { class: "open", type: "button", onclick: () => App.show(id, true) },
          el("strong", {}, verdict.label), el("span", { class: "law" }, input.citation), el("span", { class: "state" }, decision ? `${VERDICTS[decision.verdict].label} – ${decision.by}` : App.desk.needsReview(item) && "To review"), input.claim && el("span", { class: "hint" }, input.claim)),
        button("Remove", () => App.desk.remove(id), { class: "plain", "aria-label": `Remove ${input.citation}` }));
    }));
  }

  static clear({ target }) {
    const sure = target.textContent !== "Clear";
    target.textContent = sure ? "Clear" : "Clear all checks?";
    if (sure) { App.desk.remove(); App.register.tidy(true).catch(() => {}); }
    else setTimeout(() => { target.textContent = "Clear"; }, 4000);
  }

  static exportCsv() {
    const url = URL.createObjectURL(new Blob([App.desk.toCsv()], { type: "text/csv;charset=utf-8" }));
    el("a", { href: url, download: "citecheck-record.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Node tests import this file without a page.
if (typeof document !== "undefined" && $("#check-form")) App.start();
