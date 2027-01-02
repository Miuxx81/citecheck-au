// Runs one check: read the citation, find the law on the Register, find the pinpoint,
// compare the proposition, and check the citation's form.
import { austliiLink, checkForm } from "./aglc.js";
import { formatPin, nameTyped, parseCitation, suggested } from "./citation.js";
import { CATEGORIES, nearest } from "./classify.js";
import { resolve } from "./footnotes.js";
import { RegisterUnavailable, SITE, localDay } from "./frl.js";
import { wordsOf } from "./quote-guard.js";
import { locate, nameProvisions, namesake, wordFor } from "./statute.js";
import { VERDICTS, assess, closest } from "./support.js";

// What a verdict means here, when the general sentence covers more than one case.
const MEANING = {
  "title not found": "No law with this title.",
  "pinpoint not found": "The law exists. The pinpoint does not.",
  "quotation missing": "The provision exists. The quotation is not in it.",
  "different topic": "The provision exists. It concerns another matter.",
  "another language": "The provision exists. The proposition is not in English, so the two were not compared.",
  "nothing to compare": "The provision exists. The proposition has no words to compare with it.",
  "case law": "This site does not open cases.",
  "state or territory law": "This site does not open State or Territory legislation.",
  "foreign law": "This site does not open foreign legislation.",
  "Bill": "This site does not open Bills.",
  "other source": "This site does not open this kind of source.",
  "repeat reference": "This site does not open the source it refers to.",
  "own text": "It points to the writer’s own text.",
  "not classified": "Kind of source not recognised.",
  "broken reference": "This reference does not lead to a source.",
  "source unavailable": "The Register did not answer.",
};
// Under "Inferred", say first what was found. Never say that the proposition is right: most wrong
// propositions in tests/evaluation come out as "Inferred" too.
const INFERRED = {
  "few words in common": "The citation exists. Your wording is general, or uses other words than the provision: read it and confirm.",
  "words added": "The citation exists. Your wording adds something the provision does not have: check that it is right.",
  "order differs": "The citation exists. Your wording puts the same words in a different order: check that the meaning is the same.",
  "words left out": "The citation exists. Your wording leaves something out: check whether it matters.",
  "different force": "The citation exists. Your wording may change the force of the provision.",
  "quotation only": "The quotation is exact. The words around it are your own: check that they mean the same as the provision.",
  "limited elsewhere": "The citation exists and your wording matches. Another subsection qualifies it.",
  "too broad": "The citation exists and your wording matches. Narrow the pinpoint.",
  "pinpoint too narrow": "The section exists. Your wording comes from a wider part of it than the pinpoint.",
  "says what is absent": "The citation exists. Your wording says what is not in it: read the whole provision.",
  "no pinpoint": "The Act exists. Add a pinpoint to the provision you rely on.",
};
// Where the form is checked and the content is not.
const FORM_ONLY = new Set(["case law", "state or territory law", "foreign law", "Bill", "other source", "repeat reference", "own text"]);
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
   * :param input: {citation, claim, asAt, source}. asAt is a YYYY-MM-DD date, or empty for the
   *   latest. source comes from footnotes.js, when the citation is one of a list: its form, and
   *   for "ibid" or "(n 5)" the citation it stands for.
   * :return: A promise of the report. A source it cannot read is "unverifiable", never an error.
   */
  async check({ citation, claim, asAt, source, alone = false }) {
    let others = 0;
    if (!source && !/^(?:ibid|again)$/.test(parseCitation(citation).category)) {
      // The words around a citation are not part of it.
      const { sources } = resolve([{ number: null, raw: String(citation || ""), claim: "", body: true }], await this.register.names());
      others = sources.length - 1;
      if (sources.length) { [source] = sources; citation = source.raw; claim = claim || source.claim; source.number = null; }
    }
    const typed = source?.cite || parseCitation(citation);
    // On its own, "ibid" has nothing to refer to.
    if (!source && /^(?:ibid|again)$/.test(typed.category)) source = { cite: typed, form: { applies: false, issues: [] }, link: { broken: "This refers to another footnote. Check the footnotes together, under “Essay or footnotes”." } };
    const cite = source?.link?.expanded ? parseCitation(source.link.expanded) : typed;
    const [label, rule, pattern] = CATEGORIES[typed.category];
    const report = {
      input: { citation: String(citation || "").trim(), claim: String(claim || "").trim(), asAt: asAt || "" },
      kind: cite.type, checkedAt: this.now().toISOString(), source: null, location: null, text: [], notices: [], elsewhere: [], namesake: null, suggestions: [], related: [], links: [], omitted: [], marks: [],
      footnote: source?.number ?? null, place: source?.place || null, readAs: source?.match ? source.name : null, category: { id: typed.category, label, rule, pattern },
      repeats: source?.link ? { to: source.link.to ?? null, label: source.link.label || null, broken: source.link.broken || null, stands: source.link.expanded || null } : null,
    };
    const note = (text, review = false) => report.notices.push({ text, review });
    if (others > 0) note(`Only the first of ${others + 1} citations was checked. Check them together under “Essay or footnotes”.`, true);
    let result;
    try {
      result = await this.run(report, cite, note, alone);
    } catch (error) {
      if (error instanceof RegisterUnavailable) { report.text = []; result = new Stop("unverifiable", "source unavailable", [error.message, "This is not a finding about the citation."], ["Try again in a minute."]); }
      else if (error instanceof Stop) result = error;
      else throw error;
    }
    const { code, basis, reasons, review } = result;
    const known = report.source?.status === "found" ? { name: cite.constitution ? null : report.renamed ? `${cite.title} ${cite.year}` : report.source.name } : null;
    report.form = source?.link || (source && !known) ? { ...source.form } : checkForm(typed, known);
    if (source && !source.link && known) report.form.issues.push(...source.form.issues.filter((issue) => (issue.read || issue.rule.startsWith("1.")) && !report.form.issues.some((one) => one.message === issue.message)));
    const flags = report.notices.filter((notice) => notice.review).map((notice) => notice.text);
    // Name what the cited provision is about, and where the words may really be.
    const near = report.elsewhere[0];
    const other = basis === "different topic" && report.location.trail?.length && `${report.location.trail.at(-1).replace(/^([^:]+): (.+)$/, "$1 concerns another matter, “$2”.")}${near ? ` Closer provision: ${near.pin}, “${near.heading}”.` : ""}`;
    const meaning = other || (code === "inferred" && INFERRED[basis]) || MEANING[basis] || (code === "no_basis" && report.text.length ? "The provision exists. It does not say this." : VERDICTS[code]?.meaning);
    report.verdict = code
      ? { ...VERDICTS[code], meaning, basis, reasons, review: [...review, ...flags], needsReview: code !== "direct" || review.length + flags.length > 0 }
      : { code: "exists", label: FORM_ONLY.has(basis) ? "No finding: format only" : "No finding: citation exists", meaning: FORM_ONLY.has(basis) ? `Content not checked. ${MEANING[basis]}` : "No proposition was given.", basis, reasons, review: flags, needsReview: flags.length > 0 };
    report.content = FORM_ONLY.has(basis) ? { status: "format", label: "Format only", why: MEANING[basis] }
      : code === "unverifiable" ? { status: "cannot", label: "Cannot verify", why: reasons[0] }
        : { status: "checked", label: "Content checked", why: "Compared with the Federal Register of Legislation." };
    this.read.push(...wordsOf(report));
    return report;
  }

  async run(report, cite, note, alone) {
    const { claim, asAt } = report.input;
    if (cite.type === "empty") throw new Stop("unverifiable", "no citation", ["Enter a citation."]);
    // With no proposition there is nothing to find, so a source that is not opened gets no finding.
    const formOnly = (basis, reasons, review) => { throw new Stop(claim ? "unverifiable" : null, basis, reasons, claim ? review : []); };
    if (report.repeats?.broken) throw new Stop("unverifiable", "broken reference", [report.repeats.broken], ["Correct the reference and check again."]);
    if (cite.type === "unknown") {
      const [label, , pattern] = CATEGORIES[nearest(cite.text)];
      if (await this.suggest(report, cite.text)) throw new Stop("unverifiable", "not classified", ["Not readable as a citation. Nothing was checked. It may be one of the Acts below."], ["Choose the Act, or correct the citation."]);
      throw new Stop("unverifiable", "not classified", ["Kind of source not recognised. Nothing was checked.", `Closest form, ${label.toLowerCase()}: ${pattern.replace(/\*/g, "")}.`], ["Correct the citation and check again."]);
    }
    if (cite.type === "other") formOnly({ ibid: "repeat reference", again: "repeat reference", within: "own text" }[cite.category] || "other source", ["Only its form was checked, not whether the source exists or what it says."], ["Read the source."]);
    if (cite.type === "case") {
      report.source = { kind: "case", name: cite.name };
      const url = austliiLink(cite);
      if (url) report.links.push({ label: cite.form === "neutral" ? "AustLII" : "LawCite (AustLII)", url, note: "Link built from the citation. Not opened." });
      formOnly("case law", ["Only its form was checked, not whether the case exists or what it decided."], ["Read the case."]);
    }
    if (asAt && !/^\d{4}-\d{2}-\d{2}$/.test(asAt)) throw new Stop("unverifiable", "bad date", ["Date format: 2024-06-30."]);
    if (cite.isBill) formOnly("Bill", ["Only its form was checked. The Register holds enacted law only."], ["See the Parliament of Australia website."]);
    if (cite.country) formOnly("foreign law", ["Only its form was checked, not whether the law exists or what it says."], ["Read the legislation."]);
    if (cite.jurisdiction && cite.jurisdiction !== "Cth") formOnly("state or territory law", [`${cite.jurisdiction} law. Only its form was checked, not whether the law exists or what it says.`], ["See that jurisdiction's legislation website."]);
    const act = await this.findLaw(report, cite, note, alone);
    if (cite.pinLeftover && !cite.pins.length) throw new Stop("unverifiable", "pinpoint not readable", [`The law exists. Pinpoint not readable: “${cite.pinLeftover}”.`, "Format: s 6(1)(a), or sch 1 cl 6."], ["Correct the pinpoint."]);
    if (cite.pins.length) return this.compare(report, cite, act);
    report.location = { status: "whole", label: "Whole law, no pinpoint" };
    if (!claim) return new Stop(null, "exists", ["The law exists. No pinpoint or proposition was given."]);
    report.elsewhere = closest(claim, act);
    const some = report.elsewhere.length > 0;
    return new Stop(some ? "inferred" : "no_basis", "no pinpoint", [some ? "No pinpoint given. Closest provisions are listed." : "No pinpoint given. No provision is close to the proposition."], ["Add a pinpoint."]);
  }

  /** Acts with a name close to the one typed, as citations to choose from. Nothing is checked in their place. */
  async suggest(report, text) {
    const typed = nameTyped(text);
    const found = typed?.name ? await this.register.suggest(typed.name, 4) : [];
    report.suggestions = found.map(({ name }) => suggested(name, typed));
    return found.length ? found.map(({ name }) => name) : null;
  }

  /**
   * Acts with the same name and another year: the year may be a slip. The same pinpoint and
   * proposition are checked in each. The finding on the citation as typed does not change.
   */
  async relate(report, cite) {
    const same = (await this.register.names()).named(cite.title).filter((name) => name !== `${cite.title} ${cite.year}`).slice(0, 3);
    report.related = await Promise.all(same.map(async (name) => {
      const citation = `${name} (Cth)${cite.pinRaw ? ` ${cite.pinRaw.replace(/^[,\s]+/, "")}` : ""}`;
      const { verdict, location, form } = await this.check({ citation, claim: report.input.claim, asAt: report.input.asAt, alone: true });
      return { citation: (form.core || citation).replace(/\*/g, ""), name, code: verdict.code, label: verdict.label, exists: location?.status === "found" || location?.status === "whole", why: verdict.code === "inferred" ? verdict.meaning : verdict.reasons[0] };
    }));
    return same;
  }

  async findLaw(report, cite, note, alone) {
    const { asAt } = report.input;
    const alike = (similar) => (similar?.length ? [`Similar titles: ${similar.join("; ")}.`] : []);
    const same = async () => (alone ? [] : this.relate(report, cite));
    if (cite.yearMissing && (await same()).length) throw new Stop("unverifiable", "no year", [`No year given. ${report.related.length} Acts have this name.`], ["Choose the Act."]);
    if (cite.yearMissing) throw new Stop("unverifiable", "no year", ["No year given. The law cannot be identified.", ...alike(await this.suggest(report, cite.text))], ["Add the year."]);
    const name = cite.constitution ? "Constitution" : `${cite.title} ${cite.year}`;
    this.register.warm(name, cite.constitution, asAt).catch(() => {});
    const { title, renamedFrom, similar } = await this.register.findTitle(name, cite.constitution);
    if (!title && (await same()).length) throw new Stop("no_basis", "another year", [`No title “${name}” on the Federal Register of Legislation. An Act with this name has another year: ${report.related.map((one) => one.name).join("; ")}.`], ["Check the year."]);
    if (!title) {
      await this.suggest(report, cite.text);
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
    const other = hits.length === 1 && hits[0].provisions.length === 1 ? namesake(act, hits[0].provision) : null;
    const point = () => { report.namesake = { pin: `sch ${other.schedule} s ${other.number}`, heading: other.heading, schedule: other.at.Schedule.title, here: heading }; };
    if (!claim && other) point();
    if (!claim) return gaps.length ? new Stop("no_basis", "pinpoint not found", gaps, ["Check the missing pinpoint."]) : new Stop(null, "exists", ["The law and pinpoint exist. No proposition was given, so support is not assessed."]);
    const result = assess(claim, {
      provisions: hits.flatMap((item) => item.provisions), heading: hits.map((item) => item.heading).join(" "), wide: hits.some((item) => item.wide),
      lines: hits.flatMap((item) => item.lines),
    }, act);
    Object.assign(report, { elsewhere: result.elsewhere, omitted: result.omitted, marks: result.marks.map(({ word, ...mark }) => ({ ...mark, line: mark.line && report.text.indexOf(mark.line) })) });
    report.input.claim = claim.replace(/\s+/g, " ");
    if (other && ["different topic", "few words in common"].includes(result.basis) && !result.elsewhere.some(({ pin }) => pin.startsWith(`sch ${other.schedule} s ${other.number}`))) point();
    return gaps.length ? new Stop("no_basis", "pinpoint not found", [...gaps, ...result.reasons], result.review) : new Stop(result.verdict, result.basis, result.reasons, result.review);
  }
}

function explainMissing({ status, pin, label, provision, subsections, hasSchedule, inSchedules, nearby, first, last }, asAt) {
  if (status === "no_definition") return `${formatPin(pin)} exists. It does not define that term.`;
  if (status === "no_subprovision") return `${wordFor(provision)} ${provision.number} exists. ${pin.to?.subs?.length ? `Part of ${label}` : label} does not. ${subsections.length ? `It has ${subsections.map((sub) => (sub.includes(".") ? sub : `(${sub})`)).join(", ")}.` : "It has no numbered subsections."}`;
  if (!hasSchedule) return `No schedule ${pin.within.sch || pin.number} with numbered provisions in this law.`;
  const hint = inSchedules.length ? ` Schedule ${inSchedules.join(" and ")} has a provision with that number.` : nearby.length ? ` Nearest: ${nearby.slice(0, 8).join(", ")}.` : last ? ` Sections run from ${first} to ${last}.` : "";
  return `No ${label} in this law.${hint}${asAt ? "" : " If repealed, set “Law as at” to an earlier date."}`;
}
