// A second set, written after the first was put right and before the extractor was run on it.
// First run: 18 of 26 right. One answer was wrong and was corrected: the signal “See also” stays. The first set scored 30 of 39.
export const PROSE_LATER = [
  { text: "Directors owe duties of care (Corporations Act 2001 (Cth) s 180), good faith (s 181 of the same Act) and proper use of position. ASIC v Healey (2011) 196 FCR 291 is the leading case.", want: [["Corporations Act 2001 (Cth) s 180", "Directors owe duties of care"], ["Corporations Act 2001 (Cth) s 181", "good faith"], ["ASIC v Healey (2011) 196 FCR 291", "is the leading case"]] },
  { text: "A trade mark is registered for 10 years: s 72 Trade Marks Act 1995 (Cth). Copyright lasts longer: Copyright Act 1968 (Cth) s 33.", want: [["Trade Marks Act 1995 (Cth) s 72", "A trade mark is registered for 10 years"], ["Copyright Act 1968 (Cth) s 33", "Copyright lasts longer"]] },
  { text: "It is unlawful to offend a person because of race (see Racial Discrimination Act 1975 (Cth) s 18C; see also Eatock v Bolt (2011) 197 FCR 261).", want: [["Racial Discrimination Act 1975 (Cth) s 18C", "It is unlawful to offend a person because of race"], ["See also Eatock v Bolt (2011) 197 FCR 261", "It is unlawful to offend a person because of race"]] },
  { text: "The Court in Re Wakim; Ex parte McNally (1999) 198 CLR 511 struck down cross-vesting.", want: [["Re Wakim; Ex parte McNally (1999) 198 CLR 511", "The Court struck down cross-vesting"]] },
  { text: "Migration decisions must be made under the Migration Act 1958 (Cth). The Minister may cancel a visa on character grounds. Migration Act 1958 (Cth) s 501(2).", want: [["Migration Act 1958 (Cth)", "Migration decisions must be made"], ["Migration Act 1958 (Cth) s 501(2)", "The Minister may cancel a visa on character grounds"]] },
  { text: "By reason of section 51(xx) of the Constitution and s 6 of the Evidence Act 1995 (Cth), the argument fails.", want: [["Constitution s 51(xx)", ""], ["Evidence Act 1995 (Cth) s 6", "the argument fails"]] },
  { text: "An employee is protected from unfair dismissal if the employee has completed the minimum employment period, Fair Work Act 2009 (Cth) s 382(a).", want: [["Fair Work Act 2009 (Cth) s 382(a)", "An employee is protected from unfair dismissal if the employee has completed the minimum employment period"]] },
  { text: "Scholars have said so. Megan Davis and Marcia Langton, ‘Constitutional Reform’ (2016) 2(1) Public Law Review 45, 47. The point is contested in the Native Title Act 1993 (Cth) pt 2.", want: [["Megan Davis and Marcia Langton, ‘Constitutional Reform’ (2016) 2(1) Public Law Review 45, 47", "Scholars have said so"], ["Native Title Act 1993 (Cth) pt 2", "The point is contested"]] },
];
export const UNTIDY_LATER = [
  ["A court may grant an injunction Competition and Consumer Act 2010 (Cth) s 80", "Competition and Consumer Act 2010 (Cth) s 80", "A court may grant an injunction"],
  ["corporations act 2001 (cth) s181(1)(a)", "Corporations Act 2001 (Cth) s 181(1)(a)", ""],
  ["s 51(xx) Constitution", "Constitution s 51(xx)", ""],
  ["ITAA97 s 6-5", "Income Tax Assessment Act 1997 (Cth) s 6-5", ""],
  ["Fair Work Act s 340", "Fair Work Act 2009 (Cth) s 340", ""],
  ["Migration Act 1958(Cth)s501(3A)", "Migration Act 1958 (Cth) s 501(3A)", ""],
  ["Bankrupcy Act 1966 (Cth) s 43", "Bankruptcy Act 1966 (Cth) s 43", ""],
  ["sections 180 to 183 of the corporations act 2001", "Corporations Act 2001 (Cth) ss 180–183", ""],
  ["Freedom of Information Act 1982 - s 11", "Freedom of Information Act 1982 (Cth) s 11", ""],
  ["FOI Act s 11(1)", "Freedom of Information Act 1982 (Cth) s 11(1)", ""],
  ["【Copyright Act 1968】（Cth），s 40", "Copyright Act 1968 (Cth) s 40", ""],
  ["As the Act says, personal information is broad. privacy act 1988 (cth) s 6(1)", "Privacy Act 1988 (Cth) s 6(1)", "As the Act says, personal information is broad"],
];
