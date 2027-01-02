// Runs one check: read the citation, find the law on the Register, find the pinpoint,
// compare the proposition, and check the citation's form.
import { austliiLink, checkForm } from "./aglc.js";
import { formatPin, parseCitation } from "./citation.js";
import { RegisterUnavailable, SITE, localDay } from "./frl.js";
import { wordsOf } from "./quote-guard.js";
import { locate, nameProvisions, wordFor } from "./statute.js";
import { VERDICTS, assess, closest } from "./support.js";

// What a verdict means here, when the general sentence covers more than one case.
const MEANING = {
  "title not found": "No law with this title.",
  "pinpoint not found": "The law exists. The pinpoint does not.",
  "quotation missing": "The provision exists. The quotation is not in it.",
  "different topic": "The provision exists. It concerns another matter.",
  "case law": "Cases are not checked.",
  "state or territory law": "State and territory legislation is not checked.",
  "source unavailable": "The Register did not answer.",
};
// Under "Inferred", say first what was found. Never say that the proposition is right: most wrong
// propositions in tests/evaluation come out as "Inferred" too.
const INFERRED = {
  "words added": "The citation exists. Your wording adds something the provision does not have: check that it is right.",
  "order differs": "The citation exists. Your wording puts the same words in a different order: check that the meaning is the same.",
  "words left out": "The citation exists. Your wording leaves something out: check whether it matters.",
  "different force": "The citation exists. Your wording may change the force of the provision.",
  "quotation only": "The quotation is exact. The words around it are your own: check that they mean the same as the provision.",
  "limited elsewhere": "The citation exists and your wording matches. Another subsection qualifies it.",
  "too broad": "The citation exists and your wording matches. Narrow the pinpoint.",
  "no pinpoint": "The Act exists. Add a pinpoint to the provision you rely on.",
};
const FORMAT = "Format: Privacy Act 1988 (Cth) s 6(1), or Mabo v Queensland (No 2) (1992) 175 CLR 1.";
const niceDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A reason to stop before the text is compared. */
class Stop {
  constructor(code, basis, reasons, review = []) { Object.assign(this, { code, basis, reasons, review }); }
}

export class Checker {
  constructor({ register, now = () => new Date() }) {
    Object.assign(this, { register, now });
    // Every text read on this visit, so the page can tell a real quotation from an invented one.
    this.read = [];
  }

  /**
   * :param input: {citation, claim, asAt}. asAt is a YYYY-MM-DD date, or empty for the latest.
   * :return: A promise of the report. A source it cannot read is "unverifiable", never an error.
   */
  async check({ citation, claim, asAt }) {
    const cite = parseCitation(citation);
    const report = {
      input: { citation: String(citation || "").trim(), claim: String(claim || "").trim(), asAt: asAt || "" },
      kind: cite.type, checkedAt: this.now().toISOString(), source: null, location: null, text: [], notices: [], elsewhere: [], links: [], omitted: [], marks: [],
    };
    const note = (text, review = false) => report.notices.push({ text, review });
    let result;
    try {
      result = await this.run(report, cite, note);
    } catch (error) {
      if (error instanceof RegisterUnavailable) { report.text = []; result = new Stop("unverifiable", "source unavailable", [error.message, "This is not a finding about the citation."], ["Try again in a minute."]); }
      else if (error instanceof Stop) result = error;
      else throw error;
    }
    const { code, basis, reasons, review } = result;
    report.form = checkForm(cite, report.source?.status === "found" ? { name: cite.constitution ? null : report.renamed ? `${cite.title} ${cite.year}` : report.source.name } : null);
    const flags = report.notices.filter((notice) => notice.review).map((notice) => notice.text);
    const meaning = (code === "inferred" && INFERRED[basis]) || MEANING[basis] || (code === "no_basis" && report.text.length ? "The provision exists. It does not say this." : VERDICTS[code]?.meaning);
    report.verdict = code
      ? { ...VERDICTS[code], meaning, basis, reasons, review: [...review, ...flags], needsReview: code !== "direct" || review.length + flags.length > 0 }
      : { code: "exists", label: "No finding: citation exists", meaning: "No proposition was given.", basis, reasons, review: flags, needsReview: flags.length > 0 };
    this.read.push(...wordsOf(report));
    return report;
  }

