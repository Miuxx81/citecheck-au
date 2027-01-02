// Runs one check from start to finish: read the citation, find the law on the Register,
// find the pinpoint in its text, compare the claim, and check the citation's form.
import { parseCitation, formatPin } from "./citation.js";
import { RegisterUnavailable, SITE, localDay } from "./frl.js";
import { wordsOf } from "./quote-guard.js";
import { locate, nameProvisions, units, wordFor } from "./statute.js";
import { VERDICTS, assess } from "./support.js";
import { austliiLink, checkForm } from "./aglc.js";

// What a verdict means here, when the general sentence covers more than one case.
const MEANING = {
  "title not found": "The Register has no law with this title.",
  "pinpoint not found": "The law is real. The provision you cite is not in it.",
  "quotation missing": "The provision is real, but it does not contain your quotation.",
  "figure missing": "The provision is real, but it does not say this.",
  "different topic": "The provision is real, but it is about something else.",
  "different force": null,
  "case law": "This page does not read cases, so it gives no verdict on this one.",
  "state or territory law": "This law is not on the Commonwealth's Register, so this page gives no verdict on it.",
  "source unavailable": "The Register did not answer, so this page gives no verdict.",
};

const niceDay = (day) => (day ? new Date(`${day}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "");

export class Checker {
  constructor({ register, now = () => new Date() }) {
    this.register = register;
    this.now = now;
    // Every text read on this visit, so the page can tell a real quotation from an invented one.
    this.read = [];
  }

  /**
   * Check a citation and, when given, the claim it is meant to support.
   *
   * :param input: {citation, claim, asAt}. asAt is a YYYY-MM-DD date, or empty for the latest.
   * :return: A promise of the report. It never throws for a source it cannot read: that is
   *   the verdict "unverifiable", with the reason.
   */
  async check(input) {
    const report = await this.run(input);
    this.read.push(...wordsOf(report));
    return report;
  }

  async run({ citation, claim = "", asAt = "" }) {
    const cite = parseCitation(citation);
    const report = {
      input: { citation: String(citation || "").trim(), claim: String(claim || "").trim(), asAt: asAt || "" },
      kind: cite.type, checkedAt: this.now().toISOString(), source: null, location: null, text: [], notices: [],
      verdict: null, form: null, elsewhere: [], links: [],
    };
    if (cite.type === "empty") return this.finish(report, cite, "unverifiable", "no citation", ["Enter a citation to check."]);
    if (cite.type === "unknown") {
      return this.finish(report, cite, "unverifiable", "not readable", ["This page could not read that as an Australian citation."], ["Type it like “Privacy Act 1988 (Cth) s 6(1)” or “Mabo v Queensland (No 2) (1992) 175 CLR 1”."]);
    }
    if (cite.type === "case") return this.checkCase(report, cite);
    if (asAt && !/^\d{4}-\d{2}-\d{2}$/.test(asAt)) return this.finish(report, cite, "unverifiable", "bad date", ["Give the date as year-month-day, such as 2024-06-30."]);
    if (cite.isBill) return this.finish(report, cite, "unverifiable", "Bill", ["This is a Bill. The Register holds made law, not Bills."], ["Check the Bill on the Parliament's website."]);
    if (cite.jurisdiction && cite.jurisdiction !== "Cth") {
      return this.finish(report, cite, "unverifiable", "state or territory law", [`This is ${cite.jurisdiction} law. The Federal Register of Legislation holds Commonwealth law only, so this page has not checked that it exists.`], ["Check it on that jurisdiction's own legislation website."]);
    }
    try {
      return await this.checkLegislation(report, cite);
    } catch (error) {
      if (!(error instanceof RegisterUnavailable)) throw error;
      report.text = [];
      return this.finish(report, cite, "unverifiable", "source unavailable", [error.message, "Nothing here says the citation is wrong."], ["Try again in a minute, or open the Register yourself."]);
    }
  }

  checkCase(report, cite) {
    const link = austliiLink(cite);
    report.source = { kind: "case", name: cite.name };
    report.links.push({ label: cite.form === "neutral" ? "Look for this case on AustLII" : "Look for this citation on AustLII's LawCite", url: link, note: "Built from the citation. This page has not opened it." });
    return this.finish(report, cite, "unverifiable", "case law", ["This is a case. This page checks how it is written, not whether it exists or what it decided."], ["Open the case and read the passage yourself."]);
  }

  async checkLegislation(report, cite) {
    if (cite.yearMissing) {
      const similar = await this.register.similar(cite.title);
      report.source = { kind: "legislation", status: "no_year", name: cite.title, similar };
      return this.finish(report, cite, "unverifiable", "no year", ["The citation has no year, so this page cannot tell which law it means.", ...(similar.length ? [`On the Register: ${similar.map((title) => title.name).join("; ")}.`] : [])], ["Add the year and check again."]);
    }
    const name = cite.constitution ? "Constitution" : `${cite.title} ${cite.year}`;
    const found = await this.register.findTitle(name, { constitution: cite.constitution });
    if (!found.title) {
      report.source = { kind: "legislation", status: "not_found", name, similar: found.similar };
      const reasons = [`The Federal Register of Legislation has no title called “${name}”.`];
      if (found.similar.length) reasons.push(`Titles with a similar name: ${found.similar.map((title) => title.name).join("; ")}.`);
      if (!cite.jurisdiction) reasons.push("The citation gives no jurisdiction. If it is a state or territory Act, it would not be on this Register.");
      return this.finish(report, cite, cite.jurisdiction ? "no_basis" : "unverifiable", "title not found", reasons, ["Check the title and year. Do not rely on this citation until you find the Act."]);
    }
    const { title, renamedFrom } = found;
    const version = await this.register.findVersion(title.id, report.input.asAt);
    report.source = {
      kind: "legislation", status: "found", id: title.id, name: title.name, collection: title.collection, inForce: title.isInForce,
      url: `${SITE}/${title.id}/latest/text`,
    };
    if (renamedFrom) report.notices.push({ kind: "renamed", text: `This law was called “${renamedFrom.name}”${renamedFrom.until ? ` until ${niceDay(renamedFrom.until)}` : " before"}. It is now “${title.name}”.` });
    if (!title.isInForce) report.notices.push({ kind: "not in force", text: `The Register lists this law as ${/repeal/i.test(title.status) ? "repealed" : "no longer in force"}.`, review: true });
    if (!version || !version.registerId) {
      return this.finish(report, cite, "unverifiable", "no text for that date", [report.input.asAt ? `The Register has no published text of this law for ${niceDay(report.input.asAt)}.` : "The Register has no published text of this law yet."], ["Try another date, or open the Register."]);
    }
    Object.assign(report.source, { registerId: version.registerId, compilation: version.compilation, start: version.start, end: version.end, name: report.input.asAt ? version.name : title.name });
    this.noteCurrency(report, version);
    const act = await this.register.readAct(title.id, version);
    if (!act || !act.provisions.length) {
      return this.finish(report, cite, "unverifiable", "text not readable", ["The law is on the Register, but this page could not split its text into sections."], ["Open the Register and read the provision there."]);
    }
    nameProvisions(act, title.name);
    if (act.listed && act.provisions.length < act.listed) {
      report.notices.push({ kind: "incomplete", text: `This page read ${act.provisions.length} of the ${act.listed} sections in the Act's own contents. A “not found” here may be this page's mistake.`, review: true });
    }
    if (cite.pinLeftover && !cite.pins.length) {
      return this.finish(report, cite, "unverifiable", "pinpoint not readable", [`The law exists, but this page could not read the pinpoint “${cite.pinLeftover}”.`], ["Write it like “s 6(1)(a)” or “sch 1 cl 6”."]);
    }
    if (!cite.pins.length) return this.noPinpoint(report, cite, act);
    return this.checkPins(report, cite, act);
  }

  /** The Register's newest text can trail behind amendments that have already started. */
  noteCurrency(report, version) {
    const today = localDay(this.now());
    if (report.input.asAt) {
      report.notices.push({ kind: "point in time", text: `This is the text in force on ${niceDay(report.input.asAt)}, not today's.` });
    } else if (version.end && version.end <= today) {
      report.notices.push({ kind: "out of date", text: `Amendments that started on ${niceDay(version.end)} are not in this text yet. It shows the law up to the day before.`, review: true });
    } else if (version.end) {
      report.notices.push({ kind: "change ahead", text: `This law changes on ${niceDay(version.end)}.` });
    }
    if (version.unincorporated) report.notices.push({ kind: "unincorporated", text: "The Register says this text does not include every amendment that has started.", review: true });
  }

  noPinpoint(report, cite, act) {
    report.location = { status: "whole", label: "Whole law, no pinpoint" };
    if (!report.input.claim) return this.finish(report, cite, null, "exists", ["The law exists on the Register. The citation has no pinpoint."]);
    const all = { status: "found", provisions: act.provisions, provision: act.provisions[0], lines: act.provisions.flatMap((p) => p.lines.map((line) => ({ ...line, section: p.number }))), wide: true, heading: "" };
    const result = assess(report.input.claim, all, act, units);
    // Without a pinpoint, the useful answer is where the words are.
    const best = result.elsewhere.length ? result.elsewhere : assess(report.input.claim, { status: "found", provisions: [], provision: { number: "", heading: "", lines: [] }, lines: [], heading: "" }, act, units).elsewhere;
    report.elsewhere = best;
    return this.finish(report, cite, best.length ? "inferred" : "no_basis", "no pinpoint", [best.length ? "The citation has no pinpoint. The closest provisions are listed below." : "The citation has no pinpoint, and no provision of this law comes close to the claim's words."], ["Add a pinpoint, then check again."]);
  }

  checkPins(report, cite, act) {
    const located = cite.pins.map((pin) => ({ pin, label: formatPin(pin) + (cite.definition ? ` (definition of ‘${cite.definition.term}’)` : ""), ...locate(act, pin, cite.definition) }));
    const missing = located.filter((item) => item.status !== "found");
    const hits = located.filter((item) => item.status === "found");
    report.location = { status: missing.length ? (hits.length ? "partly found" : missing[0].status) : "found", label: located.map((item) => item.label).join(", "), trail: (hits[0] || missing[0]).trail || [], heading: (hits[0] || missing[0]).heading || "" };
    const place = hits[0] || missing.find((item) => item.file);
    if (place?.file) report.location.officialUrl = place.file + (place.anchor ? `#${place.anchor}` : "");
    const gaps = missing.map((item) => this.explainMissing(item, report.input.asAt));
    if (!hits.length) {
      if (missing[0].status === "no_subprovision") report.text = show(missing[0].lines);
      report.elsewhere = report.input.claim ? assess(report.input.claim, { status: "found", provisions: [], provision: { number: "", heading: "", lines: [] }, lines: [], heading: "" }, act, units).elsewhere : [];
      return this.finish(report, cite, "no_basis", "pinpoint not found", gaps, [report.elsewhere.length ? "Check the suggested provision." : "Check the number against the Act's contents."]);
    }
    report.text = hits.flatMap((item) => (hits.length > 1 ? [{ kind: "heading", label: item.label, text: item.heading, path: [] }] : []).concat(show(item.lines)));
    if (!report.input.claim) {
      return this.finish(report, cite, gaps.length ? "no_basis" : null, gaps.length ? "pinpoint not found" : "exists", gaps.length ? gaps : ["The law and the pinpoint both exist. Add the claim to check what it supports."], gaps.length ? ["Check the missing pinpoint."] : []);
    }
    const joined = { status: "found", provision: hits[0].provision, provisions: hits.flatMap((item) => item.provisions), heading: hits.map((item) => item.heading).join(" "), wide: hits.some((item) => item.wide), lines: hits.flatMap((item) => item.lines.map((line) => (item.provisions.length === 1 ? { ...line, section: item.provision.number } : line))) };
    const result = assess(report.input.claim, joined, act, units);
    report.elsewhere = result.elsewhere;
    report.matched = result.matched;
    report.missing = result.missing;
    report.quotes = result.quotes;
    report.figures = result.figures;
    let verdict = result.verdict;
    const reasons = [...result.reasons];
    if (gaps.length) {
      verdict = "no_basis";
      reasons.unshift(...gaps);
    }
    return this.finish(report, cite, verdict, gaps.length ? "pinpoint not found" : result.basis, reasons, result.review);
  }

  explainMissing(item, asAt) {
    if (item.status === "no_definition") return `${formatPin(item.pin)} exists, but it does not define that term.`;
    if (item.status === "no_subprovision") {
      const subs = item.subsections?.length ? ` It has ${item.subsections.map((sub) => (/\./.test(sub) ? sub : `(${sub})`)).join(", ")}.` : " It has no numbered subsections.";
      return `${wordFor(item.provision)} ${item.provision.number} exists, but ${item.label} does not.${subs}`;
    }
    if (!item.hasSchedule) return `This law has no schedule ${item.pin.within?.sch || item.pin.number} with numbered provisions.`;
    let text = `This law has no ${item.label}.`;
    if (item.inSchedules?.length) text += ` Schedule ${item.inSchedules.join(" and ")} has a provision with that number.`;
    else if (item.nearby?.length) text += ` The nearest are ${item.nearby.slice(0, 8).join(", ")}.`;
    else if (item.last) text += ` Its sections run from ${item.first} to ${item.last}.`;
    if (!asAt) text += " If it was repealed, check it again with a date when it was in force.";
    return text;
  }

  finish(report, cite, code, basis, reasons, review = []) {
    const known = report.source?.status === "found" ? { name: cite.constitution ? null : report.source.name } : null;
    report.form = checkForm(cite, known);
    if (report.form.applies && report.notices.some((notice) => notice.kind === "renamed")) report.form = checkForm(cite, { name: `${cite.title} ${cite.year}` });
    const flags = report.notices.filter((notice) => notice.review).map((notice) => notice.text);
    report.verdict = code
      ? { ...VERDICTS[code], ...(MEANING[basis] ? { meaning: MEANING[basis] } : code === "no_basis" && report.text.length ? { meaning: "The provision is real, but its words do not say this." } : {}), basis, reasons, review: [...review, ...flags], needsReview: code !== "direct" || review.length > 0 || flags.length > 0 }
      : { code: "exists", label: "Citation exists", meaning: "The law and pinpoint are real. No claim was given, so support was not checked.", basis, reasons, review: flags, needsReview: flags.length > 0 };
    return report;
  }
}

const show = (lines) => lines.map(({ kind, label, text, path, opening, definition, section }) => ({ kind, label, text, path, ...(opening ? { opening } : {}), ...(definition ? { definition } : {}), ...(section ? { section } : {}) }));
