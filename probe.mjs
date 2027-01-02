import { readFileSync } from "node:fs"; import { gzipSync } from "node:zlib";
await import("./scripts/build_former_names.mjs");
const s = readFileSync("data/former-names.json"); console.log("SIZE", s.length, "GZ", gzipSync(s).length);
for (const n of ["Trade Practices Act 1974","Workplace Relations Act 1996","Industrial Relations Act 1988","Privacy Protection Act 1997"]) console.log("NAME", n, JSON.parse(s).names[n]);
const b = gzipSync(s).toString("base64"); console.log("BEGINB64"); for (let i = 0; i < b.length; i += 4000) console.log(b.slice(i, i + 4000)); console.log("ENDB64");
