# CiteCheck AU

Checks a citation of Commonwealth legislation against the
[Federal Register of Legislation](https://www.legislation.gov.au): whether the provision exists,
and whether its words support the proposition cited for it. Corrects the citation to AGLC4.

Live at https://miuxx81.github.io/citecheck-au/

It is a static site. Everything runs in the visitor's browser, with no server, database or key.
Three optional AI agents give a second reading on the visitor's own key. It is an
[open agentic website](https://github.com/cognizant-ai-labs/agentic-web).

## Findings

| Finding | Given when |
| --- | --- |
| Directly supported | The proposition follows the wording of the provision, in order. Nothing is added. No condition, exception, figure or "not" is omitted |
| Inferred | Not confirmed. The provision is related, but the wording differs. Each difference is listed |
| No basis found | The law or pinpoint does not exist, a quotation or figure is missing, "must" is cited where the law says "may", or the provision concerns another matter |
| Cannot verify | A case, state or territory law, a Bill, or a source that did not open |

The check compares wording. It does not reason about law. The rules are in `js/follow.js` and
`js/support.js`, and `tests/verdicts.test.mjs` shows them at work.

## How well it does

The mistake that matters is calling a wrong claim "directly supported". `npm run evaluate`
measures it on the live Register with 192 labelled propositions about 36 laws, 123 of them wrong or
overstated. An AI assistant wrote the claims and labels from the Acts' text, and no lawyer has
reviewed them.

| Set | Written | Wrong claims called "directly supported" on the first run | Now |
| --- | --- | --- | --- |
| First, 84 claims | Before the present rules, which were built on it | 12 of 48 | 0 |
| Second, 48 claims | After those rules, on different provisions | 4 of 31 | 0 |
| Third, 60 claims | After the fixes from the second, on 14 other laws | 1 of 44 | 0 |

The third set's first run is the fairest guide to new claims. The fixes after it have been
tested only on claims already seen, and on real sentences that the test breaks on purpose:
it drops a "not", a condition or an exception, or swaps words. None of about 47,000 broken
sentences from the live Register gets through.

The price is caution. Of 63 correct claims, 21 come out as "directly supported" and 42 as
"inferred", because they are worded differently from the Act.

## Run it

Needs Node.js 22 or newer. There is nothing to install.

```shell
npm start        # http://localhost:8080
npm test         # no network needed
npm run live     # eleven checks against the live Register
npm run evaluate # every labelled claim, on the live Register
npm run names    # refresh the list of Acts' names
node scripts/speed_live.mjs now=http://localhost:8080/   # time checks in Chrome
```

## Files

| Path | Holds |
| --- | --- |
| `index.html`, `styles.css`, `js/app.js` | The page |
| `js/citation.js`, `js/aglc.js` | Reading citations, AGLC4 form |
| `js/frl.js`, `js/epub.js`, `js/statute.js` | The Register's API, its EPUB files, and sections with positions |
| `js/follow.js`, `js/support.js`, `js/checker.js` | Whether a claim follows the text, the verdict, and one check from start to finish |
| `js/desk.js` | Findings, model readings and people's decisions, kept apart |
| `js/agent-tools.js`, `site-actions.js`, `bridge/` | What agents may do, here and from other sites |
| `citecheck_au.hocon`, `agent-manifest.json` | The agent network. `citecheck_au.network.json`, `agent-mcp.json`, `.well-known/` and two files in `bridge/` are generated from them |
| `runtime/` | The contest's browser runtime, unchanged |
| `data/titles.js` | Names of Acts in force, and names that Acts used to have, with their identifiers, from the Register. Its own search for a name takes from one second to half a minute |
| `tests/evaluation/` | The labelled claims, and the test that breaks real sentences |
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

## Privacy

The checker sends the Register the law's name and identifiers, never the claim. Checks and
decisions stay in the browser. If a visitor uses the assistant, their messages and the checks
it reads go to the AI provider they chose, and their key is stored in this browser.

## Limits

- Commonwealth legislation only. Cases are checked for form and linked to AustLII. The site
  never opens AustLII, so it does not know whether the linked page exists.
- It does not follow definitions or cross-references by itself.
- It reads the Register's web text. The authorised version is the PDF.
- On GitHub Pages the header for `runtime/sandbox-worker.js` in `_headers` is not sent. This
  site has no coded tools, so nothing runs there.

## Licence

Apache 2.0. See `NOTICE` for the parts that come from others. Legislation text is
© Commonwealth of Australia, CC BY 4.0.
