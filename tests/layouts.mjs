// A seventh set, in the layouts that AI assistants and word processors give. Written with its
// answers after the changes for tests/written-by-models.json and before the site was run on it.
// First run: 34 of 36 citations right, after one answer that was itself wrong was put right.
// Each answer is [citation, proposition].
export const LAYOUTS = [
  { text: `**Short answer:** Yes. An employer can be liable.

**Key provisions**

1. **Fair Work Act 2009 (Cth) s 340(1)** – A person must not take adverse action against another person because the other person has a workplace right.
2. **Fair Work Act 2009 (Cth) s 361** – The reason for action is presumed unless the employer proves otherwise.
3. **Sex Discrimination Act 1984 (Cth) s 47C(2)** – An employer must take reasonable and proportionate measures to eliminate unlawful conduct.

**Cases to read**

- *Barclay v Board of Bendigo Regional Institute of Technical and Further Education* (2012) 248 CLR 500 – the decision-maker's reasons matter.

*This is general information only.*`,
    want: [
      ["Fair Work Act 2009 (Cth) s 340(1)", "A person must not take adverse action against another person because the other person has a workplace right"],
      ["Fair Work Act 2009 (Cth) s 361", "The reason for action is presumed unless the employer proves otherwise"],
      ["Sex Discrimination Act 1984 (Cth) s 47C(2)", "An employer must take reasonable and proportionate measures to eliminate unlawful conduct"],
      ["Barclay v Board of Bendigo Regional Institute of Technical and Further Education (2012) 248 CLR 500", "the decision-maker's reasons matter"],
    ] },
  { text: `| Issue | Provision | What it says |
|---|---|---|
| Copying for study | Copyright Act 1968 (Cth) s 40(1) | A fair dealing for research or study is not an infringement |
| Parody | Copyright Act 1968 (Cth) s 41A | A fair dealing for parody or satire is not an infringement |
| Term | Copyright Act 1968 (Cth) s 33(2) | Copyright lasts for 70 years after the author dies |`,
    want: [
      ["Copyright Act 1968 (Cth) s 40(1)", "A fair dealing for research or study is not an infringement"],
      ["Copyright Act 1968 (Cth) s 41A", "A fair dealing for parody or satire is not an infringement"],
      ["Copyright Act 1968 (Cth) s 33(2)", "Copyright lasts for 70 years after the author dies"],
    ] },
  { text: `### Migration Act 1958 (Cth)
* **s 501(1)**: the Minister may refuse a visa if the person does not pass the character test
* **s 501(6)**: sets out when a person fails the test
* **s 501CA(4)**: the Minister may revoke the cancellation

### Administrative Decisions (Judicial Review) Act 1977 (Cth)
* **s 5(1)**: a person aggrieved may apply for an order of review
* **s 13(1)**: a person may request written reasons`,
    want: [
      ["Migration Act 1958 (Cth)", ""],
      ["Migration Act 1958 (Cth) s 501(1)", "the Minister may refuse a visa if the person does not pass the character test"],
      ["Migration Act 1958 (Cth) s 501(6)", "sets out when a person fails the test"],
      ["Migration Act 1958 (Cth) s 501CA(4)", "the Minister may revoke the cancellation"],
      ["Administrative Decisions (Judicial Review) Act 1977 (Cth)", ""],
      ["Administrative Decisions (Judicial Review) Act 1977 (Cth) s 5(1)", "a person aggrieved may apply for an order of review"],
      ["Administrative Decisions (Judicial Review) Act 1977 (Cth) s 13(1)", "a person may request written reasons"],
    ] },
  { text: `董事义务主要见于《公司法》（Corporations Act 2001 (Cth)）。第180(1)条要求董事以合理的谨慎和勤勉行事；第181(1)条要求董事善意行事；第182条禁止不当利用职位。`,
    want: [
      ["Corporations Act 2001 (Cth)", "董事义务主要见于"],
      ["Corporations Act 2001 (Cth) s 180(1)", "董事以合理的谨慎和勤勉行事"],
      ["Corporations Act 2001 (Cth) s 181(1)", "董事善意行事"],
      ["Corporations Act 2001 (Cth) s 182", "禁止不当利用职位"],
    ] },
  { text: `The GST is payable on a taxable supply.¹ A supply is taxable if it is made for consideration in the course of an enterprise.² GST-free supplies are not taxable supplies.³ Registration is required once turnover meets the threshold.⁴

¹ A New Tax System (Goods and Services Tax) Act 1999 (Cth) s 7-1(1).
² Ibid s 9-5(a)–(b).
³ Ibid s 9-5.
⁴ Ibid s 23-5; see also Income Tax Assessment Act 1997 (Cth) s 6-5(1).`,
    want: [
      ["A New Tax System (Goods and Services Tax) Act 1999 (Cth) s 7-1(1)", "The GST is payable on a taxable supply"],
      ["Ibid ss 9-5(a)–(b)", "A supply is taxable if it is made for consideration in the course of an enterprise"],
      ["Ibid s 9-5", "GST-free supplies are not taxable supplies"],
      ["Ibid s 23-5", "Registration is required once turnover meets the threshold"],
      ["Income Tax Assessment Act 1997 (Cth) s 6-5(1)", "Registration is required once turnover meets the threshold"],
    ] },
  { text: `Hearsay is generally excluded: Evidence Act 1995 (Cth), s 59(1). Exceptions exist. For first-hand hearsay in civil proceedings, see ss 63-64; business records fall under s 69; and admissions are dealt with in s 81.`,
    want: [
      ["Evidence Act 1995 (Cth) s 59(1)", "Hearsay is generally excluded"],
      ["Evidence Act 1995 (Cth) ss 63–64", "For first-hand hearsay in civil proceedings"],
      ["Evidence Act 1995 (Cth) s 69", "business records fall"],
      ["Evidence Act 1995 (Cth) s 81", "admissions are dealt with"],
    ] },
  { text: `Q: Can the Commonwealth override State law?
A: Yes, where the laws are inconsistent (Australian Constitution s 109). But the Commonwealth needs a head of power, for example external affairs under s 51(xxix). Covering clause 5 also binds the courts of every State.`,
    want: [
      ["Australian Constitution s 109", "Yes, where the laws are inconsistent"],
      ["Australian Constitution s 51(xxix)", "the Commonwealth needs a head of power, for example external affairs"],
      ["Commonwealth of Australia Constitution Act 1900 (Imp) 63 & 64 Vict, c 12, cl 5", "also binds the courts of every State"],
    ] },
  { text: `Sources consulted:
• Spam Act 2003 (Cth), s 16(1) — commercial electronic messages must not be sent without consent
• Spam Act 2003 (Cth), s 17(1) — messages must include accurate sender information
• Do Not Call Register Act 2006 (Cth), s 11(1) — telemarketing calls must not be made to a registered number
• Australian Communications and Media Authority, "Spam rules" (Web Page) <https://www.acma.gov.au/spam-rules>`,
    want: [
      ["Spam Act 2003 (Cth) s 16(1)", "commercial electronic messages must not be sent without consent"],
      ["Spam Act 2003 (Cth) s 17(1)", "messages must include accurate sender information"],
      ["Do Not Call Register Act 2006 (Cth) s 11(1)", "telemarketing calls must not be made to a registered number"],
      ["‘Spam Rules’, Australian Communications and Media Authority (Web Page) <https://www.acma.gov.au/spam-rules>", ""],
    ] },
  { text: `The Modern Slavery Act 2018 (Cth) applies to entities with consolidated revenue of at least $100 million (s 5(1)). A reporting entity must give the Minister a statement (s 13(1)). The statement must describe the risks of modern slavery practices (s 16(1)(c)).`,
    want: [
      ["Modern Slavery Act 2018 (Cth) s 5(1)", "applies to entities with consolidated revenue of at least $100 million"],
      ["Modern Slavery Act 2018 (Cth) s 13(1)", "A reporting entity must give the Minister a statement"],
      ["Modern Slavery Act 2018 (Cth) s 16(1)(c)", "The statement must describe the risks of modern slavery practices"],
    ] },
];
