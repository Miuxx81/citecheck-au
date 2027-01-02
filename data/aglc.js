// Abbreviations and names used in citations. Data only, so a line can be added without touching
// the rules. Compiled from general knowledge of Australian legal publishing, not copied from AGLC4.

const lines = (text) => text.trim().split("\n").map((line) => line.trim()).filter(Boolean);

// code | AustLII folder | first year the court gave its own neutral citations (r 2.3.1) | country, when not Australia
export const COURTS = Object.fromEntries(lines(`
  HCA|cth|1998
  HCASL|cth|2008
  HCATrans||2003
  FCA|cth|1999
  FCAFC|cth|2002
  FamCA|cth|1998
  FamCAFC|cth|2008
  FCCA|cth|2013
  FMCA|cth|
  FMCAfam|cth|
  FedCFamC1A|cth|2021
  FedCFamC1F|cth|2021
  FedCFamC2F|cth|2021
  FedCFamC2G|cth|2021
  AATA|cth|
  ARTA|cth|2024
  FWC|cth|
  FWCFB|cth|
  FWA||
  FWAFB||
  ACompT|cth|
  ACTSC|act|1998
  ACTCA|act|2002
  ACAT|act|
  NSWSC|nsw|1999
  NSWCA|nsw|1999
  NSWCCA|nsw|1999
  NSWLEC|nsw|
  NSWDC|nsw|
  NSWLC|nsw|
  NSWCATAD||
  NSWCATAP||
  NSWCATCD||
  NSWCATOD||
  NTSC|nt|1999
  NTCA|nt|2000
  NTCCA|nt|2000
  QSC|qld|1998
  QCA|qld|1998
  QDC|qld|
  QCAT|qld|
  QCATA|qld|
  QLC||
  QPEC|qld|
  SASC|sa|1999
  SASCFC|sa|2010
  SASCA|sa|
  SADC|sa|
  SACAT|sa|
  TASSC|tas|1999
  TASCCA|tas|2010
  TASFC|tas|2010
  VSC|vic|1998
  VSCA|vic|1998
  VCC|vic|
  VCAT|vic|
  WASC|wa|1999
  WASCA|wa|1999
  WADC|wa|
  WASAT|wa|
  UKSC|||UK
  UKHL|||UK
  UKPC|||UK
  EWCA Civ|||UK
  EWCA Crim|||UK
  EWHC|||UK
  CSIH|||UK
  CSOH|||UK
  NICA|||UK
  NZSC|||NZ
  NZCA|||NZ
  NZHC|||NZ
  SGCA|||Singapore
  SGHC|||Singapore
  HKCFA|||Hong Kong
  HKCA|||Hong Kong
  HKCFI|||Hong Kong
  SCC|||Canada
`).map((line) => { const [code, path, from, country] = line.split("|"); return [code, { path, from: Number(from) || null, country: country || null }]; }));

// abbreviation | kind | country | full name. kind: v = numbered by volume, so the year takes
// round brackets (r 2.2.1); a = authorised report (r 2.2.2).
export const SERIES = Object.fromEntries(lines(`
  CLR|va||Commonwealth Law Reports
  FCR|va||Federal Court Reports
  NSWLR|a||New South Wales Law Reports
  VR|a||Victorian Reports
  VLR|a||Victorian Law Reports
  Qd R|a||Queensland Reports
  St R Qd|a||State Reports Queensland
  SASR|a||South Australian State Reports
  WAR|a||Western Australian Reports
  Tas R|a||Tasmanian Reports
  NTLR|a||Northern Territory Law Reports
  ACTLR|a||Australian Capital Territory Law Reports
  SR (NSW)|a||State Reports New South Wales
  ALR|v||Australian Law Reports
  ALJR|v||Australian Law Journal Reports
  FLR|v||Federal Law Reports
  Fam LR|v||Family Law Reports
  ACSR|v||Australian Corporations and Securities Reports
  ACLR|v||Australian Company Law Reports
  ACLC|||Australian Company Law Cases
  IPR|v||Intellectual Property Reports
  A Crim R|v||Australian Criminal Reports
  ALD|v||Administrative Law Decisions
  AAR|v||Administrative Appeals Reports
  ATR|v||Australian Tax Reports
  ATC|||Australian Tax Cases
  ATPR|||Australian Trade Practices Reports
  IR|v||Industrial Reports
  LGERA|v||Local Government and Environmental Reports of Australia
  LGRA|v||Local Government Reports of Australia
  MVR|v||Motor Vehicle Reports
  BPR|v||Butterworths Property Reports
  AC|a|UK|Appeal Cases
  QB|a|UK|Queen's Bench
  KB|a|UK|King's Bench
  Ch|a|UK|Chancery
  Fam|a|UK|Family
  App Cas|va|UK|Law Reports Appeal Cases
  QBD|va|UK|Queen's Bench Division
  Ch D|va|UK|Chancery Division
  WLR||UK|Weekly Law Reports
  All ER||UK|All England Law Reports
  ER|v|UK|English Reports
  St Tr|v|UK|State Trials
  Lloyd's Rep||UK|Lloyd's Law Reports
  Cr App R|v|UK|Criminal Appeal Reports
  BCLC||UK|Butterworths Company Law Cases
  FSR||UK|Fleet Street Reports
  RPC||UK|Reports of Patent Cases
  NZLR|a|NZ|New Zealand Law Reports
  SCR|a|Canada|Supreme Court Reports
  DLR|v|Canada|Dominion Law Reports
  HKLRD|a|Hong Kong|Hong Kong Law Reports and Digest
  HKCFAR|va|Hong Kong|Hong Kong Court of Final Appeal Reports
  HKC||Hong Kong|Hong Kong Cases
  SLR|a|Singapore|Singapore Law Reports
  SLR(R)|a|Singapore|Singapore Law Reports (Reissue)
  MLJ||Malaysia|Malayan Law Journal
`).map((line) => { const [abbreviation, kind, country, name] = line.split("|"); return [abbreviation, { byVolume: kind.includes("v"), authorised: kind.includes("a"), country: country || null, name }]; }));

