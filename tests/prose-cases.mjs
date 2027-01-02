// Running text with citations in it, and citations typed untidily, with the right answers set down
// before the extractor was written, 3 January 2027. {text, want: [[citation, proposition]]}.
export const PROSE = [
  { text: "An entity must notify the Commissioner of an eligible data breach within 72 hours: Privacy Act 1988 (Cth) s 26WK(2). A person must not, in trade or commerce, engage in conduct that is misleading or deceptive (Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)). In Mabo v Queensland (No 2) (1992) 175 CLR 1, the High Court held that native title survived.",
    want: [["Privacy Act 1988 (Cth) s 26WK(2)", "An entity must notify the Commissioner of an eligible data breach within 72 hours"], ["Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive"], ["Mabo v Queensland (No 2) (1992) 175 CLR 1", "the High Court held that native title survived"]] },
  { text: "Under s 180(1) of the Corporations Act 2001 (Cth), a director must exercise their powers with care and diligence. This duty is not new.", want: [["Corporations Act 2001 (Cth) s 180(1)", "a director must exercise their powers with care and diligence"]] },
  { text: "Section 92 of the Constitution provides that trade among the States shall be absolutely free.", want: [["Constitution s 92", "trade among the States shall be absolutely free"]] },
  { text: "The Commissioner may seek a civil penalty (see Privacy Act 1988 (Cth) s 13G), and a court may order one: Regulatory Powers (Standard Provisions) Act 2014 (Cth) s 82(3).", want: [["Privacy Act 1988 (Cth) s 13G", "The Commissioner may seek a civil penalty"], ["Regulatory Powers (Standard Provisions) Act 2014 (Cth) s 82(3)", "a court may order one"]] },
  { text: "An entity must take reasonable steps to destroy the information. Privacy Act 1988 (Cth) s 20V(2).", want: [["Privacy Act 1988 (Cth) s 20V(2)", "An entity must take reasonable steps to destroy the information"]] },
  { text: "The implied freedom was recognised in Australian Capital Television Pty Ltd v Commonwealth (1992) 177 CLR 106 and refined in Lange v Australian Broadcasting Corporation (1997) 189 CLR 520, 567–8.", want: [["Australian Capital Television Pty Ltd v Commonwealth (1992) 177 CLR 106", "The implied freedom was recognised"], ["Lange v Australian Broadcasting Corporation (1997) 189 CLR 520, 567–8", "refined"]] },
  { text: "As Kirby J noted in Coleman v Power [2004] HCA 39, [228], words matter. The Retail Leases Act 2003 (Vic) s 52 goes further. So does the Evidence Act 1995 (Cth).", want: [["Coleman v Power [2004] HCA 39, [228]", "words matter"], ["Retail Leases Act 2003 (Vic) s 52", "goes further"], ["Evidence Act 1995 (Cth)", "So does"]] },
  { text: "Reform is overdue: Jane Citizen, ‘Costs in Context’ (2015) 38(2) Sydney Law Review 467, 471. Others disagree.", want: [["Jane Citizen, ‘Costs in Context’ (2015) 38(2) Sydney Law Review 467, 471", "Reform is overdue"]] },
  { text: "A patent lasts 20 years under section 67 of the Patents Act 1990 (Cth).", want: [["Patents Act 1990 (Cth) s 67", "A patent lasts 20 years"]] },
  { text: "Nothing in this paragraph is a citation. It only says that courts are careful.", want: [] },
  { text: "The regulator relied on the Privacy Act 1988 (Cth) ss 13 and 13G when it sued.", want: [["Privacy Act 1988 (Cth) ss 13, 13G", "The regulator relied on when it sued"]] },
  { text: "A lawyer who cites the Artificial Intelligence (Safety) Act 2024 (Cth) s 5 cites nothing.", want: [["Artificial Intelligence (Safety) Act 2024 (Cth) s 5", "A lawyer who cites cites nothing"]] },
];
// One citation, typed untidily or with words around it: [typed, AGLC4 form, what stood before it].
export const UNTIDY = [
  ["An entity must notify the Commissioner within 72 hours Privacy Act 1988 (Cth) s 26WK(2)", "Privacy Act 1988 (Cth) s 26WK(2)", "An entity must notify the Commissioner within 72 hours"],
  ["An entity must notify the Commissioner. Privacy Act 1988 (Cth) s 26WK(2)", "Privacy Act 1988 (Cth) s 26WK(2)", "An entity must notify the Commissioner"],
  ["privacy act 1988 cth s26wk(2)", "Privacy Act 1988 (Cth) s 26WK(2)", ""],
  ["s26WK(2) privacy act 1988", "Privacy Act 1988 (Cth) s 26WK(2)", ""],
  ["s 18 australian consumer law", "Competition and Consumer Act 2010 (Cth) sch 2 s 18", ""],
  ["CCA 2010 s18", "Competition and Consumer Act 2010 (Cth) s 18", ""],
  ["Fair Work Act2009(Cth)s.340", "Fair Work Act 2009 (Cth) s 340", ""],
  ["Privacy Act 1988（Cth）s 6（1）", "Privacy Act 1988 (Cth) s 6(1)", ""],
  ["《Privacy Act 1988》(Cth), section 6(1)", "Privacy Act 1988 (Cth) s 6(1)", ""],
  ["according to Corporations Act 2001 Cth section 180 (1)", "Corporations Act 2001 (Cth) s 180(1)", ""],
  ["PRIVACY ACT 1988 (CTH) S 6(1)", "Privacy Act 1988 (Cth) s 6(1)", ""],
  ["the Competition & Consumer Act, 2010 (Cth.), Schedule 2, Sec. 18(1)", "Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", ""],
  ["Privacy Act (1988) s 6", "Privacy Act 1988 (Cth) s 6", ""],
  ["Privacy Act s 6(1)", "Privacy Act 1988 (Cth) s 6(1)", ""],
  ["Privcy Act 1988 (Cth) s 6(1)", "Privacy Act 1988 (Cth) s 6(1)", ""],
  ["Evidence Act 1995 (Cth) s.138 (1)(a)", "Evidence Act 1995 (Cth) s 138(1)(a)", ""],
];
// These must not be matched by guesswork: the year is another, several Acts share the name, or there is no such Act.
export const NO_MATCH = ["Privacy Act 1998 (Cth) s 6", "Income Tax Assessment Act s 6-5", "Privacy Protection Act 1997 (Cth) s 12", "Crimes Act 1900 (NSW) s 18", "Artificial Intelligence (Safety) Act 2024 (Cth) s 5", "Digital Privacy Act 1988 (Cth) s 5", "Online Fair Work Act 2009 (Cth) s 3"];
