// A ninth set, written with its answers after the eighth was put right and before the site was run
// on it. It has layouts that the others do not. First run: 20 of 26 citations right, after one answer
// that was itself wrong was put right. Each answer is [citation, proposition].
export const LAYOUTS_LAST = [
  { text: `## Issue
Whether the supplier breached the consumer guarantees.

## Rule
* Goods must be of acceptable quality: *Competition and Consumer Act 2010* (Cth) sch 2 s 54(1).
* The test is whether a reasonable consumer would regard the goods as acceptable: s 54(2) of sch 2.
* A manufacturer may be liable to compensate the supplier: *Competition and Consumer Act 2010* (Cth) sch 2 s 274.

## Application
The phone failed within two weeks.`,
    want: [
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 54(1)", "Goods must be of acceptable quality"],
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 54(2)", "The test is whether a reasonable consumer would regard the goods as acceptable"],
      ["Competition and Consumer Act 2010 (Cth) sch 2 s 274", "A manufacturer may be liable to compensate the supplier"],
    ] },
  { text: `A company must keep written financial records (Corporations Act 2001 (Cth), section 286(1)). Records must be retained for 7 years: ibid s 286(2). A director must take all reasonable steps to comply (Corporations Act 2001 (Cth) s 344(1)).`,
    want: [
      ["Corporations Act 2001 (Cth) s 286(1)", "A company must keep written financial records"],
      ["Corporations Act 2001 (Cth) s 286(2)", "Records must be retained for 7 years"],
      ["Corporations Act 2001 (Cth) s 344(1)", "A director must take all reasonable steps to comply"],
    ] },
  { text: `Law | Section | Summary
--- | --- | ---
Fair Work Act 2009 (Cth) | s 385 | A dismissal is unfair if it was harsh, unjust or unreasonable
Fair Work Act 2009 (Cth) | s 394(2) | An application must be made within 21 days
Fair Work Act 2009 (Cth) | s 392(5) | Compensation is capped`,
    want: [
      ["Fair Work Act 2009 (Cth) s 385", "A dismissal is unfair if it was harsh, unjust or unreasonable"],
      ["Fair Work Act 2009 (Cth) s 394(2)", "An application must be made within 21 days"],
      ["Fair Work Act 2009 (Cth) s 392(5)", "Compensation is capped"],
    ] },
  { text: `The Commonwealth may make laws with respect to marriage.[^1] A marriage is the union of two people.[^2]

[^1]: Australian Constitution s 51(xxi).
[^2]: Marriage Act 1961 (Cth) s 5(1) (definition of 'marriage').`,
    want: [
      ["Australian Constitution s 51(xxi)", "The Commonwealth may make laws with respect to marriage"],
      ["Marriage Act 1961 (Cth) s 5(1) (definition of ‘marriage’)", "A marriage is the union of two people"],
    ] },
  { text: `According to section 29 of the Copyright Act 1968 (Cth), publication requires supply of copies to the public. In contrast, section 36(1) of that Act deals with infringement by doing acts comprised in the copyright. The High Court considered authorisation in Roadshow Films Pty Ltd v iiNet Ltd (2012) 248 CLR 42; [2012] HCA 16.`,
    want: [
      ["Copyright Act 1968 (Cth) s 29", "publication requires supply of copies to the public"],
      ["Copyright Act 1968 (Cth) s 36(1)", "deals with infringement by doing acts comprised in the copyright"],
      ["Roadshow Films Pty Ltd v iiNet Ltd (2012) 248 CLR 42", "The High Court considered authorisation"],
    ] },
  { text: `1. 《1958年移民法》(Migration Act 1958 (Cth)) 第189(1)条：官员必须拘留非法非公民。
2. 《1958年移民法》(Migration Act 1958 (Cth)) 第196(1)条：拘留持续至被遣送或获得签证。
3. 判例：NZYQ v Minister for Immigration, Citizenship and Multicultural Affairs (2023) 280 CLR 137。`,
    want: [
      ["Migration Act 1958 (Cth) s 189(1)", "官员必须拘留非法非公民"],
      ["Migration Act 1958 (Cth) s 196(1)", "拘留持续至被遣送或获得签证"],
      ["NZYQ v Minister for Immigration, Citizenship and Multicultural Affairs (2023) 280 CLR 137", ""],
    ] },
  { text: `The offence carries a maximum of 10 years' imprisonment (Criminal Code Act 1995 (Cth) sch 1 s 474.17(1)) and applies to a carriage service. Under s 474.25A(1) of the Criminal Code (Cth), a further offence applies.`,
    want: [
      ["Criminal Code Act 1995 (Cth) sch 1 s 474.17(1)", "The offence carries a maximum of 10 years' imprisonment"],
      ["Criminal Code Act 1995 (Cth) sch 1 s 474.25A(1)", "a further offence applies"],
    ] },
  { text: `Dear Professor,
I rely on the following:
(a) Trade Marks Act 1995 (Cth), s 41 - a mark must be capable of distinguishing;
(b) Trade Marks Act 1995 (Cth), s 44(1) - a mark must be rejected if it is substantially identical to an earlier one;
(c) Cantarella Bros Pty Ltd v Modena Trading Pty Ltd (2014) 254 CLR 337, [71].
Regards`,
    want: [
      ["Trade Marks Act 1995 (Cth) s 41", "a mark must be capable of distinguishing"],
      ["Trade Marks Act 1995 (Cth) s 44(1)", "a mark must be rejected if it is substantially identical to an earlier one"],
      ["Cantarella Bros Pty Ltd v Modena Trading Pty Ltd (2014) 254 CLR 337, {page} [71]", ""],
    ] },
  { text: `Insider trading is prohibited by Corporations Act s 1043A(1). The prohibition covers Division 3 financial products. ASIC may seek a civil penalty under Corporations Act, s 1317E, and the court may order compensation under s 1317HA.`,
    want: [
      ["Corporations Act 2001 (Cth) s 1043A(1)", "Insider trading is prohibited"],
      ["Corporations Act 2001 (Cth) s 1317E", "ASIC may seek a civil penalty"],
      ["Corporations Act 2001 (Cth) s 1317HA", "the court may order compensation"],
    ] },
  { text: `Provision: Evidence Act 1995 (Cth) s 97(1)
Summary: tendency evidence needs notice and significant probative value

Provision: Evidence Act 1995 (Cth) s 101(2)
Summary: in criminal proceedings probative value must outweigh the danger of unfair prejudice`,
    want: [
      ["Evidence Act 1995 (Cth) s 97(1)", "tendency evidence needs notice and significant probative value"],
      ["Evidence Act 1995 (Cth) s 101(2)", "in criminal proceedings probative value must outweigh the danger of unfair prejudice"],
    ] },
];