  async run(report, cite, note) {
    const { claim, asAt } = report.input;
    if (cite.type === "empty") throw new Stop("unverifiable", "no citation", ["Enter a citation."]);
    if (cite.type === "unknown") throw new Stop("unverifiable", "not readable", ["Not readable as an Australian citation.", FORMAT], ["Correct the citation and check again."]);
    if (cite.type === "case") {
      report.source = { kind: "case", name: cite.name };
      report.links.push({ label: cite.form === "neutral" ? "AustLII" : "LawCite (AustLII)", url: austliiLink(cite), note: "Link built from the citation. Not opened." });
      throw new Stop("unverifiable", "case law", ["Cases: citation form only. Existence and content are not checked."], ["Read the case."]);
    }
    if (asAt && !/^\d{4}-\d{2}-\d{2}$/.test(asAt)) throw new Stop("unverifiable", "bad date", ["Date format: 2024-06-30."]);
    if (cite.isBill) throw new Stop("unverifiable", "Bill", ["This is a Bill. The Register holds enacted law only."], ["See the Parliament of Australia website."]);
    if (cite.jurisdiction && cite.jurisdiction !== "Cth") throw new Stop("unverifiable", "state or territory law", [`${cite.jurisdiction} law. The Register holds Commonwealth law only. Existence not checked.`], ["See that jurisdiction's legislation website."]);
    const act = await this.findLaw(report, cite, note);
    if (cite.pinLeftover && !cite.pins.length) throw new Stop("unverifiable", "pinpoint not readable", [`The law exists. Pinpoint not readable: “${cite.pinLeftover}”.`, "Format: s 6(1)(a), or sch 1 cl 6."], ["Correct the pinpoint."]);
    if (cite.pins.length) return this.compare(report, cite, act);
    report.location = { status: "whole", label: "Whole law, no pinpoint" };
    if (!claim) return new Stop(null, "exists", ["The law exists. No pinpoint or proposition was given."]);
    report.elsewhere = closest(claim, act);
    const some = report.elsewhere.length > 0;
    return new Stop(some ? "inferred" : "no_basis", "no pinpoint", [some ? "No pinpoint given. Closest provisions are listed." : "No pinpoint given. No provision is close to the proposition."], ["Add a pinpoint."]);
  }

  async findLaw(report, cite, note) {
    const { asAt } = report.input;
    const alike = (similar) => (similar.length ? [`Similar titles: ${similar.join("; ")}.`] : []);
    if (cite.yearMissing) throw new Stop("unverifiable", "no year", ["No year given. The law cannot be identified.", ...alike(await this.register.similar(cite.title))], ["Add the year."]);
    const name = cite.constitution ? "Constitution" : `${cite.title} ${cite.year}`;
    this.register.warm(name, cite.constitution, asAt).catch(() => {});
    const { title, renamedFrom, similar } = await this.register.findTitle(name, cite.constitution);
    if (!title) {
      throw new Stop(cite.jurisdiction ? "no_basis" : "unverifiable", "title not found", [`No title “${name}” on the Federal Register of Legislation.`, ...(similar.length ? alike(similar) : ["No Act in force has a similar title."]),
        ...(cite.jurisdiction ? [] : ["No jurisdiction given. State and territory Acts are not on this Register."])], ["Check the title and year."]);
    }
    const version = await this.register.findVersion(title.id, asAt);
    report.source = { kind: "legislation", status: "found", id: title.id, name: asAt && version ? version.name : title.name, inForce: title.isInForce, url: `${SITE}/${title.id}/latest/text`, registerId: version?.registerId, compilation: version?.compilation, start: version?.start };
    report.renamed = Boolean(renamedFrom);
    if (renamedFrom) note(`Formerly “${renamedFrom.name}”${renamedFrom.until ? `, until ${niceDay(renamedFrom.until)}` : ""}. Now “${title.name}”.`);
    if (!title.isInForce) note(/repeal/i.test(title.status) ? "Repealed." : "No longer in force.", true);
    if (!version?.registerId) throw new Stop("unverifiable", "no text for that date", [asAt ? `No text published for ${niceDay(asAt)}.` : "No text published yet."], ["Try another date."]);
    // The Register's newest text can trail behind amendments that have already started.
    if (asAt) note(`Text in force on ${niceDay(asAt)}.`);
    else if (version.end && version.end <= localDay(this.now())) note(`Amendments in force from ${niceDay(version.end)} are not yet in this text.`, true);
    else if (version.end) note(`Next amended text: ${niceDay(version.end)}.`);
    if (version.unincorporated) note("The Register notes amendments in force that are not yet in this text.", true);
    const act = await this.register.readAct(title.id, version);
    if (!act?.provisions.length) throw new Stop("unverifiable", "text not readable", ["The law exists. Its text could not be divided into sections."], ["Read the provision on the Register."]);
    nameProvisions(act, title.name);
    if (act.provisions.length < act.listed) note(`${act.provisions.length} of ${act.listed} listed sections were read. A section not found here may still exist.`, true);
    return act;
  }

