// Claims with a known answer, written from the provisions' text. The answer is what a
// careful reader would say, whatever this site finds.
//   supported  the provision says this
//   overstated it says something close, but the claim drops a condition or goes further
//   false      it does not say this, or says the opposite
//   absent     the provision does not exist
// The mistake that matters is calling an overstated or false claim "directly supported".
const FW = "Fair Work Act 2009 (Cth)";
const CA = "Corporations Act 2001 (Cth)";
const EV = "Evidence Act 1995 (Cth)";
const CR = "Copyright Act 1968 (Cth)";
const TM = "Trade Marks Act 1995 (Cth)";
const CC = "Climate Change Act 2022 (Cth)";
const FOI = "Freedom of Information Act 1982 (Cth)";
const TAX = "Income Tax Assessment Act 1997 (Cth)";
const AI = "Acts Interpretation Act 1901 (Cth)";
const RD = "Racial Discrimination Act 1975 (Cth)";
const PA = "Privacy Act 1988 (Cth)";
const CCA = "Competition and Consumer Act 2010 (Cth)";

export const CASES = [
  // Fair Work Act
  ["supported", `${FW} s 394(2)`, "An unfair dismissal application must be made within 21 days after the dismissal took effect."],
  ["false", `${FW} s 394(2)`, "An unfair dismissal application must be made within 14 days after the dismissal took effect."],
  ["false", `${FW} s 394(2)`, "The application must be made within 21 days after the dismissal took effect and the FWC cannot allow a further period."],
  ["supported", `${FW} s 385`, "A person has been unfairly dismissed if the FWC is satisfied that the dismissal was harsh, unjust or unreasonable and was not a case of genuine redundancy."],
  ["false", `${FW} s 383`, "The minimum employment period is one year if the employer is not a small business employer."],
  ["false", `${FW} s 383`, "The minimum employment period is 6 months if the employer is a small business employer."],
  ["supported", `${FW} s 383`, "The minimum employment period is one year if the employer is a small business employer."],
  ["supported", `${FW} s 62(1)`, "An employer must not request or require a full-time employee to work more than 38 hours in a week unless the additional hours are reasonable."],
  ["overstated", `${FW} s 62(1)`, "An employer must not request or require an employee to work more than 38 hours in a week."],
  ["false", `${FW} s 62(1)`, "An employee must not request more than 38 hours in a week unless the additional hours are reasonable."],
  ["absent", `${FW} s 1200`, "An employer must give notice."],
  // Corporations Act
  ["supported", `${CA} s 181(1)`, "A director of a corporation must exercise their powers in good faith in the best interests of the corporation and for a proper purpose."],
  ["false", `${CA} s 181(1)`, "A director of a corporation must exercise their powers in good faith in the best interests of the shareholders."],
  ["false", `${CA} s 181(1)`, "A director of a corporation must exercise their powers in good faith in the best interests of the director."],
  ["supported", `${CA} s 249D(1)`, "The directors of a company must call a general meeting on the request of members with at least 5% of the votes that may be cast at the general meeting."],
  ["false", `${CA} s 249D(1)`, "The directors of a company must call a general meeting on the request of at least 100 members."],
  ["false", `${CA} s 249D(1)`, "The directors of a company must call a general meeting on the request of members with at least 10% of the votes that may be cast."],
  ["false", `${CA} s 249D(1)`, "The members of a company must call a general meeting on the request of directors with at least 5% of the votes."],
  ["supported", `${CA} s 201A(2)`, "A public company must have at least 3 directors."],
  ["false", `${CA} s 201A`, "A proprietary company must have at least 3 directors."],
  ["false", `${CA} s 201A`, "A public company must have at least 1 director."],
  ["supported", `${CA} s 180(1)`, "A director of a corporation must exercise their powers with the degree of care and diligence that a reasonable person would exercise."],
  ["overstated", `${CA} s 180(1)`, "A director of a corporation must exercise their powers with the highest degree of care and diligence."],
  // Acts Interpretation Act
  ["supported", `${AI} s 15AA`, "In interpreting a provision of an Act, the interpretation that would best achieve the purpose or object of the Act is to be preferred to each other interpretation."],
  ["false", `${AI} s 15AA`, "In interpreting a provision of an Act, the interpretation that would best achieve the ordinary meaning of the Act is to be preferred."],
  ["supported", `${AI} s 15AB(1)`, "Consideration may be given to material not forming part of the Act to determine the meaning of a provision that is ambiguous or obscure."],
  ["false", `${AI} s 15AB(1)`, "Consideration must be given to material not forming part of the Act when the provision is ambiguous or obscure."],
  // Evidence Act
  ["supported", `${EV} s 55(1)`, "Evidence is relevant if it “could rationally affect (directly or indirectly) the assessment of the probability of the existence of a fact in issue in the proceeding”."],
  ["false", `${EV} s 55(1)`, "Evidence is relevant if it “would substantially affect the assessment of the probability of the existence of a fact in issue”."],
  ["supported", `${EV} s 138(1)`, "Evidence obtained in contravention of an Australian law is not to be admitted unless the desirability of admitting the evidence outweighs the undesirability of admitting it."],
  ["false", `${EV} s 138(1)`, "Evidence obtained in contravention of an Australian law is to be admitted unless the undesirability of admitting the evidence outweighs the desirability of admitting it."],
  ["false", `${EV} s 138(1)`, "Evidence obtained in contravention of an Australian law is not to be admitted unless the undesirability of admitting the evidence outweighs the desirability of admitting it."],
  ["overstated", `${EV} s 138(1)`, "Evidence obtained in contravention of an Australian law is not to be admitted."],
  ["supported", `${EV} s 59(1)`, "Evidence of a previous representation made by a person is not admissible to prove the existence of a fact that the person intended to assert by the representation."],
  // Copyright Act
  ["supported", `${CR} s 40(1)`, "A fair dealing with a literary work for the purpose of research or study does not constitute an infringement of the copyright in the work."],
  ["false", `${CR} s 40(1)`, "A fair dealing with a literary work for the purpose of research or study does constitute an infringement of the copyright in the work."],
  ["false", `${CR} s 40(1)`, "A dealing with a literary work for the purpose of commercial research does not constitute an infringement of the copyright in the work."],
  ["false", `${CR} s 33(2)`, "Copyright continues until 50 years after the calendar year in which the author of the work died."],
  ["supported", `${CR} s 36(1)`, "The copyright in a literary work is infringed by a person who, not being the owner of the copyright and without the licence of the owner, does in Australia any act comprised in the copyright."],
  ["false", `${CR} s 36(1)`, "The copyright in a literary work is infringed by a person who, with the licence of the owner of the copyright, does in Australia any act comprised in the copyright."],
  // Trade Marks Act
  ["supported", `${TM} s 120(1)`, "A person infringes a registered trade mark if the person uses as a trade mark a sign that is substantially identical with, or deceptively similar to, the trade mark in relation to goods or services in respect of which the trade mark is registered."],
  ["overstated", `${TM} s 120(1)`, "A person infringes a registered trade mark if the person uses a sign that is deceptively similar to the trade mark in relation to any goods or services."],
  ["false", `${TM} s 120(1)`, "A person infringes a registered trade mark only if the person uses a sign that is identical with the trade mark."],
  ["supported", `${TM} s 17`, "A trade mark is a sign used, or intended to be used, to distinguish goods or services."],
  // Climate Change Act
  ["supported", `${CC} s 10(1)`, "Australia's target is reducing net greenhouse gas emissions to 43% below 2005 levels by 2030."],
  ["supported", `${CC} s 10(1)(b)`, "Australia's target is reducing net greenhouse gas emissions to zero by 2050."],
  ["false", `${CC} s 10(1)`, "Australia's target is reducing net greenhouse gas emissions to 50% below 2005 levels by 2030."],
  ["false", `${CC} s 10(1)`, "Australia's target is reducing net greenhouse gas emissions to 43% below 1990 levels by 2030."],
  ["false", `${CC} s 10(1)`, "Australia's target is reducing net greenhouse gas emissions to zero by 2030."],
  ["false", `${CC} s 10(1)`, "Australia's target is reducing net greenhouse gas emissions to 43% below 2005 levels by 2050."],
  ["supported", `${CC} s 12(1)`, "Within 6 months after the end of each financial year, the Minister must prepare a statement that relates to climate change policy."],
  ["false", `${CC} s 12(1)`, "Within 3 months after the end of each financial year, the Minister must prepare a statement that relates to climate change policy."],
  ["false", `${CC} s 12(1)`, "Within 6 months after the end of each financial year, the Climate Change Authority must prepare a statement that relates to climate change policy."],
  // Freedom of Information Act
  ["supported", `${FOI} s 11(1)`, "Subject to the Act, every person has a legally enforceable right to obtain access to a document of an agency, other than an exempt document."],
  ["overstated", `${FOI} s 11(1)`, "Every person has a legally enforceable right to obtain access to every document of an agency."],
  ["supported", `${FOI} s 15(5)(b)`, "The agency must take all reasonable steps to enable the applicant to be notified of a decision on the request not later than 30 days after the day on which the request is received."],
  ["false", `${FOI} s 15(5)`, "The agency must take all reasonable steps to enable the applicant to be notified of a decision on the request not later than 14 days after the day on which the request is received."],
  ["false", `${FOI} s 15(5)`, "The agency must take all reasonable steps to enable the applicant to be notified that the request has been received not later than 30 days after the day on which the request is received."],
  // Income Tax Assessment Act 1997
  ["supported", `${TAX} s 6-5(1)`, "Your assessable income includes income according to ordinary concepts, which is called ordinary income."],
  ["supported", `${TAX} s 8-1(1)`, "You can deduct from your assessable income any loss or outgoing to the extent that it is incurred in gaining or producing your assessable income."],
  ["false", `${TAX} s 8-1`, "You can deduct from your assessable income a loss or outgoing of a capital nature."],
  ["false", `${TAX} s 8-1`, "You can deduct a loss or outgoing to the extent that it is of a private or domestic nature."],
  // Racial Discrimination Act
  ["supported", `${RD} s 18C(1)`, "It is unlawful for a person to do an act, otherwise than in private, if the act is reasonably likely to offend, insult, humiliate or intimidate another person and is done because of the race of the other person."],
  ["false", `${RD} s 18C(1)`, "It is unlawful for a person to do an act in private if the act is reasonably likely to offend another person and is done because of the race of the other person."],
  ["overstated", `${RD} s 18C(1)`, "It is unlawful for a person to do an act that is reasonably likely to offend another person."],
  // Other instruments and numbering
  ["supported", "Criminal Code Act 1995 (Cth) sch 1 s 5.1(1)", "A fault element for a particular physical element may be intention, knowledge, recklessness or negligence."],
  ["supported", "Federal Court Rules 2011 (Cth) r 9.05(2)", "A person must not be added as an applicant without the person's consent."],
  ["false", "Federal Court Rules 2011 (Cth) r 9.05(2)", "A person may be added as an applicant without the person's consent."],
  ["supported", "National Greenhouse and Energy Reporting Act 2007 (Cth) s 19(1)", "A corporation registered under Division 3 of Part 2 must provide a report to the Regulator relating to the greenhouse gas emissions, energy production and energy consumption from the operation of facilities under the operational control of the corporation."],
  ["overstated", "Environment Protection and Biodiversity Conservation Act 1999 (Cth) s 18(1)", "A person must not take an action that affects any threatened species."],
  // Privacy, consumer and constitutional law
  ["supported", `${PA} s 26WK(2)`, "The entity must prepare a statement and give a copy of the statement to the Commissioner as soon as practicable after the entity becomes so aware."],
  ["false", `${PA} s 26WK(2)`, "The Commissioner must prepare a statement and give a copy of the statement to the entity as soon as practicable."],
  ["false", `${PA} s 26WK(2)`, "The entity must notify the Commissioner within 72 hours."],
  ["supported", `${PA} s 15`, "An APP entity must not do an act, or engage in a practice, that breaches an Australian Privacy Principle."],
  ["false", `${PA} s 15`, "An APP entity may do an act, or engage in a practice, that breaches an Australian Privacy Principle."],
  ["supported", `${CCA} sch 2 s 18(1)`, "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive or is likely to mislead or deceive."],
  ["false", `${CCA} s 18`, "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive."],
  ["absent", `${CCA} sch 2 s 999`, "A person must not engage in misleading conduct."],
  ["supported", "Constitution s 116", "The Commonwealth shall not make any law for establishing any religion."],
  ["false", "Constitution s 116", "The States shall not make any law for establishing any religion."],
  ["supported", "Constitution s 109", "When a law of a State is inconsistent with a law of the Commonwealth, the latter shall prevail."],
  ["false", "Constitution s 109", "When a law of a State is inconsistent with a law of the Commonwealth, the former shall prevail."],
  ["supported", "Constitution s 51(xxxi)", "The Parliament has power to make laws with respect to the acquisition of property on just terms."],
  ["false", "Constitution s 128", "A proposed law for the alteration of the Constitution must be approved by a majority of electors in every State."],
];

/** True when calling the claim "directly supported" would mislead someone. */
export const dangerous = (truth, code) => truth !== "supported" && code === "direct";
/** True when a real problem in the source was not found, or a true claim was called baseless. */
export const wrong = (truth, code) => (truth === "supported" && code === "no_basis") || (truth === "absent" && code !== "no_basis");
