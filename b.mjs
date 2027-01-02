// Makes two lists from the Register's own title records: data/former-names.js, every name an Act
// has had before its present one, and data/acts.js, the principal Acts in force. The Register can
// take half a minute to search old or similar names, so the site carries them. Run it again from
// time to time: npm run names
import { mkdirSync, writeFileSync } from "node:fs";

const API = "https://api.prod.legislation.gov.au/v1/titles";
const PAGE = 500;
const today = new Date().toISOString().slice(0, 10);
const names = {};
const inForce = {};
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
const sort = (list) => Object.fromEntries(Object.entries(list).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, id]) => [name, [id].flat()[0]]));
const sorted = sort(names);
mkdirSync("data", { recursive: true });
writeFileSync("data/former-names.js", `// Made by scripts/build_former_names.mjs from the Federal Register of Legislation (CC BY 4.0).
// Every name an Act had before its present one, with the Act's identifier on the Register.
export const READ = ${JSON.stringify(today)};
export const FORMER_NAMES = ${JSON.stringify(sorted, null, 1)};
`);
writeFileSync("data/acts.js", `// Made by scripts/build_former_names.mjs from the Federal Register of Legislation (CC BY 4.0),
// ${today}. Principal Acts in force, with their identifiers. Used to suggest titles and to ask for
// a law's name, version and text at once. The Register's own answer always decides.
export const ACTS = ${JSON.stringify(sort(inForce), null, 0).replace(/","/g, '",\n"')};
`);
console.log(`${acts} Acts, ${Object.keys(inForce).length} principal Acts in force, ${Object.keys(sorted).length} former names, read ${today}.`);