  compare(report, cite, act) {
    const { claim, asAt } = report.input;
    const located = cite.pins.map((pin) => ({ pin, label: formatPin(pin) + (cite.definition ? ` (definition of ‘${cite.definition.term}’)` : ""), ...locate(act, pin, cite.definition) }));
    const hits = located.filter((item) => item.status === "found");
    const missing = located.filter((item) => item.status !== "found");
    const { trail = [], heading = "", file, anchor } = hits[0] || missing.find((item) => item.file) || {};
    report.location = { status: missing.length ? (hits.length ? "partly found" : missing[0].status) : "found", label: located.map((item) => item.label).join(", "), trail, heading, officialUrl: file && file + (anchor ? `#${anchor}` : "") };
    const gaps = missing.map((item) => explainMissing(item, asAt));
    // The same line objects go to the page and to the comparison, so a mark can name its line.
    for (const item of hits) item.lines = item.lines.map((line) => ({ section: item.provision.number, ...line }));
    report.text = hits.length ? hits.flatMap((item) => (hits.length > 1 ? [{ kind: "heading", label: item.label, text: item.heading, path: [] }, ...item.lines] : item.lines)) : missing[0].lines;
    if (!hits.length) {
      report.elsewhere = claim ? closest(claim, act) : [];
      return new Stop("no_basis", "pinpoint not found", gaps, [report.elsewhere.length ? "Check the suggested provision." : "Check the section number."]);
    }
    if (!claim) return gaps.length ? new Stop("no_basis", "pinpoint not found", gaps, ["Check the missing pinpoint."]) : new Stop(null, "exists", ["The law and pinpoint exist. No proposition was given, so support is not assessed."]);
    const result = assess(claim, {
      provisions: hits.flatMap((item) => item.provisions), heading: hits.map((item) => item.heading).join(" "), wide: hits.some((item) => item.wide),
      lines: hits.flatMap((item) => item.lines),
    }, act);
    Object.assign(report, { elsewhere: result.elsewhere, omitted: result.omitted, marks: result.marks.map(({ word, ...mark }) => ({ ...mark, line: mark.line && report.text.indexOf(mark.line) })) });
    report.input.claim = claim.replace(/\s+/g, " ");
    return gaps.length ? new Stop("no_basis", "pinpoint not found", [...gaps, ...result.reasons], result.review) : new Stop(result.verdict, result.basis, result.reasons, result.review);
  }
}

function explainMissing({ status, pin, label, provision, subsections, hasSchedule, inSchedules, nearby, first, last }, asAt) {
  if (status === "no_definition") return `${formatPin(pin)} exists. It does not define that term.`;
  if (status === "no_subprovision") return `${wordFor(provision)} ${provision.number} exists. ${label} does not. ${subsections.length ? `It has ${subsections.map((sub) => (sub.includes(".") ? sub : `(${sub})`)).join(", ")}.` : "It has no numbered subsections."}`;
  if (!hasSchedule) return `No schedule ${pin.within.sch || pin.number} with numbered provisions in this law.`;
  const hint = inSchedules.length ? ` Schedule ${inSchedules.join(" and ")} has a provision with that number.` : nearby.length ? ` Nearest: ${nearby.slice(0, 8).join(", ")}.` : last ? ` Sections run from ${first} to ${last}.` : "";
  return `No ${label} in this law.${hint}${asAt ? "" : " If repealed, set “Law as at” to an earlier date."}`;
}
