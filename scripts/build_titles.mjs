// Makes data/titles.js from the Register's own title records: the principal Acts in force, and
// every name an Act has had before its present one, and the regulations and rules in force. The Register takes a second or more to find a
// title, and up to half a minute to search old or similar names, so the site carries these. Run
// it again from time to time: npm run names
import { mkdirSync, writeFileSync } from "node:fs";

const API = "https://api.prod.legislation.gov.au/v1/titles";
const PAGE = 500;
const today = new Date().toISOString().slice(0, 10);
const names = {};
const inForce = {};
const present = new Set();
const AMENDS = /\b(?:Amendments?|Amending|Repeals?|Consequential|Transitional|Appropriation|Supply|Validation|Statute Law Revision|Miscellaneous (?:Measures|Provisions))\b/i;
let acts = 0;

async function ask(params, tries = 4) {
  const url = `${API}?${Object.entries(params).map(([key, value]) => `$${key}=${encodeURIComponent(value)}`).join("&")}`;
  for (let i = 1; ; i++) {
    try {
      const reply = await fetch(url, { signal: AbortSignal.timeout(60000) });
      if (!reply.ok) throw new Error(`status ${reply.status}`);
      return (await reply.json()).value;
    } catch (error) {
      if (i === tries) throw new Error(`${url}: ${error.message}`);
      await new Promise((done) => setTimeout(done, 3000 * i));
    }
  }
}

for (let year = 1901; year <= Number(today.slice(0, 4)); year++) {
  for (let skip = 0; ; skip += PAGE) {
    const page = await ask({ filter: `collection eq 'Act' and year eq ${year}`, select: "id,name,isInForce,nameHistory", orderby: "id", top: PAGE, skip });
    acts += page.length;
    for (const title of page) present.add(title.name);
    for (const title of page) if (title.isInForce && !AMENDS.test(title.name)) inForce[title.name] = title.id;
    for (const title of page) for (const past of title.nameHistory || []) {
      if (!past.name || past.name === title.name) continue;
      // One name can have belonged to two Acts. Keep the one that had it last.
      const start = (past.start || "").slice(0, 10);
      if (!names[past.name] || names[past.name][1] < start) names[past.name] = [title.id, start];
    }
    if (page.length < PAGE) break;
  }
}
if (acts < 10000) throw new Error(`Only ${acts} Acts came back, so the list would be short.`);
// A name that another Act has now is that Act's.
for (const name of Object.keys(names)) if (present.has(name)) delete names[name];
// The Register cannot pick regulations out of its instruments by name, so every one in force is
// read, 500 at a time with a pause. An exemption from regulations is not one of them.
const rules = {};
const RULE = /\b(?:Regulations?|Rules)(?:\s*\([^)]*\))*(?:\s+\d{4})?(?:\s*\((?:No\.?|Statutory)[^)]*\))*(?:\s+\d{4})?$/;
const ABOUT = /\b(?:Amendments?|Amending|Repeals?|Proclamation|determination under|Exemption from)\b|\bExemption\b.*\bunder|\bInstrument\b.*\bunder\b|\(Regulation\) Act/i;
for (let skip = 0; ; skip += PAGE) {
  const page = await ask({ filter: "collection eq 'LegislativeInstrument' and isInForce eq true", select: "id,name", orderby: "id", top: PAGE, skip });
  for (const { id, name } of page) if (RULE.test(name) && !ABOUT.test(name)) rules[name] = id;
  // A page can come back one short, so only an empty one is the end.
  if (!page.length) break;
  await new Promise((done) => setTimeout(done, 1500));
}
if (Object.keys(rules).length < 900) throw new Error(`Only ${Object.keys(rules).length} regulations came back, so the list would be short.`);
const list = (entries) => JSON.stringify(Object.fromEntries(Object.entries(entries).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, id]) => [name, [id].flat()[0]]))).replace(/","/g, '",\n"');
mkdirSync("data", { recursive: true });
writeFileSync("data/titles.js", `// Made by scripts/build_titles.mjs from the Federal Register of Legislation (CC BY 4.0), ${today}.
// Names with their identifiers, to find a law quickly. The Register's own answer always decides.
export const BUILT = "${today}";
export const ACTS = ${list(inForce)};
export const FORMER = ${list(names)};
// Regulations and rules in force.
export const RULES = ${list(rules)};
`);
console.log(`${acts} Acts, ${Object.keys(inForce).length} principal Acts in force, ${Object.keys(names).length} former names, ${Object.keys(rules).length} regulations and rules, read ${today}.`);
