// The page: the form, the results and the record. App.desk is shared with the assistant's
// actions, so the page and the agents work on the same checks.
import { Checker } from "./checker.js";
import { parseCitation } from "./citation.js";
import { Desk, KEY } from "./desk.js";
import { el, withItalics } from "./dom.js";
import { readEpub } from "./epub.js";
import { Register } from "./frl.js";
import { saveReport } from "./report.js";
import { SAMPLE_ESSAY } from "./sample.js";
import { parseAct } from "./statute.js";
import { suggestActs } from "./suggest.js";
import { checkAll, jobsOf } from "./triage.js";
import { groups, niceDay, row, shows, summary } from "./view.js";

const VIEWS = ["check", "record", "assistant"];
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const store = (name) => { try { return window[name]; } catch { return null; } /* A private window can block it. */ };
const say = (text) => { $("#check-status").textContent = text; };
const order = (id) => Number(id.slice(1));

export const App = {};
// The results on the page: their ids, how many are coming, what narrows them, and how to check again.
let shown = [];
let total = 0;
let filter = "";
let again = () => {};
let remarks = [];
let running = false;
let text = false;
const items = () => shown.map((id) => App.desk.find(id)).filter(Boolean);
const wanted = () => items().filter((item) => shows(item.report, filter));

// The form

const isList = () => $("#mode-list").checked;
function setMode() {
  $("#one-fields").hidden = isList();
  $("#list-fields").hidden = $(".file").hidden = !isList();
}
function fill({ claim = "", citation, asAt = "" }, list = false) {
  $(list ? "#mode-list" : "#mode-one").checked = true;
  setMode();
  $("#claim").value = claim;
  $(list ? "#list" : "#citation").value = citation;
  $("#as-at").value = asAt;
}

/** What the form asks for. A paragraph or a footnote with several citations is several checks. */
async function read(typed = $("#list").value) {
  const names = await App.register.names();
  if (isList()) return jobsOf(typed, names);
  const citation = $("#citation").value.trim();
  const claim = $("#claim").value;
  if (!citation) return { jobs: [], remarks: [] };
  const many = jobsOf([{ number: null, raw: citation, claim: "", body: true }], names);
  // One citation that cannot be read is still a check, with its own answer.
  return many.jobs.length < 2 ? { jobs: [{ claim, citation }], remarks: [] } : { ...many, jobs: many.jobs.map((job) => ({ ...job, claim: job.claim || claim })) };
}

/** Keep the italics of pasted text, so that missing ones can be found. */
function paste(event) {
  const pasted = withItalics(event.clipboardData?.getData("text/html") || "");
  ahead.pasted = true;
  if (!pasted) return;
  event.preventDefault();
  const box = event.target;
  box.setRangeText(box.id === "list" ? pasted : pasted.replace(/\s+/g, " "), box.selectionStart, box.selectionEnd, "end");
  box.dispatchEvent(new Event("input", { bubbles: true }));
}

async function openWord({ target }) {
  const [file] = target.files;
  target.value = "";
  if (!file) return;
  try {
    const { readWord } = await import("./docx.js");
    $("#list").value = await readWord(await file.arrayBuffer());
    submit();
  } catch (error) { say(error.message); }
}

// Checks that start before Check is pressed: while the visitor types, or points at the page with
// the sample on it. Each is used once, if it is fresh.
const early = new Map();
// A source knows the footnote it is in, and that footnote its sources.
const keyOf = (job, asAt) => JSON.stringify([job, asAt], (name, value) => (name === "note" ? undefined : value));
const FRESH = 600000;
async function take(job, asAt) {
  const key = keyOf(job, asAt);
  const made = await early.get(key);
  early.delete(key);
  const good = made && made.verdict.basis !== "source unavailable" && Date.now() - Date.parse(made.checkedAt) < FRESH;
  return good ? made : App.desk.checker.check({ ...job, asAt });
}
async function ahead({ jobs }, asAt = "") {
  const mine = ahead.turn = (ahead.turn || 0) + 1;
  await checkAll({ check: (job) => {
    const key = keyOf(job, asAt);
    if (mine === ahead.turn && !early.has(key)) early.set(key, App.desk.checker.check({ ...job, asAt }).catch(() => null));
    return early.get(key);
  } }, jobs.slice(0, 80));
}
/** A name half typed is not sent to the Register. A pasted one is. */
async function typing() {
  const names = await App.register.names();
  const asked = await read();
  const known = ({ citation, source }) => { const { title, year, constitution } = source?.cite || parseCitation(citation); return constitution || names.exact(`${title} ${year}`); };
  if (!running) ahead({ jobs: ahead.pasted ? asked.jobs : asked.jobs.filter(known) }, $("#as-at").value);
}
const sampleAhead = async () => { if (!running && !sampleAhead.done) { sampleAhead.done = true; ahead(jobsOf(SAMPLE_ESSAY, await App.register.names())); } };

