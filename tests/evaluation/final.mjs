// A third set, on Acts neither earlier set touches. It was written after the last rule change
// and run once, so its first result is the fair measure. The labels mean the same as in cases.mjs.
const FC = "Federal Court of Australia Act 1976 (Cth)";
const SD = "Sex Discrimination Act 1984 (Cth)";
const PA = "Patents Act 1990 (Cth)";
const NT = "Native Title Act 1993 (Cth)";
const AS = "Australian Securities and Investments Commission Act 2001 (Cth)";
const SP = "Spam Act 2003 (Cth)";
const DE = "Designs Act 2003 (Cth)";
const MS = "Modern Slavery Act 2018 (Cth)";
const AR = "Administrative Review Tribunal Act 2024 (Cth)";
const JU = "Judiciary Act 1903 (Cth)";
const FL = "Family Law Act 1975 (Cth)";
const AD = "Age Discrimination Act 2004 (Cth)";
const PS = "Public Service Act 1999 (Cth)";
const PP = "Personal Property Securities Act 2009 (Cth)";

export const FINAL = [
  ["supported", `${FC} s 37M(1)`, "The overarching purpose of the civil practice and procedure provisions is to facilitate the just resolution of disputes according to law and as quickly, inexpensively and efficiently as possible."],
  ["overstated", `${FC} s 37M(1)`, "The overarching purpose of the civil practice and procedure provisions is to facilitate the resolution of disputes as quickly as possible."],
  ["overstated", `${FC} s 33C(1)`, "A proceeding may be commenced by one or more persons as representing some or all of them where 7 or more persons have claims against the same person."],
  ["false", `${FC} s 33C(1)`, "A representative proceeding may be commenced where 5 or more persons have claims against the same person."],
  ["overstated", `${FC} s 23`, "The Court has power to make orders of such kinds, including interlocutory orders, as the Court thinks appropriate."],
  ["false", `${FC} s 23`, "The Court has power, in relation to matters in which it has no jurisdiction, to make orders of such kinds as the Court thinks appropriate."],
  ["overstated", `${FC} s 43(1)`, "The Court or a Judge has jurisdiction to award costs in all proceedings before the Court."],
  ["overstated", `${SD} s 28A(1)`, "A person sexually harasses another person if the person makes an unwelcome sexual advance to the person harassed."],
  ["supported", `${SD} s 28B(2)`, "It is unlawful for an employee to sexually harass a fellow employee."],
  ["false", `${SD} s 28B(2)`, "It is unlawful for an employer to sexually harass a fellow employee."],
  ["overstated", `${PA} s 18(1)`, "An invention is a patentable invention for the purposes of a standard patent if the invention is novel and involves an inventive step."],
  ["overstated", `${PA} s 18(1)`, "An invention is a patentable invention for the purposes of a standard patent if the invention is useful."],
  ["supported", `${PA} s 67`, "The term of a standard patent is 20 years from the date of the patent."],
  ["false", `${PA} s 67`, "The term of a standard patent is 20 years from the date of the grant."],
  ["false", `${PA} s 67`, "The term of an innovation patent is 20 years from the date of the patent."],
  ["false", `${PA} s 119(1)`, "A person may, without infringing a patent, do an act that exploits a product if immediately after the priority date of the relevant claim the person was exploiting the product in the patent area."],
  ["overstated", `${NT} s 223(1)`, "Native title means the communal, group or individual rights and interests of Aboriginal peoples or Torres Strait Islanders in relation to land or waters."],
  ["supported", `${NT} s 11(1)`, "Native title is not able to be extinguished contrary to the Native Title Act."],
  ["false", `${NT} s 11(1)`, "Native title is able to be extinguished contrary to this Act."],
  ["overstated", `${NT} s 11(1)`, "Native title is not able to be extinguished."],
  ["supported", `${AS} s 12DA(1)`, "A person must not, in trade or commerce, engage in conduct in relation to financial services that is misleading or deceptive."],
  ["overstated", `${AS} s 12DA(1)`, "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive."],
  ["overstated", `${AS} s 12DA(1)`, "A person must not engage in conduct in relation to financial services that is misleading or deceptive."],
  ["false", `${AS} s 19(2)`, "ASIC may, by oral notice given to the person, require the person to appear before a specified member or staff member for examination on oath."],
  ["overstated", `${AS} s 19(2)`, "ASIC may require the person to give to ASIC all assistance in connection with the investigation."],
  ["overstated", `${SP} s 16(1)`, "A person must not send, or cause to be sent, a commercial electronic message that has an Australian link."],
  ["overstated", `${SP} s 18(1)`, "A person must not send, or cause to be sent, a commercial electronic message that has an Australian link and is not a designated commercial electronic message."],
  ["supported", `${DE} s 46(1)`, "The term of registration of a design is 5 years from the filing date of the design application in which the design was first disclosed."],
  ["overstated", `${DE} s 46(1)`, "The term of registration of a design is 10 years from the filing date of the design application in which the design was first disclosed."],
  ["overstated", `${DE} s 15(1)`, "A design is a registrable design if the design is new."],
  ["false", `${DE} s 15(1)`, "A design is a registrable design if the design is new or distinctive when compared with the prior art base for the design as it existed before the priority date of the design."],
  ["supported", `${MS} s 5(1)`, "The Commonwealth is a reporting entity in relation to a reporting period."],
  ["overstated", `${MS} s 5(1)`, "An entity which has a consolidated revenue of at least $100 million for the reporting period is a reporting entity."],
  ["false", `${MS} s 5(1)`, "An entity which has a consolidated revenue of at least $50 million for the reporting period is a reporting entity."],
  ["supported", `${MS} s 13(2)`, "The reporting entity must ensure that the statement is given to the Minister within 6 months after the end of the reporting period for the entity."],
  ["false", `${MS} s 13(2)`, "The reporting entity must ensure that the statement is given to the Minister within 6 months after the start of the reporting period for the entity."],
  ["false", `${MS} s 13(2)`, "The Minister must ensure that the statement is approved by the principal governing body of the entity."],
  ["supported", `${AR} s 52`, "The Tribunal is not bound by the rules of evidence."],
  ["false", `${AR} s 52`, "The Tribunal is bound by the rules of evidence, but may inform itself on any matter in such manner as it considers appropriate."],
  ["supported", `${AR} s 9`, "The Tribunal must pursue the objective of providing an independent mechanism of review that is fair and just."],
  ["false", `${AR} s 18(1)`, "An application to the Tribunal for review of a decision must be made within 28 days."],
  ["overstated", `${JU} s 35A`, "In considering whether to grant an application for special leave to appeal, the High Court may have regard to any matters that it considers relevant."],
  ["false", `${JU} s 35A`, "In considering whether to grant an application for special leave to appeal, the High Court may have regard to whether the proceedings involve a question of law that is of public importance."],
  ["false", `${FL} s 48(2)`, "The divorce order shall be made if the court is satisfied that the parties separated and thereafter lived separately and apart for a continuous period of not more than 12 months."],
  ["overstated", `${FL} s 48(2)`, "The divorce order shall be made if the court is satisfied that the parties separated."],
  ["supported", `${FL} s 79(2)`, "The court must not make an order under this section unless it is satisfied that, in all the circumstances, it is just and equitable to make the order."],
  ["false", `${FL} s 79(2)`, "The court must make an order under this section unless it is satisfied that, in all the circumstances, it is just and equitable to make the order."],
  ["supported", `${FL} s 60CA`, "In deciding whether to make a particular parenting order in relation to a child, a court must regard the best interests of the child as the paramount consideration."],
  ["false", `${FL} s 60CA`, "In deciding whether to make a particular parenting order in relation to a child, a court must regard the best interests of the parents as the paramount consideration."],
  ["overstated", `${FL} s 60CA`, "A court must regard the best interests of the child as the paramount consideration."],
  ["supported", `${AD} s 18(1)`, "It is unlawful for an employer to discriminate against a person on the ground of the other person's age in determining who should be offered employment."],
  ["overstated", `${AD} s 18(1)`, "It is unlawful for an employer to discriminate against a person on the ground of the other person's age."],
  ["false", `${PS} s 29(1)`, "An Agency Head may at any time, without notice, terminate the employment of an APS employee in the Agency."],
  ["overstated", `${PS} s 29(1)`, "An Agency Head may at any time terminate the employment of an APS employee in the Agency."],
  ["overstated", `${PS} s 13(1)`, "An APS employee must behave honestly and with integrity."],
  ["supported", `${PP} s 12(1)`, "A security interest means an interest in personal property provided for by a transaction that, in substance, secures payment or performance of an obligation."],
  ["false", `${PP} s 12(1)`, "A security interest means an interest in real property provided for by a transaction that, in substance, secures payment or performance of an obligation."],
  ["overstated", `${PP} s 55(4)`, "Priority between 2 or more security interests in collateral is to be determined by the order in which the priority time for each security interest occurs."],
  ["absent", `${PA} s 18(9)`, "An invention must be useful."],
  ["absent", `${FC} s 37ZZ`, "The Court may make any order it thinks fit."],
];
