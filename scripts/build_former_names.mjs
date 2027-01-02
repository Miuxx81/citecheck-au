// Makes data/former-names.js: every name an Act has had before its present one, from the
// Register's own title records. The Register can take half a minute to search old names, so
// the site carries this list. Run it again from time to time: npm run names
import { mkdirSync, writeFileSync } from "node:fs";

const API = "https://api.prod.legislation.gov.au/v1/titles";
const PAGE = 500;
const today = new Date().toISOString().slice(0, 10);
const names = {};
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
    const page = await ask({ filter: `collection eq 'Act' and year eq ${year}`, select: "id,name,nameHistory", orderby: "id", top: PAGE, skip });
    acts += page.length;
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
const sorted = Object.fromEntries(Object.entries(names).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, [id]]) => [name, id]));
mkdirSync("data", { recursive: true });
writeFileSync("data/former-names.js", `// Made by scripts/build_former_names.mjs from the Federal Register of Legislation (CC BY 4.0).
// Every name an Act had before its present one, with the Act's identifier on the Register.
export const READ = ${JSON.stringify(today)};
export const FORMER_NAMES = ${JSON.stringify(sorted, null, 1)};
`);
console.log(`${acts} Acts, ${Object.keys(sorted).length} former names, read ${today}.`);
