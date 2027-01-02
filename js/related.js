// Is a provision about the same thing as a general proposition? Words of the same family count as
// one here. This only keeps a right but general citation from being called "no basis found". It
// never makes a finding of "directly supported".
import { once } from "./once.js";
import { contentTerms, stem } from "./support.js";

const FAMILIES = [
  "notify notification notice inform tell report disclose advise announce statement", "regulator commissioner commission authority agency watchdog ombudsman",
  "breach incident leak hack cyber", "transparent transparency open publish publication disclose notify notification",
  "fine penalty punish punishment sanction penalise offence", "customer consumer buyer purchaser client shopper", "worker employee staff employment employed workplace colleague",
  "employer boss", "sack fire dismiss dismissal terminate redundancy", "quickly promptly soon practicable immediately urgent deadline",
  "unlawful illegal prohibited prohibit ban forbidden contravene contravention breach violate infringe", "judge tribunal magistrate courts",
  "mislead misleading deceive deceptive deception false dishonest honest honestly lie trick", "trader trade commerce commercial business seller supplier", "advertise advertising advertisement marketing promotion representation",
  "copy reproduce reproduction", "study research student education educational", "refuse reject deny decline withhold exempt exemption", "cancel revoke withdraw", "pay payment remuneration wage salary dividend",
  "secret confidential private privacy", "harm damage injury loss hurt", "marry marriage spouse", "director officer executive", "shareholder member investor", "bankrupt bankruptcy insolvent insolvency",
  "emission emissions emitter greenhouse carbon climate", "discriminate discrimination unequal prejudice racist race racial", "old age elderly", "sue claim litigation litigant proceeding proceedings action dispute lawsuit",
  "appeal review reconsider challenge", "limit limited cap maximum restrict restricted restriction", "begin start commence commencement", "end cease expire expiry term last lasts duration forever",
  "fair fairly fairness just equitable unfair unfairly reasonable unreasonable harsh", "careful care careless diligence diligent negligence negligent", "loyalty loyal faith honesty",
  "child children parent parenting parental", "tax taxed taxable taxation gst", "deduct deduction deductible expense outgoing", "income earnings revenue", "sale sales sell supply supplies", "document documents record records file",
  "ask request apply applicant application", "see inspect access obtain view", "land property estate", "indigenous aboriginal native torres", "brand mark logo", "similar identical resemble lookalike",
  "religion religious church faith-based", "override prevail inconsistent inconsistency conflict", "evidence proof prove proved admissible inadmissible admit", "hearsay previous", "purposive purpose object", "interpret interpretation construe construction meaning",
  "hours overtime", "safe safety hazard danger", "insurer insurance insured policyholder policy", "visa migrant immigration non-citizen citizen lawful", "loan lend credit debt borrower lender", "contract agreement bargain",
  "remove removal rid oust", "parody satire comedy comedian joke", "sexual sexually harass harassment", "efficient efficiently inexpensive cheap quick", "informal formal technicality bound", "slavery forced trafficking",
  "security interest collateral secured", "vote election ballot", "hate offend insult humiliate intimidate vilify", "bank financial finance lender", "design invention patent", "target goal aim", "plural singular",
].map((line) => line.split(" "));
// Words that stand in almost any provision, and show nothing about its subject.
const ANYWHERE = "law laws act acts legislation legislative statute rule rules provision section part person people individual party right rights duty obligation power australia australian commonwealth federal national government state general generally certain particular case matter thing way time times year years day days month months period number order use used using make made take taken give given include included apply applies relate related relation require required provide provided mean means under high low big large small many several few most some form forms type kind get set put hold come keep need needs must entity body thing things good well new current existing subject effect official simply treat treated".split(" ");
// Made on first use, because support.js loads this file before its own stem() is ready.
let tables = null;
const table = () => (tables ??= { family: FAMILIES.reduce((map, words, i) => { for (const word of words) map.set(stem(word), [...new Set([...(map.get(stem(word)) || []), i])]); return map; }, new Map()), anywhere: new Set(ANYWHERE.map((word) => stem(word))) });
const subjects = once((text) => {
  const { family, anywhere } = table();
  return new Set([...contentTerms(text).keys()].flatMap((term) => (family.has(term) ? [...family.get(term).map((i) => `#${i}`), term] : anywhere.has(term) ? [] : [term])));
});

/** :return: How many of the words or families of words of a text another text has. */
export function shared(claim, text) {
  const here = subjects(text);
  return [...subjects(claim)].filter((one) => here.has(one)).length;
}

/**
 * A general proposition and its provision meet in the headings, and in at least a third of the
 * proposition's subject words. A provision on another matter shares a word or two by chance.
 */
export function related(claim, { headings, text }) {
  const { family, anywhere } = table();
  const words = [...contentTerms(claim).keys()].filter((term) => family.has(term) || !anywhere.has(term)).map((term) => [term, ...(family.get(term) || []).map((i) => `#${i}`)]);
  const meets = (here) => words.filter((keys) => keys.some((key) => here.has(key))).length;
  const near = meets(subjects(`${headings} ${text}`));
  return (meets(subjects(headings)) > 0 && near * 3 >= words.length) || (near > 1 && near * 2 >= words.length);
}
