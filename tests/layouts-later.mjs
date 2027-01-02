// An eighth set, written with its answers after the seventh was put right and before the site was
// run on it. First run: 34 of 36 citations right. Two answers that were themselves wrong, and a web
// page left out of them, were put right. Each answer is [citation, proposition].
export const LAYOUTS_LATER = [
  { text: `Great question! Here's a breakdown of the relevant law:

**1. Misleading conduct**
Section 18(1) of the Australian Consumer Law (Schedule 2 to the Competition and Consumer Act 2010 (Cth)) prohibits misleading or deceptive conduct in trade or commerce.

**2. Consumer guarantees**
Goods must be of acceptable quality under section 54 of the ACL.

**3. Remedies**
A court may award damages (ACL s 236(1)) or grant an injunction (ACL s 232(1)).

Let me know if you'd like more detail!`,
    want: [
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)", "prohibits misleading or deceptive conduct in trade or commerce"],
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 54", "Goods must be of acceptable quality"],
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 236(1)", "A court may award damages"],
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 232(1)", "grant an injunction"],
    ] },
  { text: `Footnotes
12. Patents Act 1990 (Cth) s 18(1)(a).
13. Ibid s 18(1)(b)(ii).
14. See Patents Act 1990 (Cth) ss 40(2)(a), 40(3); cf NV Philips Gloeilampenfabrieken v Mirabella International Pty Ltd (1995) 183 CLR 655, 663.
15. Patents Act 1990 (Cth) s 67; Designs Act 2003 (Cth) s 46(1).`,
    want: [
      ["Patents Act 1990 (Cth) s 18(1)(a)", ""],
      ["Ibid s 18(1)(b)(ii)", ""],
      ["Patents Act 1990 (Cth) ss 40(2)(a), (3)", ""],
      ["NV Philips Gloeilampenfabrieken v Mirabella International Pty Ltd (1995) 183 CLR 655, 663", ""],
      ["Patents Act 1990 (Cth) s 67", ""],
      ["Designs Act 2003 (Cth) s 46(1)", ""],
    ] },
  { text: `In Victoria the Wrongs Act 1958 (Vic) s 48(1) governs breach of duty, whereas Commonwealth officers are covered by the Civil Liability provisions of other Acts. The Safety, Rehabilitation and Compensation Act 1988 (Cth) s 14(1) makes Comcare liable to pay compensation for an injury.`,
    want: [
      ["Wrongs Act 1958 (Vic) s 48(1)", "In Victoria governs breach of duty, whereas Commonwealth officers are covered by the Civil Liability provisions of other Acts"],
      ["Safety, Rehabilitation and Compensation Act 1988 (Cth) s 14(1)", "makes Comcare liable to pay compensation for an injury"],
    ] },
  { text: `Authority\tProposition\tNotes
Bankruptcy Act 1966 (Cth) s 40(1)(g)\tA debtor commits an act of bankruptcy by failing to comply with a bankruptcy notice\tcheck threshold
Bankruptcy Act 1966 (Cth) s 43(1)\tThe Court may make a sequestration order on a creditor's petition\t
Bankruptcy Act 1966 (Cth) s 52(2)\tThe Court may dismiss the petition if the debtor is able to pay\tdiscretion`,
    want: [
      ["Bankruptcy Act 1966 (Cth) s 40(1)(g)", "A debtor commits an act of bankruptcy by failing to comply with a bankruptcy notice"],
      ["Bankruptcy Act 1966 (Cth) s 43(1)", "The Court may make a sequestration order on a creditor's petition"],
      ["Bankruptcy Act 1966 (Cth) s 52(2)", "The Court may dismiss the petition if the debtor is able to pay"],
    ] },
  { text: `The Personal Property Securities Act 2009 (Cth) ('PPSA') ranks competing interests. A perfected interest beats an unperfected one (PPSA s 55(3)). Between two perfected interests, the earlier priority time wins (PPSA s 55(4)–(5)). A purchase money security interest takes priority over both: PPSA s 62(1).`,
    want: [
      ["Personal Property Securities Act 2009 (Cth)", "ranks competing interests"],
      ["Personal Property Securities Act 2009 (Cth) s 55(3)", "A perfected interest beats an unperfected one"],
      ["Personal Property Securities Act 2009 (Cth) ss 55(4)–(5)", "Between two perfected interests, the earlier priority time wins"],
      ["Personal Property Securities Act 2009 (Cth) s 62(1)", "A purchase money security interest takes priority over both"],
    ] },
  { text: `问：企业能否未经同意发送商业短信？
答：原则上不能。Spam Act 2003 (Cth) s 16(1) 禁止发送未经请求的商业电子信息；s 17(1) 要求载明发送者信息；s 18(1) 要求提供退订功能。相关判例见 ACMA v Clarity1 Pty Ltd (2006) 150 FCR 494。`,
    want: [
      ["Spam Act 2003 (Cth) s 16(1)", "禁止发送未经请求的商业电子信息"],
      ["Spam Act 2003 (Cth) s 17(1)", "载明发送者信息"],
      ["Spam Act 2003 (Cth) s 18(1)", "提供退订功能"],
      ["ACMA v Clarity1 Pty Ltd (2006) 150 FCR 494", "相关判例"],
    ] },
  { text: `The FOI regime gives every person a legally enforceable right of access to documents of an agency (Freedom of Information Act 1982 (Cth), s 11(1)(a)), subject to exemptions such as Cabinet documents (s 34) and documents affecting national security (s 33). Decisions are due within 30 days (s 15(5)(b)).`,
    want: [
      ["Freedom of Information Act 1982 (Cth) s 11(1)(a)", "The FOI regime gives every person a legally enforceable right of access to documents of an agency"],
      ["Freedom of Information Act 1982 (Cth) s 34", "subject to exemptions such as Cabinet documents"],
      ["Freedom of Information Act 1982 (Cth) s 33", "documents affecting national security"],
      ["Freedom of Information Act 1982 (Cth) s 15(5)(b)", "Decisions are due within 30 days"],
    ] },
  { text: `1) climate change act 2022 (cth) s10(1)(a) - Australia's target is a 43% reduction by 2030
2) national greenhouse and energy reporting act 2007 (cth) s19 - a controlling corporation must report
3) environment protection and biodiversity conservation act 1999 (cth) s 18(1) - no action with a significant impact on a listed threatened species`,
    want: [
      ["Climate Change Act 2022 (Cth) s 10(1)(a)", "Australia's target is a 43% reduction by 2030"],
      ["National Greenhouse and Energy Reporting Act 2007 (Cth) s 19", "a controlling corporation must report"],
      ["Environment Protection and Biodiversity Conservation Act 1999 (Cth) s 18(1)", "no action with a significant impact on a listed threatened species"],
    ] },
  { text: `A trust is not defined in the Trusts legislation of the Commonwealth. However, s 995-1(1) of the Income Tax Assessment Act 1997 (Cth) defines 'trustee' by reference to the 1936 Act, and Income Tax Assessment Act 1936 (Cth) s 6(1) contains the inclusive definition. See also Taxation Administration Act 1953 (Cth) sch 1 s 284-75(1) (penalties for false statements).`,
    want: [
      ["Income Tax Assessment Act 1997 (Cth) s 995-1(1)", "defines 'trustee' by reference to the 1936 Act"],
      ["Income Tax Assessment Act 1936 (Cth) s 6(1)", "contains the inclusive definition"],
      ["Taxation Administration Act 1953 (Cth) sch 1 s 284-75(1)", "penalties for false statements"],
    ] },
  { text: `> "A person must not engage in conduct that infringes the Act." — Racial Discrimination Act 1975 (Cth), s 9(1)

Sources:
[1] https://www.legislation.gov.au/C2004A00274/latest/text
[2] Racial Discrimination Act 1975 (Cth) s 18C(1)
[3] Australian Human Rights Commission Act 1986 (Cth) s 46P`,
    want: [
      ["Racial Discrimination Act 1975 (Cth) s 9(1)", "\"A person must not engage in conduct that infringes the Act.\""],
      ["‘{page title}’, {website} (Web Page) <https://www.legislation.gov.au/C2004A00274/latest/text>", ""],
      ["Racial Discrimination Act 1975 (Cth) s 18C(1)", ""],
      ["Australian Human Rights Commission Act 1986 (Cth) s 46P", ""],
    ] },
];
