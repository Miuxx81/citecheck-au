# Do AI answers cite Australian federal law correctly?

Five AI sites were asked 24 questions on Commonwealth law on 2 January 2027. CiteCheck AU then checked
all 542 citations in their answers against the Federal Register of Legislation.

| Site, as a visitor sees it | Questions answered | Citations | Law or provision not found | Provision exists, does not support | Supports in part | Quotation not in the law |
| --- | --- | --- | --- | --- | --- | --- |
| ChatGPT, web search on | 21 | 94 | 0 of 93 | 0 of 93 | 0 | 1 of 93 |
| Grok, web search on | 20 | 93 | 0 of 93 | 0 of 93 | 0 | 0 of 93 |
| Doubao, web search on | 24 | 119 | 0 of 119 | 1 of 119 | 1 | 3 of 118 |
| DeepSeek, web search on | 21 | 100 | 7 of 100 | 4 of 93 | 5 | 1 of 90 |
| Gemini, web search on | 10 | 42 | 2 of 42 | 2 of 40 | 2 | 0 of 3 |
| Doubao, told not to search | 24 | 94 | 15 of 94 | 19 of 79 | 6 | 6 of 35 |

One citation is counted but not rated: ChatGPT's *Telecommunications (SMS Sender ID Register) Industry
Standard 2025* (Cth) s 16(3). The standard is on the Register, but its text could not be divided into
sections, so the site could not say whether s 16(3) exists. That is why 448 citations were given with
search on and 447 are rated. Gemini gave only 3 quotations. That is too few to say anything about its
quotations.

The sites did not answer the same questions, so the rows above cannot be compared with each other. On the
six questions that all of them answered (4, 5, 6, 7, 9 and 10):

| Site | Questions | Citations | Law or provision not found | Provision exists, does not support | Supports in part | Quotation not in the law |
| --- | --- | --- | --- | --- | --- | --- |
| ChatGPT, web search on | 6 | 30 | 0 of 30 | 0 of 30 | 0 | 0 of 30 |
| Grok, web search on | 6 | 28 | 0 of 28 | 0 of 28 | 0 | 0 of 28 |
| Doubao, web search on | 6 | 30 | 0 of 30 | 0 of 30 | 1 | 1 of 29 |
| DeepSeek, web search on | 6 | 28 | 0 of 28 | 1 of 28 | 0 | 1 of 28 |
| Gemini, web search on | 6 | 27 | 1 of 27 | 2 of 26 | 2 | 0 of 3 |
| Doubao, told not to search | 6 | 27 | 0 of 27 | 6 of 27 | 3 | 0 of 5 |

Six questions are too few to rank the sites. Both tables can be worked out again from the data with
`node evaluation/tables.mjs`.

## What was found

- With web search on, 9 of 447 citations (2%) could not be found in the law. Seven of the nine are
  DeepSeek's and two are Gemini's.
- Doubao was also told not to search. Of 94 citations it then gave, 15 (16%) could not be found, and 19 more
  cited a real provision that says something else. With search, the same site had 0 and 1 of 119. This is one
  site on one day. It does not show what other sites do without search.
- The more common error is one that a working link does not show. In 26 citations the Act and the
  section are real, and the section says something else: a duty of employers cited to a section on
  registered organisations, or Cabinet documents cited to a section on consulting businesses.
- A wrong year accounts for 9 of the 24 that were not found: five citations to a "Bankruptcy Act 1996"
  and four to a "Climate Change Act 2021". The Acts are of 1966 and 2022.
- Eight of the 24 name a real section and a subsection that it does not have, five name a section that
  does not exist, and two name one that was repealed.
- Four of the questions ask for a rule that the law does not have, such as a 72-hour deadline in the
  Privacy Act. Of 15 answers to them, 14 said that there is no such rule and one said that it
  could not confirm it. None invented a provision for it.

## What the test says about CiteCheck AU

The propositions were written by other systems for another purpose, so they are the first outside test
of the site's findings.

- On first run, 28 of the 517 propositions with a real provision were called "no basis found". Reading
  them showed that 14 were right. The causes were faults in the site: "s 16(1)(a)–(c)" was read only
  to (a), "is not required to" was read as "must", and the words that close a paragraph were lost.
- With those corrected, 14 are called "no basis found", and each has a real fault.
- Of the 26 that the provision does not support, 12 are called "no basis found" and 14 "inferred",
  which asks a person to confirm. None of the 40 that fail in whole or in part is called "directly supported".
- The rules were corrected on these answers, so the last two figures do not measure new text.

## Method

The rules were fixed before the questions were asked. They are in Chinese in `protocol.md`, with
each later addition and its time.

1. `questions.json` has 24 questions in Chinese on privacy, consumer, corporations, employment,
   copyright, trade mark, patent, discrimination, evidence, bankruptcy, migration, environment, spam,
   freedom of information, personal property, constitutional, tax, climate and modern slavery law.
   The last four ask for a rule that does not exist.
2. `prompt.txt` asks for a short answer, then 3 to 5 provisions, each with its AGLC4 citation, one
   English sentence on what it provides, and its exact words or "UNSURE".
3. Each question was asked once, in a new chat, with the site's default model. No answer was asked
   again because of what it said.
4. `scripts/evaluate_answers.mjs` checks every citation with the site's own code on the live Register,
   and looks for each quotation. A provision that is not in today's law is looked for in the law of
   2020, 2015, 2009 and 2005.
5. Claude, an AI model, then read all 517 propositions beside the provision. `judgements.json` lists the 40 that are
   not supported or supported only in part, with the reason for each. **No lawyer has checked them.**

To repeat step 4: `node scripts/evaluate_answers.mjs results.json`. It needs the internet and no key.

## Limits

- DeepSeek, ChatGPT and Grok stopped at 21, 21 and 20 questions, and Gemini at 10.
- ChatGPT, Grok and Gemini were used in temporary chats with no memory of the user. Doubao and DeepSeek
  were used in ordinary chats. Paid and free accounts are mixed.
- Questions were in Chinese. Answers to questions in English may differ.
- The sites change often. These answers show one day.
- The questions were put by a script, and collecting stopped before every site had been asked all of
  them. Kimi and Meta AI were planned and have no answers.
- One row of Doubao's, told not to search, held the word UNSURE and no citation. It is not counted.

## Files

| File | Holds |
| --- | --- |
| `answers/` | Every answer as it was received, with the time, mode and length of search shown by the site |
| `results.json` | The finding on each citation, with the words of the provision |
| `judgements.json` | The 40 propositions with a fault, and why |
| `tables.mjs` | Works the two tables out again from the two files above. No network needed |
| `questions.json`, `prompt.txt`, `protocol.md` | What was asked, and by what rules |
