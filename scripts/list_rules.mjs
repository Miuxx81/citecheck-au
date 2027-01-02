// Side branch only. Reads the names of Commonwealth regulations and rules in force from the Register's
// own API, one page at a time with a pause, and prints them packed. At most 40 requests.
import { gzipSync } from "node:zlib";
const API = "https://api.prod.legislation.gov.au/v1/titles";
let asked = 0;
async function ask(params) {
  if (asked >= 40) throw new Error("Stopped at 40 requests.");
  asked += 1;
  await new Promise((done) => setTimeout(done, 1500));
  const began = Date.now();
  const reply = await fetch(`${API}?${Object.entries(params).map(([key, value]) => `$${key}=${encodeURIComponent(value)}`).join("&")}`, { signal: AbortSignal.timeout(90000) });
  const text = await reply.text();
  console.log(`request ${asked}: ${reply.status}, ${text.length} characters, ${Date.now() - began} ms`);
  if (!reply.ok) throw new Error(text.slice(0, 400));
  return JSON.parse(text);
}
const names = {};
for (const word of ["Regulation", "Rules"]) {
  for (let skip = 0; ; skip += 500) {
    const { value } = await ask({ filter: `collection eq 'LegislativeInstrument' and isInForce eq true and isPrincipal eq true and contains(name,'${word}')`, select: "id,name,year,number", orderby: "id", top: 500, skip });
    for (const { id, name } of value) names[name] = id;
    if (value.length < 500) break;
  }
}
console.log(`${Object.keys(names).length} names in ${asked} requests`);
console.log("LIST"); const all = gzipSync(JSON.stringify(names)).toString("base64"); for (let at = 0; at < all.length; at += 4000) console.log(all.slice(at, at + 4000)); console.log("END");
