// Write Essay Helper as a site of its own, ready for any static host. It shares no file with
// CiteCheck AU: the contest's runtime is copied in, and CiteCheck AU is reached by its public address.
//   node scripts/export_helper.mjs <folder>
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const to = resolve(process.argv[2] || "essay-helper-site");
if (existsSync(to) && readdirSync(to).some((name) => name !== ".git")) throw new Error(`${to} is not empty.`);
mkdirSync(to, { recursive: true });
cpSync(join(root, "essay-helper"), to, { recursive: true });
cpSync(join(root, "runtime"), join(to, "runtime"), { recursive: true });
for (const name of ["site.js", "index.html"]) writeFileSync(join(to, name), readFileSync(join(to, name), "utf8").replaceAll("../runtime/", "./runtime/"));
writeFileSync(join(to, ".nojekyll"), "");
writeFileSync(join(to, "README.md"), "# Essay Helper\n\nA demonstration of one agent site calling another. It holds no law and no checking code. It reads CiteCheck AU's published manifest at https://miuxx81.github.io/citecheck-au/, opens the bridge named there and calls `check_text`, after the visitor agrees. No key is needed.\n\nWritten from https://github.com/Miuxx81/citecheck-au by `scripts/export_helper.mjs`. The `runtime` folder is the Open Agentic Web runtime, unchanged, under its own licence.\n");
console.log(to);