// United States reports put the year last, in round brackets with the court (r 25.1).
export const US_SERIES = ["US", "S Ct", "L Ed", "L Ed 2d", "F", "F 2d", "F 3d", "F 4th", "F Supp", "F Supp 2d", "F Supp 3d", "A", "A 2d", "A 3d", "NE", "NE 2d", "NE 3d", "NW", "NW 2d", "P", "P 2d", "P 3d", "SE", "SE 2d", "So", "So 2d", "So 3d", "SW", "SW 2d", "SW 3d", "NY 2d", "Cal Rptr"];

// Journals are cited in full (r 5.5). full title | abbreviations people write. An abbreviation
// that stands for two journals is listed under both, and the writer is asked which.
export const JOURNALS = lines(`
  Adelaide Law Review|Adel LR;Adel L Rev;Adelaide L Rev
  Alternative Law Journal|Alt LJ;AltLJ;Alternative LJ
  American Journal of Comparative Law|AJCL;Am J Comp L
  American Journal of International Law|AJIL;Am J Int'l L;Am J Intl L
  Australian Bar Review|Aust Bar Rev;ABR
  Australian Business Law Review|ABLR;Aust Bus L Rev
  Australian Intellectual Property Journal|AIPJ
  Australian Journal of Administrative Law|AJAL;AJ Admin L
  Australian Journal of Corporate Law|AJCL;Aust J Corp L
  Australian Journal of Family Law|AJFL
  Australian Journal of Human Rights|AJHR
  Australian Journal of Labour Law|AJLL
  Australian Law Journal|ALJ;Aust LJ;Aust Law J
  Australian Tax Forum|ATF
  Australian Tax Review|AT Rev;Aust Tax Rev
  Australian Year Book of International Law|AYBIL;Aust YBIL
  Bond Law Review|Bond LR;Bond L Rev
  California Law Review|Cal L Rev;Calif L Rev;CLR
  Cambridge Law Journal|CLJ;Camb LJ
  Columbia Law Review|Colum L Rev;Columbia L Rev
  Company and Securities Law Journal|C&SLJ;CSLJ;C & SLJ
  Criminal Law Journal|Crim LJ
  Criminal Law Review|Crim LR;Crim L Rev
  Deakin Law Review|Deakin LR;Deakin L Rev
  Environmental and Planning Law Journal|EPLJ
  European Intellectual Property Review|EIPR
  European Journal of International Law|EJIL;Eur J Int'l L
  Federal Law Review|Fed L Rev;Fed LR;FL Rev;FLR
  Flinders Law Journal|Flinders LJ
  Griffith Law Review|Griffith LR;Griffith L Rev;GLR
  Harvard Law Review|Harv L Rev;HLR;Harvard L Rev
  Hong Kong Law Journal|HKLJ
  Insolvency Law Journal|Insolv LJ
  International and Comparative Law Quarterly|ICLQ;Int'l & Comp LQ
  James Cook University Law Review|JCULR;JCU L Rev
  Journal of Contract Law|JCL
  Journal of Equity|J Eq
  Journal of Law and Medicine|JLM;J Law Med
  Law Quarterly Review|LQR;Law Q Rev
  Macquarie Law Journal|Macq LJ;Macquarie LJ
  Melbourne Journal of International Law|MJIL;Melb J Int'l L;Melb JIL
  Melbourne University Law Review|MULR;Melb U L Rev;Melb UL Rev;Melb Univ Law Rev
  Modern Law Review|MLR;Mod L Rev
  Monash University Law Review|Monash LR;Mon LR;MonULR;Monash U L Rev;Monash UL Rev
  Newcastle Law Review|Newc LR;Newcastle L Rev
  Oxford Journal of Legal Studies|OJLS
  Public Law|PL
  Public Law Review|PLR;Pub L Rev
  QUT Law Review|QUTLR;QUT L Rev
  Southern Cross University Law Review|SCULR
  Stanford Law Review|Stan L Rev;Stanford L Rev
  Sydney Law Review|Syd LR;Syd L Rev;Sydney L Rev;SydLR;SLR
  Torts Law Journal|Torts LJ
  University of New South Wales Law Journal|UNSWLJ;UNSW LJ;UNSW Law Journal;UNSW L J
  University of Queensland Law Journal|UQLJ;UQ LJ;UQ Law Journal;U Qld LJ
  University of Tasmania Law Review|U Tas LR;UTasLR;U Tas L Rev
  University of Western Australia Law Review|UWALR;UWA L Rev;UWA Law Review
  Yale Law Journal|Yale LJ;YLJ
`).map((line) => { const [name, short] = line.split("|"); return { name, short: short.split(";") }; });