async function submit() {
  if (running) return;
  const asked = await read();
  if (asked.jobs.length) { await run(asked, $("#as-at").value); return; }
  say(isList() ? ($("#list").value.trim() ? "No citation was found in this text." : "Paste text or footnotes.") : "Enter a citation.");
  $(isList() ? "#list" : "#citation").focus();
}

async function run(asked, asAt, replace = false) {
  running = true;
  ahead.turn = (ahead.turn || 0) + 1;
  $("#check-button").disabled = true;
  const waiting = setTimeout(() => say("Reading the Register…"), 150);
  const box = $("#result");
  const { jobs } = asked;
  // The same text checked again takes the place of its last results, except any that were signed.
  if (replace) App.desk.items = App.desk.items.filter((item) => item.decision || !shown.includes(item.id));
  try {
    again = () => run(asked, asAt, true);
    [shown, total, filter, remarks, text] = [[], jobs.length, "", asked.remarks, Boolean(asked.text)];
    const ids = App.desk.reserve(total);
    box.replaceChildren(...groups());
    box.hidden = false;
    box.className = "busy";
    $("#example").hidden = true;
    narrow();
    go("check");
    box.focus({ preventScroll: true });
    box.scrollIntoView({ block: "start" });
    // Each result is shown as soon as it is made, in its place.
    await checkAll({ check: (job) => take(job, asAt) }, jobs, { onReport: (report, at, done) => {
      place(App.desk.put(ids[at], report));
      cancelAnimationFrame(run.drawing);
      run.drawing = requestAnimationFrame(() => narrow());
      if (total > 1) say(`${done} of ${total} checked`);
    } });
    cancelAnimationFrame(run.drawing);
    narrow();
    // The evidence of the worst result shows without a click.
    const first = box.querySelector(total > 1 ? '[data-group="no_basis"] .row' : ".row");
    if (first) { first.open = true; first.closest(".group").open = true; }
    App.desk.settle();
    clearTimeout(waiting);
    say("");
  } catch (error) {
    console.error(error);
    clearTimeout(waiting);
    say("The check failed. Reload and try again.");
  } finally {
    box.className = "";
    running = false;
    $("#check-button").disabled = false;
  }
}

/** Put another citation in the place of the one typed, and check again. */
function swap(input, citation) {
  const list = $("#list").value;
  const inList = isList() && list.includes(input.citation);
  if (inList) $("#list").value = list.replace(input.citation, () => `${citation}${/[.]$/.test(input.citation) ? "." : ""}`);
  else fill({ ...input, citation });
  read().then((asked) => run(asked, $("#as-at").value, inList));
}

// The results

const actions = { swap, ask: askReaders, decide: (id, made) => App.desk.decide(id, made) };

/** Put one result under its finding, in the order of the text. */
function place(item, open = false) {
  const rows = $(`#result [data-group="${item.report.verdict.code}"] .rows`);
  const node = row(item, actions, { open });
  const after = [...rows.children].find((other) => order(other.dataset.id) > order(item.id));
  if (after) after.before(node); else rows.append(node);
  if (!shown.includes(item.id)) shown = [...shown, item.id].sort((a, b) => order(a) - order(b));
}

/** Draw the counts again and hide what the filter leaves out. The rows stay as they are. */
function narrow(to = filter) {
  filter = to;
  const box = $("#result");
  const key = document.activeElement?.dataset.filter;
  const visible = new Set(wanted().map(({ id }) => id));
  for (const node of box.querySelectorAll(".row")) node.hidden = !visible.has(node.dataset.id);
  for (const group of box.querySelectorAll(".group")) {
    const count = group.querySelectorAll(".row:not([hidden])").length;
    group.hidden = !count;
    group.querySelector(".count").textContent = total > 1 ? String(count) : "";
    if (filter) group.open = true;
  }
  box.querySelector(".summary")?.remove();
  if (total > 1) box.prepend(summary(items().map(({ report }) => report), { filter, total, text, remarks, onFilter: narrow, onRetry: again, exportCsv: () => exportCsv(wanted()), exportReport: () => saveReport(wanted()) }));
  if (key) $(`[data-filter="${key}"]`)?.focus({ preventScroll: true });
}

/** Draw the results again after a signature or an AI reading, as open as they were. */
function redraw() {
  const open = new Set($$("#result .row[open]").map((node) => node.dataset.id));
  const closed = new Map($$("#result .group").map((node) => [node.dataset.group, node.open]));
  const all = items();
  [shown, total] = [[], all.length];
  $("#result").hidden = !total;
  $("#example").hidden = total > 0;
  $("#result").replaceChildren(...groups());
  for (const node of $$("#result .group")) node.open = closed.get(node.dataset.group) ?? node.open;
  for (const item of all) place(item, open.has(item.id));
  if (total) narrow();
}

