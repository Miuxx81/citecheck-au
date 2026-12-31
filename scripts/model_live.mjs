// Runs the page's three agents on a real model, through GitHub Models' free tier. The page
// makes its usual requests. They are passed on to GitHub instead of Otari, because an Otari
// key belongs to a person. Needs GITHUB_TOKEN with "models: read", Chrome and playwright-core.
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const MODEL = process.env.MODEL || "openai/gpt-4.1-mini";
const folder = process.argv[2] || "pictures";
mkdirSync(folder, { recursive: true });
const server = spawn("node", ["scripts/serve_site.mjs", ".", "--port", "8093"], { stdio: "ignore" });
await new Promise((done) => setTimeout(done, 1500));
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })).newPage();
const problems = [];
page.on("pageerror", (error) => problems.push(error.message));
page.on("console", (message) => ["error", "warning"].includes(message.type()) && problems.push(message.text()));
const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
let calls = 0;
await page.route("https://api.otari.ai/**", async (route) => {
  const request = route.request();
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: open });
  if (request.method() === "GET") return route.fulfill({ status: 200, headers: { ...open, "content-type": "application/json" }, body: JSON.stringify({ data: [{ id: "alibaba/qwen3.8-flash" }] }) });
  const body = JSON.parse(request.postData());
  const asked = body.model;
  body.model = MODEL;
  for (let attempt = 0; ; attempt++) {
    const reply = await fetch("https://models.github.ai/inference/chat/completions", { method: "POST", headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, "content-type": "application/json" }, body: JSON.stringify(body) });
    const text = await reply.text();
    calls += 1;
    const system = body.messages.filter((m) => m.role === "system").map((m) => m.content).join(" ").slice(0, 60).replace(/\s+/g, " ");
    const tools = [...text.matchAll(/"name":"([\w-]+)"/g)].map((m) => m[1]);
    console.log(`call ${calls}: page asked for ${asked}, ${MODEL} answered ${reply.status}${tools.length ? `, calls ${tools.join(", ")}` : ""} [${system}…]${reply.ok ? "" : ` ${text.slice(0, 300)}`}`);
    if (process.env.SHOW) console.log(`      sent: ${JSON.stringify({ ...body, messages: body.messages.length, tools: (body.tools || []).map((tool) => tool.function.name) })}\n      got: ${text.slice(0, 900)} … ${text.slice(-500)}`);
    if (reply.status === 429 && attempt < 4) { await new Promise((done) => setTimeout(done, Math.min(60, Number(reply.headers.get("retry-after")) || 20) * 1000)); continue; }
    return route.fulfill({ status: reply.status, headers: { ...open, "content-type": reply.headers.get("content-type") || "application/json" }, body: text });
  }
});
await page.goto("http://127.0.0.1:8093/");
await page.waitForSelector("#samples button");
await page.locator("#agent-app input[placeholder*=\"API key\"]").fill("placeholder-not-a-key");
await page.getByRole("button", { name: "Save and start" }).click();
await page.waitForTimeout(3000);
await page.locator("#samples button").first().click();
await page.waitForFunction(() => !document.querySelector("#check-button").disabled, null, { timeout: 120000 });
const before = await page.locator("#result h2").first().innerText();

async function ask(text) {
  await page.fill("#ns-input", text);
  await page.getByRole("button", { name: "Send" }).click();
  let seen = -1;
  // Done when no call has been made for 25 seconds.
  for (let quiet = 0; quiet < 25; quiet += 5) { await page.waitForTimeout(5000); if (calls !== seen) { seen = calls; quiet = 0; } }
  console.log(`\n> ${text}\n${(await page.locator("#agent-app").innerText()).slice(-1600)}\n`);
}
await ask("Have both readers read check C1 and tell me what they found.");
const readings = await page.evaluate(() => [...document.querySelectorAll("#result .review")].map((node) => node.innerText).join("\n"));
await ask("Check this for me: \"A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.\" Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)");
const after = await page.locator("#result h2").first().innerText();
await page.locator("#assistant").screenshot({ path: `${folder}/model-assistant.png` });
await page.locator("#result").screenshot({ path: `${folder}/model-result.png` });
await page.locator("#desk").screenshot({ path: `${folder}/model-desk.png` });
console.log(`Finding on C1 before the readers: ${before}`);
console.log(`Result sheet at the end: ${after}`);
console.log(`Readings shown on the page:\n${readings || "(none)"}`);
console.log(`${calls} model calls. Page errors: ${problems.join(" | ") || "none"}`);
await browser.close();
server.kill();
process.exitCode = calls > 0 && /reader|finder/i.test(readings) ? 0 : 1;
