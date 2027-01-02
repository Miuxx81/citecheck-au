// Side branch only. Names of Commonwealth regulations and rules in force, from the Register's own
// API: one page at a time with a pause, at most 60 requests. Printed packed, nothing is written back.
import { gzipSync } from "node:zlib";
const API = "https://api.prod.legislation.gov.au/v1/titles";
let asked = 0;
let size = 1000;
async function ask(skip, top) {
  for (let tries = 1; ; tries += 1) {
    if (asked >= 60) throw new Error("Stopped at 60 requests.");
    asked += 1;
    await new Promise((done) => setTimeout(done, 1500 * tries));
    const began = Date.now();
    const q = `$filter=collection eq 'LegislativeInstrument' and isInForce eq true&$select=id,name,isPrincipal&$orderby=id&$top=${top}&$skip=${skip}`;
    try {
      const reply = await fetch(`${API}?${q.replace(/ /g, "%20").replace(/'/g, "%27")}`, { signal: AbortSignal.timeout(90000) });
      if (!reply.ok) throw new Error(`status ${reply.status}`);
      const { value } = await reply.json();
      if (asked < 4 || asked % 10 === 0) console.log(`request ${asked}: ${value.length} titles, ${Date.now() - began} ms`);
      return value;
    } catch (error) { console.log(`request ${asked}: ${error.message}`); if (tries === 3) throw error; }
  }
}
const names = {};
let seen = 0;
for (let skip = 0; ; ) {
  const page = await ask(skip, size);
  if (skip === 0 && page.length < size) size = page.length;
  seen += page.length; skip += page.length;
  for (const { id, name, isPrincipal } of page) if (isPrincipal && /\b(?:Regulations?|Rules)\b/.test(name) && !/\b(?:Amendments?|Amending|Repeals?)\b/i.test(name)) names[name] = id;
  if (page.length < size) break;
}
console.log(`${seen} instruments in force, ${Object.keys(names).length} names of regulations and rules, ${asked} requests`);
console.log("LIST"); const all = gzipSync(JSON.stringify(names)).toString("base64"); for (let at = 0; at < all.length; at += 4000) console.log(all.slice(at, at + 4000)); console.log("END");