function askReaders(id) {
  go("assistant");
  const box = $("#ns-input");
  if (!box) return;
  box.value = `Read check ${id} with both readers.`;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
}

// The record

function showRecord() {
  const { total: count, decided } = App.desk.counts();
  $("#nav-count").textContent = count ? `(${count})` : "";
  if ($("#record").hidden) return;
  $("#desk-summary").textContent = `${count ? `${count} checked, ${decided} signed.` : "No checks yet."}${App.desk.storageFull ? " Browser storage is full. New checks will not be kept." : ""}`;
  $("#desk-tools").hidden = !count;
  const on = { ...actions, swap: (...asked) => { fill({ citation: "" }); swap(...asked); }, again: (input) => { fill(input); submit(); }, remove: (id) => App.desk.remove(id) };
  const open = new Set($$("#desk-list .row[open]").map((node) => node.dataset.id));
  const days = new Map();
  for (const item of App.desk.items) days.set(niceDay(item.report.checkedAt), [...(days.get(niceDay(item.report.checkedAt)) || []), item]);
  $("#desk-list").replaceChildren(...[...days].map(([day, made]) => el("section", {}, el("h2", {}, day), made.map((item) => row(item, on, { open: open.has(item.id), number: item.id.slice(1) })))));
}

/** Leave something on this computer only when asked. Otherwise the record lasts until the tab closes. */
function keep() {
  const on = $("#keep").checked;
  App.register.keeping = on;
  App.register.tidy(!on).catch(() => {});
  App.desk.moveTo(store(on ? "localStorage" : "sessionStorage"));
}

function clear({ target }) {
  const sure = target.textContent !== "Clear";
  target.textContent = sure ? "Clear" : "Clear all checks?";
  if (sure) { App.desk.remove(); App.register.tidy(true).catch(() => {}); } else setTimeout(() => { target.textContent = "Clear"; }, 4000);
}

function exportCsv(some) {
  const url = URL.createObjectURL(new Blob([App.desk.toCsv(some)], { type: "text/csv;charset=utf-8" }));
  el("a", { href: url, download: "citecheck-record.csv" }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** One view at a time, named in the address, so Back and links work. */
function showView() {
  const view = VIEWS.find((name) => location.hash === `#${name}`) || "check";
  for (const name of VIEWS) $(`#${name}`).hidden = name !== view;
  for (const link of $$("nav [data-view]")) link.toggleAttribute("aria-current", link.dataset.view === view);
  showRecord();
}
function go(view) {
  if (location.hash !== `#${view}`) history.pushState(null, "", `#${view}`);
  showView();
}

function start() {
  const kept = Boolean(store("localStorage")?.getItem(KEY));
  App.register = new Register({ readEpub, parseAct, store: window.caches });
  App.desk = new Desk({ checker: new Checker({ register: App.register }), storage: store(kept ? "localStorage" : "sessionStorage") });
  $("#keep").checked = kept;
  keep();
  App.desk.onChange = () => { showRecord(); if (!running) redraw(); };
  $("#keep").addEventListener("change", keep);
  $("#clear-desk").addEventListener("click", clear);
  $("#export-csv").addEventListener("click", () => exportCsv());
  $("#export-report").addEventListener("click", () => saveReport(App.desk.items));
  const form = $("#check-form");
  form.addEventListener("submit", (event) => { event.preventDefault(); submit(); });
  form.addEventListener("keydown", (event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); submit(); } });
  form.addEventListener("change", setMode);
  form.addEventListener("input", () => { clearTimeout(typing.pause); typing.pause = setTimeout(typing, 250); });
  for (const box of [$("#list"), $("#citation")]) box.addEventListener("paste", paste);
  $("#word-file").addEventListener("change", openWord);
  suggestActs({ input: $("#citation"), list: $("#suggestions"), register: App.register, onPick: typing });
  for (const node of $$("[data-sample-essay]")) {
    node.addEventListener("click", () => { fill({ citation: SAMPLE_ESSAY }, true); submit(); });
    for (const near of ["pointerenter", "focus"]) node.addEventListener(near, sampleAhead);
  }
  // The first reading of a text takes ten times as long as the next, so do one before anybody waits for it.
  (window.requestIdleCallback || setTimeout)(async () => jobsOf(SAMPLE_ESSAY, await App.register.names()));
  // A mouse that moves is a visitor and not a crawler. A phone may be on paid data, so there it waits for the press.
  if (matchMedia("(hover: hover)").matches && !navigator.connection?.saveData) window.addEventListener("pointermove", sampleAhead, { once: true });
  window.addEventListener("hashchange", () => { showView(); window.scrollTo(0, 0); });
  window.addEventListener("popstate", showView);
  showView();
}

// Node tests import this file without a page.
if (typeof document !== "undefined" && $("#check-form")) start();
