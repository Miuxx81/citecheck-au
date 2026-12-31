// A second set of claims, written after the rules in js/follow.js were fixed and before they
// were run on it, so it measures how the rules do on provisions they were not tuned on.
// The labels mean the same as in cases.mjs.
const IC = "Insurance Contracts Act 1984 (Cth)";
const LE = "Legislation Act 2003 (Cth)";
const GS = "A New Tax System (Goods and Services Tax) Act 1999 (Cth)";
const BA = "Bankruptcy Act 1966 (Cth)";
const MI = "Migration Act 1958 (Cth)";
const FW = "Fair Work Act 2009 (Cth)";
const CA = "Corporations Act 2001 (Cth)";
const EV = "Evidence Act 1995 (Cth)";
const CR = "Copyright Act 1968 (Cth)";
const TM = "Trade Marks Act 1995 (Cth)";
const FO = "Freedom of Information Act 1982 (Cth)";
const CL = "Climate Change Act 2022 (Cth)";
const AI = "Acts Interpretation Act 1901 (Cth)";
const EP = "Environment Protection and Biodiversity Conservation Act 1999 (Cth)";

export const UNSEEN = [
  ["supported", `${IC} s 13(1)`, "A contract of insurance is a contract based on the utmost good faith."],
  ["false", `${IC} s 13(1)`, "There is implied in a contract of insurance a provision requiring only the insured to act towards the insurer with the utmost good faith."],
  ["false", `${IC} s 14(1)`, "If reliance by a party to a contract of insurance on a provision of the contract would be to fail to act with the utmost good faith, the party may rely on the provision."],
  ["supported", `${IC} s 14(1)`, "If reliance by a party to a contract of insurance on a provision of the contract would be to fail to act with the utmost good faith, the party cannot rely on the provision."],
  ["supported", `${LE} s 38(1)`, "The Office of Parliamentary Counsel must arrange for a copy of each registered legislative instrument to be delivered to each House of the Parliament to be laid before each House within 6 sitting days of that House after the registration of the instrument."],
  ["false", `${LE} s 38(1)`, "The Office of Parliamentary Counsel must arrange for a copy of each registered legislative instrument to be laid before each House within 15 sitting days of that House after the registration of the instrument."],
  ["overstated", `${LE} s 42(1)`, "If notice of a motion to disallow a legislative instrument is given in a House of the Parliament within 15 sitting days, the instrument is repealed."],
  ["supported", `${GS} s 9-70`, "The amount of GST on a taxable supply is 10% of the value of the taxable supply."],
  ["false", `${GS} s 9-70`, "The amount of GST on a taxable supply is 10% of the price of the taxable supply."],
  ["overstated", `${GS} s 9-5`, "You make a taxable supply if you make the supply for consideration."],
  ["overstated", `${GS} s 9-5`, "You make a taxable supply if you are registered, or required to be registered."],
  ["false", `${GS} s 9-5`, "The supply is a taxable supply to the extent that it is GST-free or input taxed."],
  ["overstated", `${BA} s 149(1)`, "A bankrupt is discharged from bankruptcy at the end of the period of 3 years from the date the Official Receiver accepted the debtor's petition."],
  ["absent", `${BA} s 149(4)`, "A bankrupt is discharged at the end of the period of 3 years."],
  ["supported", `${MI} s 13(1)`, "A non-citizen in the migration zone who holds a visa that is in effect is a lawful non-citizen."],
  ["false", `${MI} s 13(1)`, "A non-citizen in the migration zone who holds a visa that is in effect is an unlawful non-citizen."],
  ["false", `${MI} s 189(1)`, "If an officer knows or reasonably suspects that a person in the migration zone is an unlawful non-citizen, the officer may detain the person."],
  ["overstated", `${MI} s 189(1)`, "If an officer knows or reasonably suspects that a person in the migration zone is an unlawful non-citizen, the officer must detain the person."],
  ["overstated", `${MI} s 501(3A)`, "The Minister must cancel a visa that has been granted to a person if the Minister is satisfied that the person does not pass the character test."],
  ["supported", `${FW} s 340(1)`, "A person must not take adverse action against another person because the other person has a workplace right."],
  ["false", `${FW} s 340(1)`, "A person must not take adverse action against another person unless the other person has a workplace right."],
  ["overstated", `${FW} s 87(1)`, "For each year of service with an employer, an employee is entitled to 4 weeks of paid annual leave."],
  ["false", `${FW} s 87(1)`, "For each year of service with an employer, a casual employee is entitled to 4 weeks of paid annual leave."],
  ["absent", `${FW} s 65(5)`, "The employer may refuse the request only on reasonable business grounds."],
  ["supported", `${CA} s 254T(1)`, "A company must not pay a dividend unless the company's assets exceed its liabilities immediately before the dividend is declared."],
  ["false", `${CA} s 254T(1)`, "A company may pay a dividend if the payment of the dividend is fair and reasonable to the company's shareholders as a whole."],
  ["supported", `${CA} s 203D(1)`, "A public company may by resolution remove a director from office despite anything in the company's constitution."],
  ["false", `${CA} s 203D(1)`, "A proprietary company may by resolution remove a director from office despite anything in the company's constitution."],
  ["supported", `${CA} s 124(1)`, "A company has the legal capacity and powers of an individual both in and outside this jurisdiction."],
  ["supported", `${EV} s 140(1)`, "In a civil proceeding, the court must find the case of a party proved if it is satisfied that the case has been proved on the balance of probabilities."],
  ["false", `${EV} s 140(1)`, "In a criminal proceeding, the court must find the case of a party proved if it is satisfied that the case has been proved on the balance of probabilities."],
  ["false", `${EV} s 141(1)`, "In a criminal proceeding, the court is to find the case of the prosecution proved unless it is satisfied that it has been proved beyond reasonable doubt."],
  ["overstated", `${EV} s 12`, "Every person is competent to give evidence."],
  ["supported", `${CR} s 41A`, "A fair dealing with an artistic work does not constitute an infringement of the copyright in the work if it is for the purpose of parody or satire."],
  ["false", `${CR} s 41A`, "A fair dealing with an artistic work does not constitute an infringement of the copyright in the work if it is for the purpose of criticism or review."],
  ["overstated", `${CR} s 195AN(1)`, "If the author of a work dies, the author's moral rights in respect of the work may be exercised and enforced by his or her legal personal representative."],
  ["overstated", `${TM} s 43`, "An application for the registration of a trade mark must be rejected if the use of the trade mark would be likely to deceive or cause confusion."],
  ["false", `${TM} s 92(4)(b)`, "The ground is that the trade mark has remained registered for a continuous period of 5 years ending one month before the day on which the non-use application is filed."],
  ["supported", `${FO} s 47F(1)`, "A document is conditionally exempt if its disclosure under this Act would involve the unreasonable disclosure of personal information about any person."],
  ["overstated", `${FO} s 47F(1)`, "A document is conditionally exempt if its disclosure under this Act would involve the disclosure of personal information about any person."],
  ["false", `${FO} s 11A(5)`, "The agency must give the person access to the document if it is conditionally exempt unless access to the document would, on balance, be in the public interest."],
  ["supported", `${CL} s 15(1)`, "The Climate Change Authority must, if requested to do so by the Minister, advise the Minister on the greenhouse gas emissions reduction targets that the Climate Change Authority considers should be included in a new nationally determined contribution."],
  ["overstated", `${CL} s 15(1)`, "The Climate Change Authority must advise the Minister on the greenhouse gas emissions reduction targets that the Climate Change Authority considers should be included in a new nationally determined contribution."],
  ["supported", `${AI} s 23(b)`, "Words in the singular number include the plural."],
  ["false", `${AI} s 33(2A)`, "Where an Act provides that a person may do a particular act, the act must be done by the person."],
  ["supported", `${EP} s 75(5)`, "The Minister must make the decisions within 20 business days after the Minister receives the referral of the proposal to take the action."],
  ["false", `${EP} s 75(5)`, "The Minister must make the decisions within 10 business days after the Minister receives the referral of the proposal to take the action."],
  ["false", `${EP} s 75(5)`, "The Minister must receive the referral of the proposal within 20 business days after the Minister makes the decisions."],
];
