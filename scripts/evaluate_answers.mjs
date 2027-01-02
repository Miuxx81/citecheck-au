// Checks every citation in the AI answers in evaluation/answers with the site's own code, on the
// live Register. Needs the internet.
//   node scripts/evaluate_answers.mjs [file to write the results to]
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { Checker } from "../js/checker.js";
import { parseCitation } from "../js/citation.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";
import { quoteAppears } from "../js/support.js";

const FOLDER = new URL("../evaluation/answers/", import.meta.url);
// A provision that is not in today's law is looked for in the law at these dates, before it is called invented.
const BEFORE = ["2020-06-30", "2015-06-30", "2009-12-31", "2005-06-30"];
const acts = new Map();
const register = new Register({ readEpub, parseAct });
const read = register.readAct.bind(register);
register.readAct = async (...args) => { const act = await read(...args); acts.set(args[0].id || args[0], act); return act; };
const checker = new Checker({ register });

const words = (text) => text.toLowerCase().replace(/[‘’]/g, "'").replace(/\([0-9a-z]{1,5}\)/g, " ").match(/[a-z0-9$%']+/g) || [];
/** The most words of one text that stand in the other in the same order. */
function inOrder(a, b) {
  let row = new Uint16Array(b.length + 1);
  for (const word of a) {
    const next = new Uint16Array(b.length + 1);
    for (let j = 1; j <= b.length; j += 1) next[j] = word === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  return row[b.length];
}
const textOf = (lines) => lines.filter((line) => line.kind !== "heading").map((line) => line.text).join(" ");

/** The rows "citation || proposition || quotation" of an answer. Some sites turn them into a table or break them over lines. */
export function rowsOf(text) {
  const rows = [];
  let row = "";
  const close = () => { if (row) rows.push(row); row = ""; };
  for (const given of text.replace(/\u00a0/g, " ").split("\n")) {
    const line = /\t/.test(given) && !given.includes("||") ? given.trim().split(/\s*\t[\t\s]*/).join(" || ") : given.trim();
    if (!line) continue;
    if (/^\|\|?/.test(line) && row && row.split("||").length < 3) { row += ` || ${line.replace(/^\|+\s*/, "")}`; continue; }
    const bare = line.replace(/^\|+\s*|\s*\|+$/g, "");
    close();
    if (bare.includes("||")) row = bare;
    else if (/^\|[^|]+\|[^|]+\|/.test(line)) row = bare.split("|").join("||");
  }
  close();
  // Two rows run together: "… the same collateral.Personal Property Securities Act 2009 (Cth) s 55(4) || …".
  const apart = rows.flatMap((one) => one.split(/(?<=\|\|[^|]*\|\|[^|]*[a-z.”"…;:])\s*(?=(?:[A-Z][\w()’'&,-]*\s+)[^|]{3,110}?\((?:Cth)\)\s+(?:ss?|sch|regs?|cl)\s[^|]{1,40}\|\|)/));
  return apart.map((one) => one.split("||").map((cell) => cell.trim())).filter((cells) => cells.length >= 3 && !/^引用$/.test(cells[0].replace(/[“”"*\s]/g, "")))
    .map((cells) => ({ citation: cells[0].replace(/^[\s\-•*\d.)]+(?=[A-Z])/, "").replace(/[*_]/g, "").replace(/^“|”$/g, ""), claim: cells[1], quote: cells.slice(2).join("||").replace(/^[“”"'‘\s]+|[“”"'’\s]+$/g, "") }));
}

/** Where the quotation is: in the pinpoint, in its section, elsewhere in the law, altered, or nowhere. */
function placeOf(quote, report) {
  if (!quote || /^UNSURE/i.test(quote)) return "not given";
  const own = textOf(report.text);
  const act = acts.get(report.source?.id);
  const section = act?.provisions.find((one) => `#${one.anchor}` === report.location?.officialUrl?.match(/#.*$/)?.[0]);
  const around = section ? textOf(section.lines) : own;
  if (quoteAppears(quote, own)) return "pinpoint";
  if (quoteAppears(quote, around)) return "section";
  const other = act?.provisions.find((one) => quoteAppears(quote, textOf(one.lines)));
  if (other) return `elsewhere: ${other.schedule ? `sch ${other.schedule} ` : ""}${other.number}`;
  const given = words(quote.replace(/\.\.\.|…/g, " "));
  const match = Math.max(...[own, around].map((text) => (text ? inOrder(given, words(text)) / given.length : 0)));
  return `${match >= 0.9 ? "altered" : "not found"} ${match.toFixed(2)}`;
}

if (process.argv[1]?.endsWith("evaluate_answers.mjs")) {
  const results = [];
  for (const file of readdirSync(FOLDER).filter((name) => name.endsWith(".json")).sort()) {
    const { model, round, answers } = JSON.parse(readFileSync(new URL(file, FOLDER), "utf8"));
    for (const answer of answers) {
      for (const [i, { citation, claim, quote }] of rowsOf(answer.text).entries()) {
        const cite = parseCitation(citation);
        const report = await checker.check({ citation, claim });
        const one = { model, round, question: answer.id, n: i + 1, citation, claim, quote, kind: report.category.id, verdict: report.verdict.code, basis: report.verdict.basis, why: report.verdict.reasons, heading: report.location?.heading || "", law: textOf(report.text).slice(0, 1200), quoted: placeOf(quote, report) };
        const missing = ["title not found", "another year", "pinpoint not found"].includes(one.basis);
        one.exists = report.verdict.code === "unverifiable" ? "not checked" : !missing ? "yes" : one.basis === "pinpoint not found" ? "no provision" : "no law";
        if (missing) for (const asAt of BEFORE) {
          const then = await checker.check({ citation, claim: "", asAt });
          if (then.verdict.code === "exists") { one.was = { asAt, heading: then.location?.heading || "", text: textOf(then.text).slice(0, 400) }; break; }
        }
        one.pins = cite.pins?.length || 0;
        results.push(one);
      }
    }
  }
  if (process.argv[2]) writeFileSync(process.argv[2], `${JSON.stringify(results, null, 1)}\n`);
  const table = {};
  for (const { model, round, exists, quoted, verdict, was } of results) {
    const row = (table[`${model}, ${round}`] ??= { citations: 0, exist: 0, "no law": 0, "no provision": 0, "in an older version": 0, "not checked": 0, "no basis found": 0, quoted: 0, "in the pinpoint": 0, "not found": 0 });
    row.citations += 1;
    row[exists === "yes" ? "exist" : exists] += 1;
    if (was) row["in an older version"] += 1;
    if (exists === "yes" && verdict === "no_basis") row["no basis found"] += 1;
    if (quoted !== "not given") row.quoted += 1;
    if (quoted === "pinpoint") row["in the pinpoint"] += 1;
    if (/^not found/.test(quoted)) row["not found"] += 1;
  }
  console.table(table);
  if (process.env.PRINT) { console.log("RESULTS"); for (let all = Buffer.from(JSON.stringify(results)).toString("base64"), at = 0; at < all.length; at += 4000) console.log(all.slice(at, at + 4000)); console.log("END"); }
}
