// Runs the page's three agents on a real open-weight model in Ollama, so it needs no key and
// costs nothing. The page makes its usual requests. They are passed to Ollama instead of
// Otari, because an Otari key belongs to a person. Needs Ollama, Chrome and playwright-core.
//   MODEL=qwen3:4b node scripts/model_live.mjs [folder for pictures]
//
// A model on a small processor is far slower than a hosted one, so the page's clock is slowed
// to a thirtieth. Nothing else about the page changes.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const MODEL = process.env.MODEL || "qwen3:4b";
const OLLAMA = process.env.OLLAMA_URL || "http://127.0.0.1:11434/v1";
const SLOWER = 30;
const folder = process.argv[2] || "pictures";
mkdirSync(folder, { recursive: true });
const server = spawn("node", ["scripts/serve_site.mjs", ".", "--port", "8093"], { stdio: "ignore" });
await new Promise((done) => setTimeout(done, 1500));
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 })).newPage();
page.setDefaultTimeout(120000);
await page.addInitScript((slower) => {
  const now = Date.now.bind(Date);
  const wait = window.setTimeout.bind(window);
  const began = now();
  Date.now = () => Math.round(began + (now() - began) / slower);
  window.setTimeout = (run, ms, ...rest) => wait(run, ms > 5000 ? ms * slower : ms, ...rest);
}, SLOWER);
const view = (name) => page.evaluate((hash) => { location.hash = hash; }, name);
const problems = [];
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => message.type() === "error" && problems.push(message.text()));
const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const who = (system) => (/You are the provision reader/.test(system) ? "Provision reader" : /You are the exception finder/.test(system) ? "Exception finder" : "Desk");
let calls = 0;
let real = 0;
let waiting = 0;
await page.route("https://api.otari.ai/**", async (route) => {
  const request = route.request();
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: open });
  const body = request.method() === "POST" ? JSON.parse(request.postData()) : null;
  if (!body) return route.fulfill({ status: 200, headers: { ...open, "content-type": "application/json" }, body: JSON.stringify({ data: [] }) });
  waiting += 1;
  const n = (calls += 1);
  const began = Date.now();
  try {
    const reply = await fetch(`${OLLAMA}/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...body, model: MODEL, reasoning_effort: "none", temperature: 0, seed: 7 }), signal: AbortSignal.timeout(15 * 60000) });
    const text = await reply.text();
    const pieces = text.split("\n").filter((line) => line.startsWith("data: {")).map((line) => JSON.parse(line.slice(6)));
    if (pieces.some((piece) => piece.model)) real += 1;
    const deltas = pieces.map((piece) => piece.choices?.[0]?.delta || {});
    const said = deltas.map((delta) => delta.content || "").join("");
    const tools = deltas.flatMap((delta) => delta.tool_calls || []).map((tool) => `${tool.function?.name || ""} ${tool.function?.arguments || ""}`).join(" ");
    console.log(`[${n}] ${who(body.messages.filter((m) => m.role === "system").map((m) => m.content).join("\n"))}, ${pieces.find((piece) => piece.model)?.model || `status ${reply.status}`}, ${Math.round((Date.now() - began) / 1000)} s: ${tools ? `CALLS ${tools}` : ""}${said ? ` SAYS ${said.replace(/\s+/g, " ").slice(0, 500)}` : ""}${pieces.length ? "" : text.slice(0, 300)}`);
    await route.fulfill({ status: reply.status, headers: { ...open, "content-type": reply.headers.get("content-type") || "text/event-stream" }, body: text });
  } catch (error) {
    console.log(`[${n}] failed: ${error.message}`);
    await route.abort().catch(() => {});
  }
  waiting -= 1;
});
await page.goto("http://127.0.0.1:8093/");
await page.waitForSelector("nav [aria-current]", { state: "attached" });
await view("assistant");
await page.locator("#agent-app input[placeholder*=\"API key\"]").fill("placeholder-not-a-key");
await page.getByRole("button", { name: "Save and start" }).click();
await page.waitForTimeout(3000);

async function ask(text) {
  console.log(`\n> ${text}`);
  await view("assistant");
  await page.fill("#ns-input", text);
  await page.getByRole("button", { name: "Send" }).click();
  await page.waitForTimeout(5000);
  for (let quiet = 0; quiet < 12; quiet += 1) { await page.waitForTimeout(1000); if (waiting) quiet = 0; }
}
await view("check");
const desk = () => page.evaluate(async () => (await import("/js/app.js")).App.desk.rows());

await page.check("#mode-one");
await page.fill("#citation", "Competition and Consumer Act 2010 (Cth) s 18");
await page.fill("#claim", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.");
await page.click("#check-button");
await page.waitForFunction(() => !document.querySelector("#check-button").disabled);
const before = (await desk())[0];
// Two kinds of test. The page must hold whatever the model does. How well the model works
// depends on the model, and a small one often skips a step.
await ask("Have both readers read check C1 and tell me what they found.");
await view("check");
await page.locator("#result").screenshot({ path: `${folder}/model-result.jpg`, type: "jpeg", quality: 60 });
await ask("Is this right? \"A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.\" Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)");
const rows = await desk();
await view("assistant");
await page.locator("#assistant").screenshot({ path: `${folder}/model-assistant.jpg`, type: "jpeg", quality: 60 });
console.log("\nOn the desk at the end:");
for (const row of rows) console.log(JSON.stringify(row, ["Check", "Proposition", "Citation", "Finding", "Reasons", "AI readings", "Decision"], 1));
const first = rows.find((row) => row.Check === before.Check);
const chat = await page.locator("#ns-msgs").innerText();
const notes = await page.locator("#ns-msgs .quote-note").allInnerTexts();
console.log(`\nThe chat:\n${chat}\n\nThe page's notes on quotations: ${notes.length ? notes.join(" / ") : "none"}\n`);
const tests = [
  ["a real model answered every call", calls > 0 && real === calls],
  ["(model) both readers recorded a reading of C1", /Provision reader/.test(first?.["AI readings"] || "") && /Exception finder/.test(first?.["AI readings"] || "")],
  ["the agents did not change the finding or decide", first?.Finding === before.Finding && first?.Decision === before.Decision],
  ["(model) the desk put a citation given in chat on the desk", rows.length > 1],
  ["no errors on the page", !problems.length],
];
console.log("");
for (const [name, ok] of tests) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
console.log(`${calls} model calls to ${MODEL}. ${problems.slice(0, 5).join(" | ")}`);
await browser.close();
server.kill();
process.exitCode = tests.every(([name, ok]) => ok || name.startsWith("(model)")) ? 0 : 1;
