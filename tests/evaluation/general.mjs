// Propositions that are right but general, as students write them, each with a correct citation.
// Written by an AI assistant from the provisions' text, before the rule for general propositions
// was changed. None of them should be called "no basis found": the provision is the right one.
// The first half was used while the rule was written. The second was not run until it was done.
export const GENERAL = [
  ["Privacy Act 1988 (Cth) s 26WK(2)", "Organisations must tell the regulator about serious breaches."],
  ["Privacy Act 1988 (Cth) s 26WK(2)", "The Act imposes notification obligations."],
  ["Privacy Act 1988 (Cth) s 26WK(2)", "A company must inform the privacy regulator promptly."],
  ["Privacy Act 1988 (Cth) s 15", "Businesses have to follow the privacy principles."],
  ["Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "Misleading advertising is unlawful."],
  ["Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "Traders cannot deceive their customers."],
  ["Fair Work Act 2009 (Cth) s 394(2)", "There is a short time limit for unfair dismissal claims."],
  ["Fair Work Act 2009 (Cth) s 385", "Workers are protected from being sacked unfairly."],
  ["Fair Work Act 2009 (Cth) s 62(1)", "The law limits how long staff can be made to work."],
  ["Corporations Act 2001 (Cth) s 180(1)", "Company officers must be careful in managing the business."],
  ["Corporations Act 2001 (Cth) s 181(1)", "Directors owe a duty of loyalty."],
  ["Corporations Act 2001 (Cth) s 201A(2)", "Public companies need several directors."],
  ["Acts Interpretation Act 1901 (Cth) s 15AA", "Courts take a purposive approach to statutes."],
  ["Evidence Act 1995 (Cth) s 59(1)", "Hearsay is generally inadmissible."],
  ["Evidence Act 1995 (Cth) s 138(1)", "Illegally obtained evidence can be excluded."],
  ["Copyright Act 1968 (Cth) s 40(1)", "Students may copy material for study."],
  ["Trade Marks Act 1995 (Cth) s 120(1)", "Using a similar brand can be infringement."],
  ["Climate Change Act 2022 (Cth) s 10(1)", "Australia has legislated emissions targets."],
  ["Freedom of Information Act 1982 (Cth) s 11(1)", "The public can ask to see government documents."],
  ["Income Tax Assessment Act 1997 (Cth) s 8-1(1)", "Work expenses are deductible."],
  ["Racial Discrimination Act 1975 (Cth) s 18C(1)", "Hate speech based on race is prohibited."],
  ["Constitution s 116", "Australia has no official religion."],
  ["Constitution s 109", "Federal law overrides inconsistent State law."],
  ["National Greenhouse and Energy Reporting Act 2007 (Cth) s 19(1)", "Large emitters have reporting duties."],
];
export const GENERAL_LATER = [
  ["Insurance Contracts Act 1984 (Cth) s 13(1)", "Insurers and policyholders must be honest with each other."],
  ["Migration Act 1958 (Cth) s 13(1)", "Visa holders are in the country lawfully."],
  ["A New Tax System (Goods and Services Tax) Act 1999 (Cth) s 9-70", "Most sales are taxed at a flat rate."],
  ["Fair Work Act 2009 (Cth) s 340(1)", "Employees cannot be punished for using their rights at work."],
  ["Corporations Act 2001 (Cth) s 254T(1)", "Dividends are restricted when a company is in financial trouble."],
  ["Corporations Act 2001 (Cth) s 203D(1)", "Shareholders can get rid of a director."],
  ["Corporations Act 2001 (Cth) s 124(1)", "A corporation is treated like a natural person."],
  ["Evidence Act 1995 (Cth) s 140(1)", "The civil standard of proof is lower than the criminal one."],
  ["Copyright Act 1968 (Cth) s 41A", "Comedians have some protection under copyright law."],
  ["Freedom of Information Act 1982 (Cth) s 47F(1)", "Agencies can withhold private details about individuals."],
  ["Acts Interpretation Act 1901 (Cth) s 23(b)", "Singular terms also cover the plural."],
  ["Environment Protection and Biodiversity Conservation Act 1999 (Cth) s 75(5)", "The Minister has a deadline for deciding."],
  ["Federal Court of Australia Act 1976 (Cth) s 37M(1)", "Litigation should be efficient and fair."],
  ["Sex Discrimination Act 1984 (Cth) s 28B(2)", "Sexual harassment between colleagues is against the law."],
  ["Patents Act 1990 (Cth) s 67", "Patent protection does not last forever."],
  ["Native Title Act 1993 (Cth) s 11(1)", "Indigenous land rights cannot simply be taken away."],
  ["Australian Securities and Investments Commission Act 2001 (Cth) s 12DA(1)", "Banks must not mislead their clients."],
  ["Designs Act 2003 (Cth) s 46(1)", "Design rights expire after a few years."],
  ["Modern Slavery Act 2018 (Cth) s 13(2)", "Slavery statements are due within half a year."],
  ["Administrative Review Tribunal Act 2024 (Cth) s 52", "Tribunal hearings are less formal than court."],
  ["Family Law Act 1975 (Cth) s 60CA", "Children come first in parenting disputes."],
  ["Family Law Act 1975 (Cth) s 79(2)", "Property settlements have to be fair."],
  ["Age Discrimination Act 2004 (Cth) s 18(1)", "Bosses cannot reject applicants because they are old."],
  ["Personal Property Securities Act 2009 (Cth) s 12(1)", "Security interests can take many forms."],
];

/** Right propositions set against a provision on another matter: from another Act, and from the same one. */
export function misplaced(supported) {
  const law = (citation) => citation.replace(/\s(?:sch|ss?|rr?)\s\d.*$/, "");
  const others = [];
  const same = [];
  supported.forEach(([, claim], i) => {
    const [citation] = supported[i];
    const elsewhere = supported[(i * 7 + 13) % supported.length];
    if (law(elsewhere[0]) !== law(citation)) others.push([elsewhere[0], claim]);
    const near = supported.find(([other], j) => j !== i && law(other) === law(citation) && other !== citation);
    if (near) same.push([near[0], claim]);
  });
  return { others, same };
}
