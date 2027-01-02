// Says what kind of source a citation is, before any rule of form is applied. The order of the
// tests matters: the surest signs come first, and what has none is "unclassified", never dropped.
import { COUNTRIES, NEWSPAPERS, NEWSPAPER_SHORT, SERIES, SOCIAL, TREATY_SERIES, US_SERIES } from "../data/aglc.js";

/** id: [label, AGLC4 rule, pattern]. The patterns are this site's own wording of the order of parts. */
export const CATEGORIES = {
  reported: ["Reported case", "2.2", "*Case Name* (Year) Volume Series Page, Pinpoint"],
  unreported: ["Case (neutral citation or unreported)", "2.3", "*Case Name* [Year] Court Number, [Paragraph]"],
  transcript: ["Court transcript", "2.7", "Transcript of Proceedings, *Case Name* (Court, Proceeding Number, Judge, Full Date) Pinpoint"],
  act: ["Act (Commonwealth)", "3.1", "*Title Year* (Cth) s 1"],
  stateAct: ["Act (State or Territory)", "3.1", "*Title Year* (Vic) s 1"],
  delegated: ["Delegated legislation", "3.4", "*Title Year* (Cth) reg 1"],
  constitution: ["Constitution", "3.6", "*Australian Constitution* s 51"],
  bill: ["Bill", "3.2", "Title Year (Cth) cl 1"],
  explanatory: ["Explanatory material", "3.7", "Explanatory Memorandum, Bill Title Year (Cth) Pinpoint"],
  instrument: ["Gazette, ruling or practice note", "3.9", "Issuing Body, *Title* (Number, Full Date) Pinpoint"],
  journal: ["Journal article", "5", "Author, ‘Title’ (Year) Volume(Issue) *Journal* Page, Pinpoint"],
  book: ["Book", "6", "Author, *Title* (Publisher, Edition, Year) Pinpoint"],
  chapter: ["Book chapter", "6.6.1", "Author, ‘Chapter’ in Editor (ed), *Book* (Publisher, Year) Page, Pinpoint"],
  report: ["Report", "7.1", "Author, *Title* (Report No 1, Full Date) Pinpoint"],
  paper: ["Research or conference paper", "7.2", "Author, ‘Title’ (Working Paper No 1, Institution, Full Date) Pinpoint"],
  thesis: ["Thesis", "7.2.5", "Author, ‘Title’ (PhD Thesis, University, Year) Pinpoint"],
  speech: ["Speech", "7.3", "Author, ‘Title’ (Speech, Forum, Full Date) Pinpoint"],
  release: ["Media release", "7.4", "Author, ‘Title’ (Media Release, Body, Full Date) Pinpoint"],
  hansard: ["Parliamentary debates", "7.5.1", "Jurisdiction, *Parliamentary Debates*, Chamber, Full Date, Page (Speaker)"],
  submission: ["Submission or evidence", "7.5.2", "Author, Submission No 1 to Body, *Inquiry* (Full Date) Pinpoint"],
  reference: ["Dictionary, encyclopedia or looseleaf", "7.6", "*Dictionary* (Edition, Year) ‘Entry’"],
  newspaper: ["Newspaper article", "7.11", "Author, ‘Title’, *Newspaper* (City, Full Date) Page"],
  private: ["Letter, interview or company document", "7.12", "Letter from Author to Recipient, Full Date, Pinpoint"],
  media: ["Film, broadcast or podcast", "7.14", "‘Episode’, *Title* (Studio, Year) Pinpoint"],
  web: ["Web page", "7.15", "Author, ‘Title’, *Website* (Web Page, Full Date) <URL>"],
  social: ["Social media post", "7.16", "Username, ‘Title’ (Platform, Full Date) <URL>"],
  treaty: ["Treaty", "8", "*Title*, opened for signature Full Date, Volume Series Page (entered into force Full Date) art 1"],
  un: ["United Nations document", "9", "*Title*, Resolution Number, UN Doc Symbol (Full Date) Pinpoint"],
  icj: ["International Court of Justice", "10", "*Case Name (Parties) (Phase)* [Year] ICJ Rep Page, Pinpoint"],
  tribunal: ["International court or tribunal", "11–14", "*Parties (Phase)* (Tribunal, Case No 1, Full Date) [Paragraph]"],
  foreignCase: ["Foreign case", "15–26", "*Case Name* [Year] Volume Series Page, Pinpoint"],
  foreignLaw: ["Foreign legislation", "15–26", "*Title Year* (UK) s 1"],
  ibid: ["Repeat reference (ibid)", "1.4.3", "Ibid Pinpoint"],
  again: ["Repeat reference (n)", "1.4.1", "Short Title or Surname (n 1) Pinpoint"],
  within: ["Cross-reference within the text", "1.4.2", "See above Part II, or: See below nn 3–4 and accompanying text"],
  unclassified: ["Not classified", "", ""],
};

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const FOREIGN = new RegExp(`\\((?:${Object.values(COUNTRIES).flat().sort((a, b) => b.length - a.length).map((name) => escape(name).replace(/ /g, "\\s")).join("|")})\\)`, "i");
const TREATY = new RegExp(`\\b\\d+\\s+(?:${TREATY_SERIES.map((name) => name.split("").join("\\.?")).join("|")})\\b\\.?\\s*\\d|\\[\\d{4}\\]\\s+(?:${TREATY_SERIES.join("|")})\\s+\\d|\\bopened for signature\\b|\\bentered into force\\b|\\bnot yet in force\\b`, "i");
const US_CASE = new RegExp(`\\d+\\s+(?:${[...US_SERIES].sort((a, b) => b.length - a.length).map((name) => name.replace(/ /g, "\\.?\\s?").replace(/([A-Z])(?=[A-Z])/g, "$1\\.?")).join("|")})\\.?\\s+\\d+.*\\((?:[^()]*\\s)?\\d{4}\\)`);
const LAW = /\b(Acts?|Regulations?|Rules|Ordinance|Determination|Standards?|By-?laws?|Bill|Code)\b[^‘’“”]{0,12}?\b(?:18|19|20)\d\d\b/;
const PAPER_NAMES = `(?:${Object.keys(NEWSPAPERS).sort((a, b) => b.length - a.length).map((name) => escape(name).replace(/^The /, "(?:The )?")).join("|")}|${Object.keys(NEWSPAPER_SHORT).join("|")})`;
const PAPERS = new RegExp(`[’'”"],?\\s*${PAPER_NAMES}\\s*(?=[(,]|$)`);
/** "Title, The Age, Melbourne, 4 May 2024": a paper's name and a full date, with no quotation marks. */
export const BARE_PAPER = new RegExp(`^(.+?),\\s*(${PAPER_NAMES}(?=\\s*[(,]).*\\d{1,2}(?:st|nd|rd|th)? [A-Z][a-z]+ \\d{4}.*)$`);
const CHAMBER = /\b(Senate|House of Representatives|Legislative Assembly|Legislative Council|House of Assembly|House of Commons|House of Lords)\b/;
const QUOTED = /(?:^|[\s,(])[‘'“"](?!s\b)[^‘“"]{2,}?[’'”"](?=[\s,.;)]|$)/;
export const PUBLISHER = /\b(Press|Publish\w*|Publications|Butterworths|LexisNexis|Lawbook|Thomson|Routledge|Springer|Hart|Elgar|Palgrave|Wiley|Sweet & Maxwell|CCH|Blackwell|Penguin|Clarendon|Brill|Kluwer|Sage|Pearson|McGraw|Ashgate|Cavendish|Allen & Unwin|Scribe|Black Inc|Vintage|Books|Verlag|Nijhoff)\b/i;

/** :return: A key of CATEGORIES. text has lost its signal, number and italics marks. */
export function classify(text) {
  const has = (pattern) => pattern.test(text);
  const quoted = has(QUOTED) && !has(/^[^‘'“"]*\(definitions? of/i);
  if (has(/^(?:ibid|ibidem|id)\b/i)) return "ibid";
  if (has(/^(?:above|below)\s+(?:nn?|notes?|parts?|pt|ch|chapter|pp?|pages?)\b/i) && !has(/^above (?:n|note|fn)\.? ?\d+(?:,? *(?:at )?[[\]\d, –-]+)?$/i)) return "within";
  if (has(/\(\s*n\s*\d+\s*\)|\b(?:above|supra)\s+(?:n|note|fn)\.?\s*\d+|,?\s\bn\s\d+\b(?!\s*(?:UNTS|CLR))|\b(?:op|loc)\.?\s?cit\b/i)) return "again";
  if (has(/^Transcript of Proceedings\b|\bHCATrans\b/i)) return "transcript";
  if (has(/\bParliamentary Debates\b|\bHansard\b|^Second Reading Speech\b/i) || (has(CHAMBER) && !has(/\bAct\*? (?:18|19|20)\d\d\b|\bConstitution\b/) && !quoted && !has(/\bSubmission|\bEvidence|Committee|Report\b/))) return "hansard";
  if (has(/^Evidence to\b|\bSubmission (?:No\.? ?\d+ )?to\b|\bSubmission No\b/i)) return "submission";
  if (has(/^(?:Revised |Supplementary )?Explanatory (?:Memorandum|Statement|Notes?)\b/i)) return "explanatory";
  if (!has(TREATY) && has(/^(?:[\w ]+ )?(?:Agreement|Contract|Deed|Lease|Memorandum of Understanding)\b.*\b(?:between|dated)\b/i) && !quoted) return "private";
  if (has(/^(?:Letter|Email|E-mail|Fax|Memorandum) from\b|^(?:Interview|Conversation) with\b|^Constitution of\b.*\bLtd\b|\bPersonal communication\b/i)) return "private";
  if (has(/\bU\.?N\.? ?Docs?\b|\b(?:GA|SC|ESC|HRC) (?:Res|Dec)\b|\b(?:General Assembly|Security Council|ECOSOC|Human Rights Council) (?:Resolution|Decision)\b|\b[AES]\/RES\/|\bUN (?:GAOR|SCOR|ESCOR)\b|^Charter of the United Nations\b/i)) return "un";
  if (has(/\bI\.?C\.?J\.? ?(?:Rep|Reports|Pleadings)\b|\bPCIJ\b|^Statute of the International Court\b|\(International Court of Justice\b/i)) return "icj";
  if (has(/\bICSID\b|\bICTY\b|\bICTR\b|\bICC-\d|\bInternational Criminal (?:Court|Tribunal)\b|\bPermanent Court of Arbitration\b|\bArbitral (?:Tribunal|Award)\b|\(Award\b|\bRIAA\b|\bWTO Doc\b|\bWT\/DS\d|\bEuropean Court of Human Rights\b|\bEur Court HR\b|\bCourt of Justice of the European Union\b|\bECLI:|\[\d{4}\] ECR\b|\bSpecial Court for\b|\bITLOS\b/i)) return "tribunal";
  if (has(TREATY) && (!quoted || has(/^[‘'“"]/))) return "treaty";
  if (has(/^(?:Commonwealth|Australia|Victoria|New South Wales|Queensland|[A-Z][\w ]+), (?:Commonwealth of Australia )?(?:Government )?[\w\s]*Gazette\b|\bGazette,? No\b|\bPractice (?:Direction|Note|Statement)\b|^Australian Taxation Office,|\b(?:TR|TD|GSTR|MT) (?:19|20)\d\d\/\d+|\bClass Order\b|\bRegulatory Guide\b/) && !quoted) return "instrument";
  // The document says what it is, inside its brackets.
  if (has(/\([^()]*\b(?:Thesis|Dissertation)\b|,\s*(?:unpublished\s+)?(?:Ph\.?D\.?|LL\.?M\.?|SJD|Doctoral|Masters?|Honours)\s+(?:thesis|dissertation)\b/i)) return "thesis";
  if (has(/\([^()]*\b(?:Conference|Seminar|Working|Research|Occasional|Policy|Briefing) (?:Paper|Note|Brief)\b|\bSSRN\b|\bPaper presented\b/i)) return "paper";
  if (has(/\((?:[^()]*\b)?(?:Speech|Lecture|Address|Oration)\b(?!es)|\bSpeech (?:delivered|given)\b/i)) return "speech";
  if (has(/\b(?:Media|Press) (?:Release|Statement)\b/i)) return "release";
  // Smith, J. (2015). Title. Journal, 38(2), 467.
  if (has(/\(\d{4}[a-z]?\)\.?\s.+,\s*\d+\s*(?:\(\d+\))?,\s*(?:pp?\.?\s*)?\d+/)) return "journal";
  if (quoted) return secondary(text, has);
  if (has(/^(?:The )?Basic Law\b|\bGrundgesetz\b/)) return "foreignLaw";
  if (has(/^(?:The )?(?:(?:Australian|Commonwealth) )?Constitution\b(?! (?:of|Act)\b)|^Commonwealth of Australia Constitution Act/)) return "constitution";
  if (has(US_CASE) && has(/\sv\.?\s|^In re\b|^Ex parte\b/)) return "foreignCase";
  if (has(/\b\d+ (?:U\.?S\.?C\.?|C\.?F\.?R\.?)\b|\bPub\.? L\.? No\b|\bUS Const\b/)) return "foreignLaw";
  if (has(/\b(?:Convention|Covenant|Treaty|Protocol|Pact)\b/) && !has(/\bAct\b|\sv\s|\(Cth\)/) && !has(/\([^()]*\b(?:Press|Publish\w*)\b/)) return "treaty";
  if (!has(/^https?:|^</) && (has(LAW) || has(/^(?!.*\sv\.?\s)[\w'’(),&\s-]{0,90}\b(?:Act|Regulations?|Rules|Code)\b\s*(?:\(|,|$|s\b|ss\b|sch\b|pt\b|reg\b|cl\b|r\b)/)) && !has(/\([^()]*\b(?:Press|Publish\w*|Report)\b/)) return legislation(text);
  const court = caseKind(text);
  if (court) return court;
  const url = has(/https?:\/\/|\bwww\./i);
  if (url && Object.keys(SOCIAL).some((host) => new RegExp(`[/.]${escape(host)}/`, "i").test(text))) return "social";
  if (has(/\b(?:Dictionary|Halsbury['’]s Laws|The Laws of Australia)\b/)) return "reference";
  if (has(/\b(?:Report|Discussion Paper|Issues Paper|Consultation Paper|Research Report|Catalogue|Parliamentary Paper|Digest)\b(?: No\.?)? ?\d|\b(?:Final|Interim|Annual) Report\b|\(Report\b|\bRoyal Commission\b/i) && !has(PUBLISHER)) return "report";
  if (has(/\([^()]*\b(?:Film|Motion Picture|Television|Podcast|Broadcast|Documentary|Radio)\b/i) || has(/\((?:ABC|SBS|BBC|NITV|Netflix|Spotify|HBO)\b/)) return "media";
  if (has(BARE_PAPER)) return "newspaper";
  if (has(JOURNAL_LIKE)) return "journal";
  if (has(/\((?:[^()]*,\s*)?(?:\d+\w*\s+(?:rev\s+)?ed(?:ition|n)?\.?,?\s*)?(?:18|19|20)\d\d\)|\([^()]*forthcoming\)/i) && (has(PUBLISHER) || has(/\b\d+(?:st|nd|rd|th) ed/i) || has(/^[^(]+,\s[^(]+\(/))) return url && !has(PUBLISHER) ? "web" : "book";
  if ((has(PUBLISHER) || has(/\b(?:\d+(?:st|nd|rd|th)|[Ff]irst|[Ss]econd|[Tt]hird) ed(?:n|ition|\b)/)) && has(/\b(?:18|19|20)\d\d\b/)) return "book";
  if (url) return "web";
  return "unclassified";
}

export const JOURNAL_LIKE = /[([](?:18|19|20)\d\d[)\]]\s*(?:vol(?:ume)?\.?\s*)?\d*\s*(?:\(\d+(?:[–-]\d+)?\))?,?\s*(?:(?:no|issue)\.?\s*\d+,?\s*)?(?:The\s)?[A-Z&][\w&.'’\s-]*?(?:Review|Journal|Quarterly|Forum|Yearbook|Year Book|L\.?\s?Rev|L\.?J|L\.?R|LQ)\b\.?,?\s*(?:at\s|pp?\.?\s*)?\d+/;

function secondary(text, has) {
  const url = has(/https?:\/\/|\bwww\./i);
  if (has(/[’'”"],?\s+in:?\s+(?!the\b)[A-Z]/) && !has(/\(\d{4}\)\s*\d+/)) return "chapter";
  if (has(/\([^()]*\bDiscussion Paper\b/i)) return "paper";
  if (has(/\b(?:Dictionary|Halsbury['’]s Laws|The Laws of Australia)\b/)) return "reference";
  if (has(/\([^()]*\b(?:Film|Television|Podcast|Radio|Broadcast|Documentary)\b/i)) return "media";
  if (Object.values(SOCIAL).some((name) => has(new RegExp(`\\(${name}\\b`))) || Object.keys(SOCIAL).some((host) => has(new RegExp(`[/.]${escape(host)}/`, "i")))) return "social";
  // A title in quotation marks, then a year, a journal and a page.
  if (has(/[’'”"],?\s*(?:\([Pp]t \d+\)\s*)?[([](?:18|19|20)\d\d[)\]]\s*(?:vol\.?\s*)?\d*\s*(?:\([^()]{1,12}\))?,?\s*(?:no\.?\s*\d+,?\s*)?[*_]?[A-Z]/i) && !has(/\((?:Web Page|Blog Post)/i)) return "journal";
  if (has(PAPERS) || has(/\(online,/i) || (has(/\([A-Z][a-z]+(?: [A-Z][a-z]+)?,\s*\d{1,2} [A-Z][a-z]+ \d{4}\)/) && !url)) return "newspaper";
  if (url || has(/\(\s*(?:Web ?Page|Blog Post|Forum Post|Website)\b/i)) return "web";
  if (has(/^[^‘'“"]*[‘'“"][^’”"]+[’'”"],?\s*.*\b(?:Review|Journal|Quarterly)\b.*\d/)) return "journal";
  if (has(PUBLISHER)) return "book";
  if (has(/\([^()]*\b(?:Report|Paper)(?: No\.?)? ?\d|\((?:Final |Interim |Annual )?Report\b/i)) return "report";
  return "unclassified";
}

function legislation(text) {
  if (/\bBill\b/.test(text)) return "bill";
  if (FOREIGN.test(text)) return "foreignLaw";
  const state = /\((?:ACT|NSW|NT|Qld|SA|Tas|Vic|WA|New South Wales|Victoria|Queensland|Tasmania|South Australia|Western Australia|Northern Territory)\)/i.test(text);
  if (!/\bActs?\b/.test(text.split(/\b(?:18|19|20)\d\d\b/)[0]) && /\b(?:Regulations?|Rules|Ordinance|Determination|Standards?|By-?laws?|Instrument|Principles|Order)\b/.test(text)) return "delegated";
  return state ? "stateAct" : "act";
}

const SERIES_KEYS = Object.keys(SERIES).concat(Object.values(SERIES).map(({ name }) => name)).sort((a, b) => b.length - a.length);
const SERIES_TEXT = new RegExp(`[)\\]]\\s*(?:\\d+\\s+)?(${SERIES_KEYS.map((name) => escape(name).replace(/ /g, "\\.?\\s?").replace(/([A-Z])(?=[A-Z])/g, "$1\\.?")).join("|")})\\.?\\s*¶?\\d`, "i");
const YEARS = "(?:1[67]|18|19|20)\\d\\d";
const PARTIES = /\s(?:v|vs|V)\.?\s|^(?:Re|In re|Ex parte|In the matter of|The)\s/;

/** A case: a year in brackets with a report or a court after it, or party names with a court and a date. */
function caseKind(text) {
  const found = text.match(SERIES_TEXT);
  if (found) {
    const typed = found[1].toLowerCase().replace(/[.\s]/g, "");
    const series = Object.entries(SERIES).find(([key, { name }]) => [key, name].some((one) => one.toLowerCase().replace(/[.\s]/g, "") === typed))?.[1];
    return series?.country ? "foreignCase" : "reported";
  }
  if (/\[(?:19|20)\d\d\]\s*[A-Z][A-Za-z0-9]*(?: (?:Civ|Crim))?\s+\d+\b/.test(text)) return /\]\s*(?:UK\w+|EWCA|EWHC|CSIH|CSOH|NICA|NZ\w+|SG\w+|HK\w+|SCC)\b/.test(text) ? "foreignCase" : "unreported";
  if (!PARTIES.test(text)) return null;
  if (/\((?:[^()]*\bCourt\b|[^()]*\bTribunal\b|[^()]*\bunreported\b)[^()]*\d{4}\)/i.test(text)) return "unreported";
  if (new RegExp(`[([]${YEARS}[)\\]]\\s*\\d*\\s*[A-Z][\\w.\\s]*\\d`).test(text)) return "reported";
  return /\sv\.?s?\.?\s/.test(text) ? "unreported" : null;
}

/** The kind whose pattern may help with a source that could not be classified. */
export function nearest(text) {
  if (/https?:|www\./i.test(text)) return "web";
  if (/\sv\.?s?\.?\s/.test(text)) return "reported";
  if (/[‘'“"][^’'”"]{6,}[’'”"]/.test(text)) return "journal";
  if (/\b(?:Act|Law|Code|Regulation)\b/.test(text)) return "act";
  return "book";
}
