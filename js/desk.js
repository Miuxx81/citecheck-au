// The review desk: every check made in this browser, what a model read, and what a person
// decided. The three are kept apart. Nothing here can overwrite what the check found.
import { VERDICTS, quoteAppears } from "./support.js";

const KEY = "citecheck-au.desk.v1";
const CODES = Object.keys(VERDICTS);

export class Desk {
  /**
   * :param options: checker, storage (or null), and now().
   */
  constructor({ checker, storage = null, now = () => new Date() }) {
    this.checker = checker;
    this.storage = storage;
    this.now = now;
    this.items = [];
    this.version = 0;
    this.listeners = [];
    this.load();
  }

  onChange(listener) { this.listeners.push(listener); }

  changed() {
    this.version += 1;
    this.save();
    for (const listener of this.listeners) listener(this);
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem(KEY) || "null");
      if (Array.isArray(saved?.items)) this.items = saved.items.filter((item) => item?.id && item?.report?.verdict);
    } catch {
      // A damaged or blocked store starts an empty desk.
      this.items = [];
    }
  }

  save() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ items: this.items.slice(0, 200) }));
    } catch {
      this.storageFull = true;
    }
  }

  find(id) { return this.items.find((item) => item.id === id) || null; }

  /** Run a check and put its result on the desk, newest first. */
  async check(input, from = "visitor") {
    const report = await this.checker.check(input);
    const item = { id: this.nextId(), from, report, readings: [], decision: null };
    this.items.unshift(item);
    this.changed();
    return item;
  }

  nextId() {
    const highest = this.items.reduce((most, item) => Math.max(most, Number(item.id.slice(1)) || 0), this.last || 0);
    this.last = highest + 1;
    return `C${this.last}`;
  }

  remove(id) {
    const before = this.items.length;
    this.items = this.items.filter((item) => item.id !== id);
    if (this.items.length !== before) this.changed();
    return this.items.length !== before;
  }

  clear() {
    this.items = [];
    this.changed();
  }

  /**
   * Record a person's decision. Only the page's own form calls this: no agent can.
   */
  decide(id, { verdict, by, note = "" }) {
    const item = this.find(id);
    if (!item) return { ok: false, reason: "That check is no longer on the desk." };
    if (!CODES.includes(verdict)) return { ok: false, field: "verdict", reason: "Choose a verdict." };
    const name = String(by || "").trim();
    if (!name) return { ok: false, field: "by", reason: "Enter your name or initials, so readers know who decided." };
    item.decision = { verdict, by: name.slice(0, 60), note: String(note).trim().slice(0, 1000), at: this.now().toISOString() };
    this.changed();
    return { ok: true, item };
  }

  undecide(id) {
    const item = this.find(id);
    if (!item?.decision) return false;
    item.decision = null;
    this.changed();
    return true;
  }

  /**
   * Record what a model read. It is an opinion beside the check, never a replacement.
   * "Directly supported" needs the provision's own words, and this code looks for them.
   */
  addReading(id, { reader, verdict, quote = "", reason }) {
    const item = this.find(id);
    if (!item) return { ok: false, reason: `There is no check ${id} on the desk. Call website_list_checks for the ids.` };
    if (!item.report.text.length) return { ok: false, reason: `Check ${id} has no provision text to read, so there is nothing to give an opinion on.` };
    if (!item.report.input.claim) return { ok: false, reason: `Check ${id} has no claim, so there is nothing to compare.` };
    if (!["direct", "inferred", "no_basis"].includes(verdict)) return { ok: false, reason: "verdict must be direct, inferred or no_basis." };
    const words = String(quote).trim();
    const law = item.report.text.filter((line) => line.kind !== "heading").map((line) => line.text).join(" ");
    if (verdict === "direct" && words.split(/\s+/).filter(Boolean).length < 4) return { ok: false, reason: "“Directly supported” needs a quotation of at least four words from the provision." };
    if (words && !quoteAppears(words, law)) return { ok: false, reason: "That quotation is not in the provision's text. Copy the words exactly, or give a different verdict." };
    // A real quotation does not help when the claim's own figure, quotation or "must" is not there.
    const missing = ["figure missing", "quotation missing", "different force"].includes(item.report.verdict.basis) && item.report.verdict.code === "no_basis";
    if (verdict === "direct" && missing) return { ok: false, reason: `The provision cannot say this directly. ${item.report.verdict.reasons[0]} Read it again and give a different verdict.` };
    const reading = { reader: String(reader).slice(0, 40), verdict, quote: words, reason: String(reason || "").trim().slice(0, 800), at: this.now().toISOString() };
    item.readings = [...item.readings.filter((other) => other.reader !== reading.reader), reading];
    this.changed();
    return { ok: true, id, recorded: reading.verdict, checkFound: item.report.verdict.code, agrees: reading.verdict === item.report.verdict.code, standing: "A person still decides." };
  }

  /** True while an item waits for a person. */
  needsReview(item) {
    return !item.decision && (item.report.verdict.needsReview || item.readings.some((reading) => reading.verdict !== item.report.verdict.code));
  }

  counts() {
    const waiting = this.items.filter((item) => this.needsReview(item)).length;
    return { total: this.items.length, waiting, decided: this.items.filter((item) => item.decision).length };
  }

  rows() {
    return this.items.map((item) => {
      const { report } = item;
      return {
        id: item.id,
        claim: report.input.claim,
        citation: report.input.citation,
        aglc: report.form.corrected ? report.form.corrected.replace(/\*/g, "") : "",
        found: report.verdict.label,
        why: report.verdict.reasons.join(" "),
        position: report.location?.label || "",
        source: report.source?.registerId ? `${report.source.name}, compilation ${report.source.compilation}, in force from ${report.source.start} (${report.source.registerId})` : report.source?.name || "",
        link: report.location?.officialUrl || report.source?.url || report.links[0]?.url || "",
        notices: report.notices.map((notice) => notice.text).join(" "),
        model: item.readings.map((reading) => `${reading.reader}: ${VERDICTS[reading.verdict].label}. ${reading.reason}`).join(" "),
        decision: item.decision ? VERDICTS[item.decision.verdict].label : this.needsReview(item) ? "Waiting for a person" : "",
        by: item.decision ? `${item.decision.by}, ${item.decision.at.slice(0, 10)}` : "",
        note: item.decision?.note || "",
        checked: report.checkedAt,
      };
    });
  }

  toCsv() {
    const heads = { id: "Check", claim: "Claim", citation: "Citation as typed", aglc: "AGLC4 form (add italics)", found: "What the check found", why: "Why", position: "Position", source: "Source text", link: "Link", notices: "Notices", model: "Model readings", decision: "Person's decision", by: "Decided by", note: "Note", checked: "Checked at" };
    // A leading = + - @ would run as a formula in a spreadsheet.
    const cell = (value) => `"${String(value).replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`;
    const keys = Object.keys(heads);
    return `\ufeff${[keys.map((key) => cell(heads[key])), ...this.rows().map((row) => keys.map((key) => cell(row[key])))].map((row) => row.join(",")).join("\r\n")}\r\n`;
  }

  toMarkdown() {
    const { total, waiting, decided } = this.counts();
    const out = ["# CiteCheck AU record", "", `Exported ${this.now().toISOString().slice(0, 10)}. ${total} checked, ${decided} decided by a person, ${waiting} waiting.`, "", "Commonwealth legislation text: Federal Register of Legislation, CC BY 4.0. “What the check found” compares wording. It is not legal advice.", ""];
    for (const row of this.rows()) {
      out.push(`## ${row.id}: ${row.found}`, "");
      const add = (label, value) => { if (value) out.push(`- **${label}:** ${value}`); };
      add("Claim", row.claim); add("Citation", row.citation); add("AGLC4 form", this.find(row.id).report.form.corrected); add("Why", row.why);
      add("Position", row.position); add("Source", row.source); add("Link", row.link); add("Notices", row.notices); add("Model readings", row.model);
      add("Person's decision", row.decision); add("Decided by", row.by); add("Note", row.note);
      out.push("");
    }
    return out.join("\n");
  }
}
