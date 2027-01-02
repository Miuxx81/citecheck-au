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
  "secret confidential private privacy personal", "harm damage injury loss hurt", "marry marriage spouse", "director officer executive", "shareholder member investor", "bankrupt bankruptcy insolvent insolvency",
  "emission emissions emitter greenhouse carbon climate", "discriminate discrimination unequal prejudice racist race racial", "old age elderly", "sue claim litigation litigant proceeding proceedings action dispute lawsuit",
  "appeal review reconsider challenge", "limit limited cap maximum restrict restricted restriction", "begin start commence commencement", "end cease expire expiry term last lasts duration forever",
  "fair fairly fairness just equitable unfair unfairly reasonable unreasonable harsh", "careful care careless diligence diligent negligence negligent", "loyalty loyal faith honesty",
  "child children parent parenting parental", "tax taxed taxable taxation gst", "deduct deduction deductible expense outgoing", "income earnings revenue", "sale sales sell supply supplies goods", "document documents record records file",
  "ask request apply applicant application", "see inspect access obtain view", "land property estate", "indigenous aboriginal native torres", "brand mark logo", "similar identical resemble lookalike",
  "religion religious church faith-based", "override prevail inconsistent inconsistency conflict", "evidence proof prove proved admissible inadmissible admit", "hearsay previous", "purposive purpose object", "interpret interpretation construe construction meaning",
  "hours overtime working work", "safe safety hazard danger", "insurer insurance insured policyholder policy", "visa migrant immigration non-citizen citizen lawful", "loan lend credit debt borrower lender", "contract agreement bargain",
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

/** :return: The subject words of a text, each as its family or its stem. */
export const subjectsOf = (text) => { const { family, anywhere } = table(); return [...contentTerms(text).keys()].filter((term) => !anywhere.has(term) || family.has(term)).map((term) => [term, ...(family.get(term) || []).map((i) => `#${i}`)]); };
export const has = (text, keys) => { const here = subjects(text); return keys.some((key) => here.has(key)); };

/** :return: The words or families of words that both texts have, such as ["#0", "breach"]. */
export function shared(claim, text) {
  const here = subjects(text);
  return [...subjects(claim)].filter((one) => here.has(one));
}
