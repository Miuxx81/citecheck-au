// The page: the form, the findings and the record. App.desk is shared with the assistant's
// actions, so the page and the agents work on the same checks.
import { Checker } from "./checker.js";
import { parseCitation, splitCitations } from "./citation.js";
import { Desk, KEY } from "./desk.js";
import { readEpub } from "./epub.js";
import { Register } from "./frl.js";
import { parseAct } from "./statute.js";
import { VERDICTS, indexOf } from "./support.js";

const SAMPLES = [
  ["Wrong section", "Competition and Consumer Act 2010 (Cth) s 18", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive."],
  ["No such Act", "Privacy Protection Act 1997 (Cth) s 12", ""],
  ["Exact quote", "Constitution s 92", "Trade among the States “shall be absolutely free”."],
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
    App.desk.onChange = () => { App.showRecord(); if (!$("#result").contains(document.activeElement?.closest("form"))) App.show(App.shown); };
    $("#samples").append(...SAMPLES.map((sample) => {
      const ahead = () => App.readAhead(sample[1]);
      return button(sample[0], () => App.useSample(sample), { class: "plain", onpointerenter: ahead, onfocus: ahead });
    }));
    for (const type of ["pointerover", "focusin", "click"]) $("#result").addEventListener(type, light);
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
    App.fill({ claim, citation, asAt: "" });
    App.submit();
  }

  /** Put one check in the form, as it was asked. */
  static fill({ claim, citation, asAt }) {
    $('[name="mode"][value="one"]').checked = true;
    App.setMode();
    $("#claim").value = claim;
    $("#citation").value = citation;
    $("#as-at").value = asAt;
  }

  /** Open a check from the record, with the form showing what was asked. */
  static reopen(id) {
    App.fill(App.desk.find(id).report.input);
    App.show(id, true);
  }

  // Findings

  /** Show one finding, or several from a list of footnotes. */
  static show(ids, move = false) {
    const items = [ids].flat().map((id) => App.desk.find(id)).filter(Boolean);
    const box = $("#result");
    App.shown = items.map((item) => item.id);
    box.hidden = !items.length;
    $("#example").hidden = items.length > 0;
    $(".desk").classList.toggle("alone", items.length > 0);
    box.replaceChildren(...items.map(App.finding));
    if (!move || !items.length) return;
    App.go("check");
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
  }

  /** One result, set out like a page of a brief: proposition, footnote, exhibit, notes in the margin, signature. */
  static finding(item) {
    const { input, verdict, location: place, source, text, elsewhere, links, notices, omitted, marks, form, checkedAt } = item.report;
    const number = item.id.slice(1);
    const link = (url, label) => url && el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, label);
    // What differs goes in the margin. The line above it says what the finding means.
    const elsewhereTopic = verdict.basis === "different topic";
    const [first, ...others] = (verdict.code === "inferred" && input.claim) || elsewhereTopic ? [verdict.meaning, ...verdict.reasons] : verdict.reasons;
    const similar = others.flatMap((reason) => reason.match(/^Similar titles: (.*)\.$/)?.[1].split("; ") || []);
    // A provision on another topic shares only chance words, and leaves out everything.
    const shared = elsewhereTopic ? marks.filter((mark) => mark.kind === "none") : marks;
    const missed = elsewhereTopic ? [] : omitted;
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
    const cite = form.parts ? [el("i", {}, form.parts.italic), form.parts.roman] : input.citation;
    const fixes = form.issues.filter((issue) => issue.level === "fix");
    return el("article", { class: "finding sheet", "data-verdict": verdict.code, "aria-label": `${number}: ${verdict.label}` },
      el("header", { class: "line-up" }, el("span", { class: "number" }, `[${number}]`), scale(verdict.code), el("h2", { class: "stamp" }, verdict.label)),
      el("p", { class: "because" }, first),
      el("div", { class: "matter" },
        input.claim && el("p", { class: "law proposition" }, marked(input.claim, inClaim), el("sup", {}, number)),
        el("p", { class: "law footnote" }, input.claim && el("sup", {}, number), " ", cite, ".", " ", form.parts && button("Copy", App.copy(form.parts), { class: "plain" })),
        text.length > 0 && el("figure", {},
          el("figcaption", {}, el("span", { class: "exhibit" }, "Exhibit"), el("strong", {}, place.trail.at(-1)), el("span", { class: "hint" }, place.trail.slice(0, -1).join(" / "))),
          el("blockquote", { class: "law", tabindex: "0", "aria-label": "Text of the provision" }, text.slice(0, 60).map((line, index) => App.lawLine(line, inLaw(line, index))), text.length > 60 && el("p", { class: "hint" }, `First 60 of ${text.length} paragraphs.`))),
        elsewhere.map((found) => App.closer(found, item.report)),
        el("p", { class: "hint provenance" }, source?.registerId ? [`Federal Register of Legislation, ${source.registerId}, in force from ${niceDay(source.start)}. `] : source?.kind === "case" ? "Not opened. " : "Federal Register of Legislation. ", `Checked ${new Date(checkedAt).toLocaleString("en-AU", { dateStyle: "long", timeStyle: "short" })}. `,
          [link(place?.officialUrl, "Provision (official text)"), link(source?.url, "Act on the Register"), ...links.map((other) => link(other.url, other.label))].filter(Boolean).map((a) => [a, " "]))),
      el("aside", { "aria-label": "Notes" },
        others.filter((reason) => !/^Similar titles/.test(reason)).map((reason) => noteOf(reason)),
        similar.length > 0 && el("div", {}, "Similar titles:", similar.map((title) => el("p", { class: "law" }, el("i", {}, title)))),
        fixes.length > 0 && el("div", {}, `Entered as: ${input.citation}`, fixes.map((issue) => el("p", {}, issue.message, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`)))),
        form.issues.filter((issue) => issue.level !== "fix").map((issue) => noteOf(issue.message, el("span", { class: "hint" }, ` AGLC4 r ${issue.rule}`))),
        notices.map((notice) => noteOf(notice.text))),
      item.readings.length > 0 && el("div", { class: "readings" }, el("h3", {}, "Read by AI (advisory)"), item.readings.map((reading) => [
        el("p", {}, el("strong", {}, `${reading.reader}: ${VERDICTS[reading.verdict].label}`), reading.verdict !== verdict.code && " (differs from the finding)"),
        reading.quote && el("p", { class: "law" }, `“${reading.quote}”`), el("p", {}, reading.reason)])),
      el("div", { class: "sign" }, App.decision(item)));
  }

  static lawLine({ kind, label, text, path, opening }, ranges) {
    return el("p", { class: `line ${kind}${opening ? " opening" : ""}`, style: `--depth: ${Math.min(Math.max(path.length, kind === "text" ? 1 : 0), 4)}` }, label && el("span", { class: "label" }, label), el("span", {}, marked(text, ranges)));
  }

  static closer({ pin, heading, text, exact }, { input, form }) {
    const law = (form.corrected || "").replace(/\*/g, "").match(/^.*?\(Cth\)|^(?:Australian |Commonwealth )?Constitution/)?.[0];
    return el("figure", {}, el("figcaption", {}, el("span", { class: "exhibit" }, exact ? "Quotation found at" : "Closer provision"), el("strong", {}, `${pin} ${heading}`)), el("blockquote", { class: "law" }, text),
      law && button(`Check ${pin}`, () => { App.fill({ claim: input.claim, citation: `${law} ${pin}`, asAt: input.asAt }); App.submit(); }));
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
    return [el("h3", {}, "Unsigned"), el("p", {}, `${review ? `${review} ` : ""}The final decision is yours.`), form, ask];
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
    for (const item of App.desk.items) if (filter === "all" || Boolean(item.decision) === (filter === "decided")) days.set(niceDay(item.report.checkedAt), [...(days.get(niceDay(item.report.checkedAt)) || []), item]);
    $("#desk-list").replaceChildren(...[...days].map(([day, items]) => el("div", { class: "sheet" }, el("h2", {}, day), el("ol", {}, items.map(({ id, report: { verdict, input }, decision }) => el("li", { "data-verdict": verdict.code },
      el("button", { class: "open", type: "button", onclick: () => App.reopen(id) },
        el("span", { class: "number" }, `[${id.slice(1)}]`), el("span", { class: "law" }, input.citation), el("span", { class: "capsule" }, verdict.label), el("span", { class: "state" }, decision ? `${VERDICTS[decision.verdict].label}, ${decision.by}` : "Unsigned"), input.claim && el("span", { class: "hint" }, input.claim)),
      button("Remove", () => App.desk.remove(id), { class: "plain", "aria-label": `Remove ${input.citation}` })))))));
  }

  static clear({ target }) {
    const sure = target.textContent !== "Clear";
    target.textContent = sure ? "Clear" : "Clear all checks?";
    if (sure) { App.desk.remove(); App.register.tidy(true).catch(() => {}); } else setTimeout(() => { target.textContent = "Clear"; }, 4000);
  }

  static exportCsv() {
    const url = URL.createObjectURL(new Blob([App.desk.toCsv()], { type: "text/csv;charset=utf-8" }));
    el("a", { href: url, download: "citecheck-record.csv" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

// Node tests import this file without a page.
if (typeof document !== "undefined" && $("#check-form")) App.start();
