# CiteCheck AU

**AI writes the draft. The register decides what stands.**

Paste a whole essay. CiteCheck AU finds each citation in it, checks it, and puts the worst first.
Open https://miuxx81.github.io/citecheck-au/ and press "Sample essay": nine citations, of which 4 have
no basis, 1 is inferred, 3 cannot be verified and 1 is directly supported.

There are two checks, kept apart:

- **Form**, for every kind of source in AGLC4: cases, legislation, journals, books, reports,
  theses, news, web pages, treaties, UN documents, foreign law and repeat references. Each change
  names its rule.
- **Content**, for Commonwealth legislation only, against the
  [Federal Register of Legislation](https://www.legislation.gov.au): whether the provision exists,
  and whether its words support the proposition cited for it. Whether a case, a State or foreign
  law or a secondary source exists, and what it says, is not checked.

It is a static site. Everything runs in the visitor's browser, with no server, database or key.
Three optional AI agents give a second reading on the visitor's own key. It is an
[open agentic website](https://github.com/cognizant-ai-labs/agentic-web).

## Findings

| Finding | Given when |
| --- | --- |
| Directly supported | The proposition follows the wording of the provision, in order. Nothing is added. No condition, exception, figure or "not" is omitted |
| Inferred | The citation exists and the provision is related, but the proposition is general or in other words. A person must check that the meaning is the same. Each difference is listed |
| No basis found | The law or pinpoint does not exist, a quotation or figure is missing, "must" is cited where the law says "may", or the provision concerns another matter |
| Cannot verify | A source whose content is not checked, such as a case, State law or an article, or a source that did not open |

The check compares wording. It does not reason about law. The rules are in `js/follow.js` and
`js/support.js`, and `tests/verdicts.test.mjs` shows them at work.

Every proposition gets one of these four. With no proposition there is no finding: the site says
only whether the citation exists. A person's decision uses the same four.

## Test results

### Content

These are not an accuracy rate. The test is small, an AI assistant wrote and labelled it, and no
lawyer has reviewed it. `npm run evaluate` runs it on the live Register: 192 propositions on 36
laws, of which 63 are correct, 80 wrong, 43 overstated, and 6 cite a pinpoint that does not
exist. They were written in three sets, and the rules were changed after each.

| Set | Correct | Wrong or overstated | No such pinpoint | Wrong or overstated, called "directly supported" on first run |
| --- | --- | --- | --- | --- |
| First, 84 on 17 laws | 34 | 48 | 2 | 12 of 48 |
| Second, 48 on 14 laws | 15 | 31 | 2 | 4 of 31 |
| Third, 60 on 14 laws | 14 | 44 | 2 | 1 of 44 |

- The third set's first run is the only measure on propositions the rules had not seen: 1 in 44,
  or 2%. With so few, the true rate could be as high as 12% (95% interval).
- Today none of the 123 wrong or overstated ones is called "directly supported". The rules were
  corrected on these same propositions, so this shows only that known errors have not returned.
- 42 of the 63 correct ones are called "inferred", because they paraphrase.
- Until 2 January 2027 the site reported some existing paragraphs as missing, among them ACL
  s 29(1)(g). No test had covered it. One has been added.

The same command also breaks real sentences on purpose: it drops a "not", a condition or an
exception, or swaps words. None of about 47,000 broken sentences is called "directly supported".

### General propositions

A right citation can carry a general proposition. Until 3 January 2027 the site called 42 of 48 of
these "no basis found". `js/related.js` now tells a general proposition from a provision on another
matter: the two must meet in the headings, and in a third of the proposition's subject words. First
runs, with the same propositions also set against a provision of another Act:

| Set, in the order written | Right citation, not called "no basis found" | Wrong Act, called "no basis found" |
| --- | --- | --- |
| Second, 24 | 23 of 24 | – |
| Third, 36 on new provisions | 30 of 36 | 34 of 35 |
| Fourth, 36 on new provisions | 34 of 36 | 32 of 35 |

The first set was used to write the rule, and the word families were widened after the third. Of 46
exact propositions set against another section of the same Act, 37 are called "no basis found" and
9 "inferred". The sets are in `tests/evaluation/general.mjs`.

### Propositions written by AI models

Five AI sites answered 24 questions on Commonwealth law, and the site checked their 542 citations. This
is the first test on propositions written by others. On first run, 28 of 517 with a real provision were
called "no basis found", and 14 of those were right. The faults were corrected: now 14 are, and each has
a real error. Of 26 that the provision does not support, 12 are called "no basis found" and 14
"inferred". None is called "directly supported".

The answers themselves: with web search on, 9 of 447 citations could not be found in the law. One site, told not to
search, gave 15 of 94. The report, every answer and every finding are in `evaluation/`.

### Ease of use

Four small open-source AI models used two versions of the site, 2 and 3 January 2027, in real Chrome,
without knowing that there were two. Tasks, scores and the rule for calling one better were set
beforehand. Of 384 sessions 382 were valid. The later version was not better: 33 of 191 tasks completed
against 36 of 191, ease 2.39 against 2.42 and clarity 2.52 against 2.69, out of 5. None of the
differences is beyond chance. 327 sessions ran out of steps, so the rates say little about people. The page was then made simpler.
That version has not been reviewed, and no person has been timed on it.

### Citations found in text

Right means the law and the pinpoint are both right, on the first run of each set. The rules were
corrected after each, so all of them pass today. The sets are in `tests/`.

| Set, in the order written | Right on first run |
| --- | --- |
| Essay paragraphs, four sets | 25 of 32, 30 of 34, 30 of 32, 41 of 42 |
| 489 citations written by five AI models, in brackets | 478 of 489 |
| The same, in the AI answers they came from | 486 of 489 |
| Lists, tables and AI answers, three sets | 34 of 36, 34 of 36, 20 of 26 |

- The set with 20 of 26 had layouts the site had not met.
- In the AI answers, 370 passages of plain text were first listed as sources. None is now.
- `node tests/bulk.mjs SEED COUNT` makes paragraphs from the real names of Acts, tidy and untidy.
  In about 120,000 such citations none was read as another law. They follow patterns the rules
  were written for, so this does not measure new text.
- An essay of 6,000 words with 252 citations is read in about 0.1 seconds in Chrome. Checking them
  then takes as long as the Register takes to answer.

## Privacy

The checker sends the Register the law's name and identifiers, never the proposition. Checks and
decisions are cleared when the tab closes. Ticking "Keep checks on this computer", on the Record page,
stores them in the browser until they are cleared, with the provision text and the laws looked up. If
a visitor uses the AI readers, their messages and the checks they read go to the AI provider they
chose, and their key is stored in this browser.

## Calls from other sites

CiteCheck AU calls no other site. Other agent sites can call it from the visitor's browser. They read
`agent-manifest.json`, open the bridge it names, and choose from three reads: `check_text` takes a
whole draft and returns a finding for each citation, `check_citation` checks one, and
`read_provision` returns the official text. None needs a key, and none changes anything here.

`essay-helper/` is a second site that does this. It holds no law and no checking code. Press "Check
the citations with CiteCheck AU", and a card names the site, its network and what it will receive.
Nothing is fetched before "Allow". The page then lists each step with its time, and the request and
reply as sent. Its AI agent can also ask CiteCheck AU's agents, with the visitor's own key.

`scripts/export_helper.mjs` writes Essay Helper as a site of its own, for any static host.
`scripts/partner_live.mjs` serves that copy from `localhost` and calls the published CiteCheck AU, so
the two are different origins. On the published address both share one origin. There is no MCP
server: a static site cannot offer one.

## Run it

Needs Node.js 22 or newer. There is nothing to install.

```shell
npm start        # http://localhost:8080
npm test         # no network needed
npm run live     # eleven checks against the live Register
npm run evaluate # every labelled claim, on the live Register
npm run names    # refresh the list of names
node scripts/speed_live.mjs now=http://localhost:8080/   # time checks in Chrome
```

## Files

| Path | Holds |
| --- | --- |
| `index.html`, `styles.css`, `js/app.js`, `js/view.js` | The page, and how a result looks: a line under its finding, and the evidence when it is opened |
| `js/classify.js`, `js/citation.js` | What kind of source a citation is, and its parts |
| `js/aglc.js`, `js/forms.js`, `data/aglc.js` | AGLC4 form: the rules, and the tables of report series, courts, journals, newspapers and treaty series |
| `js/extract.js` | Citations in running text, and the proposition each one stands for |
| `js/footnotes.js`, `js/docx.js` | Essays, footnotes, tables and AI answers: "ibid" and "(n 5)" followed to their source, and text read from a Word file |
| `js/triage.js`, `js/report.js` | One way through for every text: each citation checked and put under its finding, and the report to save |
| `js/sample.js` | The sample essay, with nine footnotes |
| `js/search.js`, `js/suggest.js` | Fuzzy search for an Act by a misspelt, shortened or partial name. A name is matched only when it can be one Act and no other. The rest are suggestions |
| `js/frl.js`, `js/epub.js`, `js/statute.js` | The Register's API, its EPUB files, and sections with positions |
| `js/related.js` | Whether a provision is about the same thing as a general proposition |
| `js/follow.js`, `js/support.js`, `js/checker.js` | Whether a claim follows the text, the verdict, and one check from start to finish |
| `js/desk.js` | Findings, model readings and people's decisions, kept apart |
| `js/agent-tools.js`, `site-actions.js`, `bridge/` | What agents may do, here and from other sites |
| `citecheck_au.hocon`, `agent-manifest.json` | The agent network. `citecheck_au.network.json`, `agent-mcp.json`, `.well-known/` and two files in `bridge/` are generated from them |
| `essay-helper/`, `scripts/export_helper.mjs` | A second agent site that calls this one, and the script that writes it out on its own |
| `runtime/` | The contest's browser runtime, unchanged |
| `data/titles.js` | Names of Acts in force, names that Acts used to have, and 1,088 regulations and rules in force, with their identifiers, from the Register. Its own search for a name takes from one second to half a minute |
| `evaluation/`, `scripts/evaluate_answers.mjs` | The report on AI answers, with the raw answers and the findings |
| `tests/evaluation/` | The labelled claims, and the test that breaks real sentences |
| `scripts/smoke.mjs`, `.github/workflows/watch.yml` | Opens the published site six times a day, builds it again when it is at fault, and reports when that does not help |
| `scripts/browser_live.mjs`, `scripts/model_live.mjs` | The page in Chrome on live data, and its agents on a real model |
| `scripts/stop_tests.sh`, `.claude/settings.json` | Runs the tests before Claude Code stops, and sends it back when they fail |

To rebuild the network after editing the `.hocon`, clone `agentic-web` beside this folder:

```shell
node ../agentic-web/skills/agentify-website/scripts/build_network.mjs citecheck_au.hocon --manifest agent-manifest.json
node ../agentic-web/conformance/check_site.mjs http://localhost:8080/ --local-site
```

## Agents

`citecheck_desk` runs checks and explains them. `provision_reader` reads the claim and text
without being told the verdict. `exception_finder` looks for what the claim leaves out. A
reading of "directly supported" must quote the provision, and the page refuses it unless the
words are in the Register's text, or when the claim's figure, quotation or "must" is not. No
agent can change a finding or record a decision. Under each chat answer the page puts its own
finding, and marks any quotation that no text it has read contains.

`npm test` drives none of this with a model. `scripts/model_live.mjs` does, on small open-weight
models in Ollama. They make mistakes, which is the point: they misread provisions and one
invented a quotation, and the finding on the desk stayed right.

Other agent sites can call `check_citation` and `read_provision` through the bridge. The
network's address is the site's folder followed by `citecheck_au`.

`add_check` and `add_reading` run without asking first. They change only this page's desk, and
the visitor can remove a check.

## Limits

- Content is checked for Commonwealth legislation only. Cases are linked to AustLII. The site
  never opens AustLII, so it does not know whether the linked page exists.
- Some kinds get only a basic form check: transcripts, practice notes and rulings, submissions,
  letters and private documents, film and broadcast, international courts other than the ICJ,
  and dictionaries. The result says so.
- Form does not show that an author, title, year or page is right. A detail that is missing is
  marked, such as {publisher}, and never filled in.
- Plain text has no italics, so missing italics are found only in text pasted with them or in a
  Word file.
- The list of regulations leaves out 129 instruments whose names only mention regulations, such as
  exemptions. They are looked up by the name as typed.
- In a layout it has not met, a citation can be missed or given the wrong proposition. The first
  runs are in the table below "Citations found in text". Compare the list with your text.
- It does not follow definitions or cross-references by itself.
- It reads the Register's web text. The authorised version is the PDF.
- On GitHub Pages the header for `runtime/sandbox-worker.js` in `_headers` is not sent. This
  site has no coded tools, so nothing runs there.

## Licence

Apache 2.0. See `NOTICE` for the parts that come from others. Legislation text is
© Commonwealth of Australia, CC BY 4.0.