// Newspapers and where each is based, for r 7.11.1.
export const NEWSPAPERS = Object.fromEntries(lines(`
  The Age|Melbourne
  Herald Sun|Melbourne
  The Sydney Morning Herald|Sydney
  The Daily Telegraph|Sydney
  The Australian|Sydney
  Australian Financial Review|Sydney
  The Australian Financial Review|Sydney
  The Courier-Mail|Brisbane
  The Advertiser|Adelaide
  The West Australian|Perth
  The Canberra Times|Canberra
  The Mercury|Hobart
  Northern Territory News|Darwin
  The Guardian|
  The Saturday Paper|Melbourne
  The New York Times|New York
  The Washington Post|Washington DC
  The Wall Street Journal|New York
  The Times|London
  Financial Times|London
  South China Morning Post|Hong Kong
  The Conversation|
  ABC News|
  BBC News|
`).map((line) => line.split("|")));

// Short names people use for them.
export const NEWSPAPER_SHORT = { SMH: "The Sydney Morning Herald", AFR: "Australian Financial Review", NYT: "The New York Times", WSJ: "The Wall Street Journal", SCMP: "South China Morning Post", FT: "Financial Times" };

export const TREATY_SERIES = ["UNTS", "LNTS", "ATS", "ATNIF", "CTS", "ConTS", "CETS", "ETS", "PITS", "UKTS", "UTS", "UST", "OJ", "ILM", "NZTS", "BTS", "TIAS"];

// Places that mark foreign legislation after its year, and how people write them (chs 15–26).
export const COUNTRIES = {
  UK: ["uk", "united kingdom", "gb", "great britain"], Imp: ["imp", "imperial"], NI: ["ni", "northern ireland"], Scot: ["scot", "scotland"], NZ: ["nz", "new zealand"], US: ["us", "usa", "united states", "united states of america"],
  "Hong Kong": ["hong kong", "hk", "hksar"], Singapore: ["singapore", "sg", "sing"], Canada: ["canada", "can"], China: ["china", "prc"], "South Africa": ["south africa", "sa rep"], India: ["india"], Ireland: ["ireland", "irl"], Malaysia: ["malaysia"],
};
// The rule that covers each place.
export const COUNTRY_RULE = { UK: "24", Imp: "24", NI: "24", Scot: "24", NZ: "21", US: "25", "Hong Kong": "19", Singapore: "22", Canada: "15", China: "16", "South Africa": "23", Malaysia: "20" };

// Codes that are schedules to an Act, and so are cited through it (rr 3.1.4, 3.1.7).
export const CODES = { "Australian Consumer Law": "Competition and Consumer Act 2010 (Cth) sch 2", "Criminal Code": "Criminal Code Act 1995 (Cth) sch 1" };

export const SOCIAL = { "twitter.com": "Twitter", "x.com": "X", "facebook.com": "Facebook", "instagram.com": "Instagram", "youtube.com": "YouTube", "youtu.be": "YouTube", "tiktok.com": "TikTok", "linkedin.com": "LinkedIn", "reddit.com": "Reddit", "bsky.app": "Bluesky", "threads.net": "Threads", "weibo.com": "Weibo" };
