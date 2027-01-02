// The two tables in README.md, worked out again from results.json and judgements.json. No network needed.
//   node evaluation/tables.mjs
import { readFileSync, readdirSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url)));
const results = read("results.json");
const judged = new Map(read("judgements.json").map((one) => [[one.model, one.round, one.question, one.n].join("|"), one.support]));
const answered = {};
for (const file of readdirSync(new URL("answers/", import.meta.url)).filter((name) => name.endsWith(".json"))) {
  const { model, round, answers } = read(`answers/${file}`);
  for (const { id } of answers) (answered[`${model}|${round}`] ??= new Set()).add(id);
}
const SITES = [["ChatGPT", "web search on"], ["Grok", "web search on"], ["Doubao", "web search on"], ["DeepSeek", "web search on"], ["Gemini", "web search on"], ["Doubao", "told not to search"]];
const keyOf = ([model, round]) => Object.keys(answered).find((key) => key.startsWith(`${model}|${round}`));
/** The questions that every site answered. */
export const shared = [...answered[keyOf(SITES[0])]].filter((id) => SITES.every((site) => answered[keyOf(site)].has(id))).sort();

export function table(questions = null) {
  return SITES.map((site) => {
    const key = keyOf(site);
    const rows = results.filter((one) => `${one.model}|${one.round}` === key && one.exists !== undefined && (!questions || questions.includes(one.question)) && one.basis !== "not classified");
    const checked = rows.filter((one) => one.exists !== "not checked");
    const real = checked.filter((one) => one.exists === "yes");
    const quoted = real.filter((one) => one.quoted !== "not given");
    const support = (word) => real.filter((one) => judged.get([key, one.question, one.n].join("|")) === word).length;
    return `| ${site[0]}, ${site[1]} | ${(questions || [...answered[key]]).length} | ${rows.length} | ${checked.length - real.length} of ${checked.length} | ${support("not supported")} of ${real.length} | ${support("partly supported")} | ${quoted.filter((one) => one.quoted.startsWith("not found")).length} of ${quoted.length} |`;
  });
}
if (process.argv[1]?.endsWith("tables.mjs")) console.log([...table(), "", `On ${shared.join(", ")}:`, ...table(shared)].join("\n"));
