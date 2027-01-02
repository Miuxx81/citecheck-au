// The record: every check made in this browser, what a model read, and what a person decided.
// The three are kept apart. Nothing here can overwrite a finding.
import { VERDICTS, quoteAppears } from "./support.js";

export const KEY = "citecheck-au.desk.v1";
const refuse = (reason, field) => ({ ok: false, reason, field });

export class Desk {
  constructor({ checker, storage = null, now = () => new Date() }) {
    Object.assign(this, { checker, storage, now, items: [], last: 0, onChange: () => {} });
    try {
      const saved = JSON.parse(storage?.getItem(KEY) || "null");
      if (Array.isArray(saved?.items)) this.items = saved.items.filter((item) => item?.id && item.report?.verdict);
    } catch { /* A damaged or blocked store starts an empty record. */ }
  }

  changed() {
    try {
      this.storage?.setItem(KEY, JSON.stringify({ items: this.items.slice(0, 200) }));
    } catch {
      this.storageFull = true;
    }
    this.onChange();
  }

  /** Move the record to another store and leave nothing in the old one. */
  moveTo(storage) {
    if (storage !== this.storage) this.storage?.removeItem(KEY);
    this.storage = storage;
    this.storageFull = false;
    if (this.items.length) this.changed();
    else { storage?.removeItem(KEY); this.onChange(); }
  }

  find(id) { return this.items.find((item) => item.id === id) || null; }

  async check(input) { return this.add(await this.checker.check(input))[0]; }

  /** Put reports on the record, newest first. */
  add(...reports) {
    this.last = Math.max(this.last, ...this.items.map((item) => Number(item.id.slice(1)) || 0));
    const added = reports.map((report) => ({ id: `C${this.last += 1}`, report, readings: [], decision: null }));
    this.items.unshift(...[...added].reverse());
    this.changed();
    return added;
  }

  /** Places for reports that are still to come, so that each keeps the order of its text. */
  reserve(count) {
    this.last = Math.max(this.last, ...this.items.map((item) => Number(item.id.slice(1)) || 0));
    return Array.from({ length: count }, () => `C${this.last += 1}`);
  }

  /** Put one report in its place. settle() saves them all. */
  put(id, report) {
    const item = { id, report, readings: [], decision: null };
    this.items.push(item);
    return item;
  }

  settle() {
    this.items.sort((a, b) => Number(b.id.slice(1)) - Number(a.id.slice(1)));
    this.changed();
  }

  /** Remove one check, or all of them. */
  remove(id) {
    this.items = id ? this.items.filter((item) => item.id !== id) : [];
    this.changed();
  }

  /** Record a person's decision, or null to reopen it. Only the page's own form calls this: no agent can. */
  decide(id, decision) {
    const item = this.find(id);
    if (!item) return refuse("This check is no longer on the record.");
    if (decision) {
      const by = String(decision.by || "").trim().slice(0, 60);
      if (!VERDICTS[decision.verdict]) return refuse("Choose a decision.", "verdict");
      if (!by) return refuse("Enter your initials.", "by");
      item.decision = { verdict: decision.verdict, by, note: String(decision.note || "").trim().slice(0, 1000), at: this.now().toISOString() };
    } else item.decision = null;
    this.changed();
    return { ok: true, item };
  }

  /**
   * Record what a model read. It stands beside the finding and never replaces it. "Directly
   * supported" needs the provision's own words, and this code looks for them.
   */
  addReading(id, { reader, verdict, quote, reason }) {
    const item = this.find(id);
    if (!item) return refuse(`There is no check ${id} on the desk. Call website_list_checks for the ids.`);
    const { text, input: { claim }, verdict: found } = item.report;
    if (!text.length || !claim) return refuse(`Check ${id} has no ${claim ? "provision text" : "claim"}, so there is nothing to compare.`);
    if (!["direct", "inferred", "no_basis"].includes(verdict)) return refuse("verdict must be direct, inferred or no_basis.");
    const words = String(quote || "").trim();
    const law = text.filter((line) => line.kind !== "heading").map((line) => line.text).join(" ");
    if (words && !quoteAppears(words, law)) return refuse("That quotation is not in the provision's text. Copy the words exactly, or give a different verdict.");
    if (verdict === "direct") {
      if (words.split(/\s+/).filter(Boolean).length < 4) return refuse("“Directly supported” needs a quotation of at least four words from the provision.");
      // A real quotation does not help when the claim's own figure, quotation or "must" is not there.
      if (found.code === "no_basis" && ["figure missing", "quotation missing", "different force"].includes(found.basis)) return refuse(`The provision cannot say this directly. ${found.reasons[0]} Read it again and give a different verdict.`);
    }
    item.readings = [...item.readings.filter((other) => other.reader !== reader), { reader, verdict, quote: words, reason: String(reason || "").trim().slice(0, 800), at: this.now().toISOString() }];
    this.changed();
    return { ok: true, id, recorded: verdict, checkFound: found.code, agrees: verdict === found.code, standing: "A person still decides." };
  }

  /** True while a check waits for a person. */
  needsReview({ decision, report: { verdict }, readings }) {
    return !decision && Boolean(VERDICTS[verdict.code]) && (verdict.needsReview || readings.some((reading) => reading.verdict !== verdict.code));
  }

  counts() {
    return { total: this.items.length, waiting: this.items.filter((item) => this.needsReview(item)).length, decided: this.items.filter((item) => item.decision).length };
  }

  rows(items = this.items) {
    return items.map((item) => {
      const { report: { input, form, verdict, location, source, links, notices, checkedAt, footnote, category, content, repeats }, readings, decision } = item;
      return {
        Check: item.id, Footnote: footnote || "", Proposition: input.claim, Citation: input.citation, Kind: category?.label || "", "AGLC4 form (italics between asterisks)": form.corrected || "",
        "Form changes": form.issues.filter((issue) => issue.level === "fix").map((issue) => `r ${issue.rule}: ${issue.message}`).join(" "),
        "Refers to": repeats ? repeats.label || repeats.broken : "", Content: content ? `${content.label}. ${content.why}` : "",
        Finding: verdict.label, Reasons: verdict.reasons.join(" "), Position: location?.label || "",
        Source: source?.registerId ? `${source.name}, compilation ${source.compilation}, in force from ${source.start} (${source.registerId}). Federal Register of Legislation, CC BY 4.0.` : source?.name || "",
        Link: location?.officialUrl || source?.url || links[0]?.url || "", Notices: notices.map((notice) => notice.text).join(" "),
        "AI readings": readings.map((reading) => `${reading.reader}: ${VERDICTS[reading.verdict].label}. ${reading.reason}`).join(" "),
        Decision: decision ? VERDICTS[decision.verdict].label : VERDICTS[verdict.code] ? "Unsigned" : "",
        "Decided by": decision ? `${decision.by}, ${decision.at.slice(0, 10)}` : "", Note: decision?.note || "", "Checked at": checkedAt,
      };
    });
  }

  toCsv(items) {
    const rows = this.rows(items);
    // A leading = + - @ would run as a formula in a spreadsheet.
    const line = (cells) => `${cells.map((value) => `"${String(value).replace(/^([=+\-@\t])/, "'$1").replace(/"/g, '""')}"`).join(",")}\r\n`;
    return `\ufeff${[Object.keys(rows[0] || {}), ...rows.map(Object.values)].map(line).join("")}`;
  }
}
