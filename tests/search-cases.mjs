// What people type, and the Act they mean. Written before the search was run on them, 2 January 2027.
export const TYPED = [
  // Misspelt
  ["Privcy Act 1988", "Privacy Act 1988"], ["Privacy Act 1998", "Privacy Act 1988"], ["privacy act", "Privacy Act 1988"], ["Competiton and Consumer Act 2010", "Competition and Consumer Act 2010"],
  ["Compettition & Consumer Act", "Competition and Consumer Act 2010"], ["Corporatons Act 2001", "Corporations Act 2001"], ["Corporation Act 2001", "Corporations Act 2001"], ["Copywrite Act 1968", "Copyright Act 1968"],
  ["Evidance Act 1995", "Evidence Act 1995"], ["Migraton Act 1958", "Migration Act 1958"], ["Judicary Act 1903", "Judiciary Act 1903"], ["Fare Work Act 2009", "Fair Work Act 2009"],
  ["Bankrupcy Act 1966", "Bankruptcy Act 1966"], ["Insurence Contracts Act 1984", "Insurance Contracts Act 1984"], ["Extredition Act 1988", "Extradition Act 1988"], ["Enviroment Protection and Biodiversity Conservation Act 1999", "Environment Protection and Biodiversity Conservation Act 1999"],
  ["Telecomunications (Interception and Access) Act 1979", "Telecommunications (Interception and Access) Act 1979"], ["Supperannuation Industry (Supervision) Act 1993", "Superannuation Industry (Supervision) Act 1993"], ["Racial Discrimintaion Act 1975", "Racial Discrimination Act 1975"], ["Native Tittle Act 1993", "Native Title Act 1993"],
  // Short, unfinished or out of order
  ["CCA", "Competition and Consumer Act 2010"], ["ITAA97", "Income Tax Assessment Act 1997"], ["ITAA 1936", "Income Tax Assessment Act 1936"], ["EPBC Act", "Environment Protection and Biodiversity Conservation Act 1999"],
  ["FOI Act", "Freedom of Information Act 1982"], ["ADJR Act", "Administrative Decisions (Judicial Review) Act 1977"], ["GST Act", "A New Tax System (Goods and Services Tax) Act 1999"], ["ASIC Act", "Australian Securities and Investments Commission Act 2001"],
  ["PPSA", "Personal Property Securities Act 2009"], ["AML/CTF Act", "Anti-Money Laundering and Counter-Terrorism Financing Act 2006"], ["SOCI Act", "Security of Critical Infrastructure Act 2018"], ["RDA 1975", "Racial Discrimination Act 1975"],
  ["DDA", "Disability Discrimination Act 1992"], ["SIS Act", "Superannuation Industry (Supervision) Act 1993"], ["TIA Act", "Telecommunications (Interception and Access) Act 1979"], ["NCCP Act", "National Consumer Credit Protection Act 2009"],
  ["ACL", "Competition and Consumer Act 2010"], ["Corps Act", "Corporations Act 2001"], ["FW Act", "Fair Work Act 2009"], ["AHRC Act", "Australian Human Rights Commission Act 1986"],
  ["corporations", "Corporations Act 2001"], ["fair wo", "Fair Work Act 2009"], ["comp and cons", "Competition and Consumer Act 2010"], ["consumer and competition act", "Competition and Consumer Act 2010"],
  ["goods and services tax", "A New Tax System (Goods and Services Tax) Act 1999"], ["judicial review act", "Administrative Decisions (Judicial Review) Act 1977"], ["trademarks act", "Trade Marks Act 1995"], ["sex discrim", "Sex Discrimination Act 1984"],
  ["biodiversity conservation", "Environment Protection and Biodiversity Conservation Act 1999"], ["modern slav", "Modern Slavery Act 2018"], ["anti money laundering", "Anti-Money Laundering and Counter-Terrorism Financing Act 2006"], ["online safety", "Online Safety Act 2021"],
  ["personal property", "Personal Property Securities Act 2009"], ["income tax assessment act", "Income Tax Assessment Act 1997"], ["spam", "Spam Act 2003"], ["freedom info", "Freedom of Information Act 1982"],
  // No such Act: nothing should look like a sure answer
  ["Harry Potter", null], ["Quantum Banana Licensing Act 2011", null], ["zzzz", null], ["Smith v Jones", null],
];

// A second set, written after the first was put right and before the search was run on it.
// First run: 31 of 34 first in the list. The first set scored 52 of 56.
export const TYPED_LATER = [
  ["Trade Marks Act 1994", "Trade Marks Act 1995"], ["Desings Act 2003", "Designs Act 2003"], ["Patnets Act 1990", "Patents Act 1990"], ["Aged Care Act 2023", "Aged Care Act 2024"],
  ["Disabilty Discrimination Act", "Disability Discrimination Act 1992"], ["sex discrimation act 1984", "Sex Discrimination Act 1984"], ["Familly Law Act", "Family Law Act 1975"], ["Marrige Act 1961", "Marriage Act 1961"],
  ["National Greenhouse & Energy Reporting Act", "National Greenhouse and Energy Reporting Act 2007"], ["NGER Act", "National Greenhouse and Energy Reporting Act 2007"], ["Climate change act", "Climate Change Act 2022"], ["Acts Interpretaton Act 1901", "Acts Interpretation Act 1901"],
  ["Federal Court Act 1976", "Federal Court of Australia Act 1976"], ["FCA Act", "Federal Court of Australia Act 1976"], ["Crimnal Code Act 1995", "Criminal Code Act 1995"], ["crimes act 1914", "Crimes Act 1914"],
  ["Tax Administration Act 1953", "Taxation Administration Act 1953"], ["TAA 1953", "Taxation Administration Act 1953"], ["FBTAA", "Fringe Benefits Tax Assessment Act 1986"], ["Foreign Aquisitions and Takeovers Act 1975", "Foreign Acquisitions and Takeovers Act 1975"],
  ["Protected Disclosure Act", "Public Interest Disclosure Act 2013"], ["PID Act", "Public Interest Disclosure Act 2013"], ["Archives act", "Archives Act 1983"], ["Ombudsmen Act 1976", "Ombudsman Act 1976"],
  ["electoral act", "Commonwealth Electoral Act 1918"], ["Telecomunications Act 1997", "Telecommunications Act 1997"], ["Broadcasting Service Act 1992", "Broadcasting Services Act 1992"], ["Therapuetic Goods Act", "Therapeutic Goods Act 1989"],
  ["social security administration act", "Social Security (Administration) Act 1999"], ["Work Health Safety Act 2011", "Work Health and Safety Act 2011"], ["WHS Act", "Work Health and Safety Act 2011"],
  ["Crimes Act 1900", "Crimes Act 1914"], ["Autralian Citizenship Act 2007", "Australian Citizenship Act 2007"], ["nat cred code", "National Consumer Credit Protection Act 2009"], ["blockchain act", null],
];
