# CiteCheck AU

Does the Act say what you say it says? CiteCheck AU checks an Australian legal citation
against the [Federal Register of Legislation](https://www.legislation.gov.au): whether the
provision exists, and whether its words support the claim. It also corrects the citation to
AGLC4.

It is a static site. Everything runs in the visitor's browser, with no server, database or
key. Three optional AI agents give a second reading on the visitor's own key. It is an
[open agentic website](https://github.com/cognizant-ai-labs/agentic-web).

## Verdicts

| Verdict | Given when |
| --- | --- |
| Directly supported | A quotation is in the provision exactly and the words around it agree, or one subsection holds nearly all the claim's words with the same force, figures and person, and no condition is left out |
| Inferred | The provision is on the topic, but the claim goes further, leaves out a condition, or says "may" for "must" |
| No basis found | The law or pinpoint does not exist, a quotation or figure is missing, or the provision is about something else |
| Cannot verify | A case, a state or territory law, a Bill, or a source that did not open. This is not a finding against the claim |

The check compares wording. It does not reason about law. Everything except an exact quotation
is marked for a person to review. The rules are in `js/support.js`, and
`tests/verdicts.test.mjs` shows them at work.

## Run it

Needs Node.js 22 or newer. There is nothing to install.

```shell
npm start        # http://localhost:8080
npm test         # no network needed
npm run live     # seven checks against the live Register
```

## Files

| Path | Holds |
| --- | --- |
| `index.html`, `styles.css`, `js/app.js` | The page |
| `js/citation.js`, `js/aglc.js` | Reading citations, AGLC4 form |
| `js/frl.js`, `js/epub.js`, `js/statute.js` | The Register's API, its EPUB files, and sections with positions |
| `js/support.js`, `js/checker.js` | The verdict, and one check from start to finish |
| `js/desk.js` | Findings, model readings and people's decisions, kept apart |
| `js/agent-tools.js`, `site-actions.js`, `bridge/` | What agents may do, here and from other sites |
| `citecheck_au.hocon`, `agent-manifest.json` | The agent network. `citecheck_au.network.json`, `agent-mcp.json`, `.well-known/` and two files in `bridge/` are generated from them |
| `runtime/` | The contest's browser runtime, unchanged |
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
words are in the Register's text. No agent can change a finding or record a decision.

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
