// One agent site calls another across the web. Essay Helper is written out as a site of its own and
// served from this computer, so it is a different origin from the published CiteCheck AU, which it
// calls. Nothing is stood in for on the first two visits: the card, CiteCheck AU's manifest, its
// bridge, its check and the Register are all real, and no key or model is used.
// On the third visit the two sites' agents talk to each other. That needs a model, so a script
// stands in for the model's choice of words, and the finding still comes from CiteCheck AU's code.
//   node scripts/partner_live.mjs [folder for pictures]
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PEER = process.env.PEER || "https://miuxx81.github.io";
const folder = process.argv[2] || "pictures";
mkdirSync(folder, { recursive: true });
const site = mkdtempSync(join(tmpdir(), "essay-helper-"));
execFileSync("node", ["scripts/export_helper.mjs", site]);
const server = spawn("node", ["scripts/serve_site.mjs", site, "--port", "8097"], { stdio: "ignore" });
await new Promise((done) => setTimeout(done, 1500));
const HELPER = `http://localhost:8097/${process.env.PEER ? `?peer=${process.env.PEER}` : ""}`;
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = 0;
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };
const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

const toPeer = (sent) => sent.filter(({ url }) => url.startsWith(PEER)).map(({ url }) => url.slice(PEER.length));

// RECORD=1 also films the first visit, at a pace that a person can follow.
const FILM = Boolean(process.env.RECORD);
const pause = (page, ms) => FILM && page.waitForTimeout(ms);

async function begin(film = false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ...(film && { recordVideo: { dir: folder, size: { width: 1280, height: 800 } } }) });
  if (process.env.STAND_IN) await (await import(process.env.STAND_IN)).default(context);
  const page = await context.newPage();
  const sent = [];
  const problems = [];
  context.on("request", (request) => sent.push({ url: request.url(), headers: request.headers() }));
  page.on("pageerror", (error) => problems.push(error.message));
  return { context, page, sent, problems };
}

/** The call itself: press the button, answer the card, read what comes back. */
async function call(answer) {
  const { context, page, sent, problems } = await begin(FILM && answer === "allow");
  await page.goto(HELPER);
  await pause(page, 2500);
  await page.click("#ask");
  await page.waitForSelector("#consent[open]");
  const asked = (await page.locator("#consent").innerText()).replace(/\s+/g, " ");
  const before = toPeer(sent).length;
  await page.screenshot({ path: `${folder}/partner-asks.jpg`, type: "jpeg", quality: 80 });
  await pause(page, 3500);
  await page.click(`#consent button[value="${answer}"]`);
  await page.waitForFunction(() => !document.querySelector("#answer").hidden || /not been checked/.test(document.querySelector("#status").textContent), null, { timeout: 90000 });
  const result = {
    asked, before, after: toPeer(sent), problems, status: await page.locator("#status").innerText(), title: await page.locator("#answer-title").textContent(),
    findings: await page.locator("#findings li").evaluateAll((all) => all.map((one) => `${one.dataset.verdict}: ${one.innerText.replace(/\s+/g, " ")}`)),
    steps: await page.locator("#log li").allInnerTexts(), register: sent.filter(({ url }) => /api\.prod\.legislation/.test(url)).length, model: sent.filter(({ url }) => /otari/.test(url)).length,
  };
  await page.screenshot({ path: `${folder}/partner-${answer}.jpg`, type: "jpeg", quality: 80, fullPage: true });
  if (answer === "allow") for (let down = 0; FILM && down < 12; down += 1) { await pause(page, 900); await page.mouse.wheel(0, 130); }
  await pause(page, 2000);
  await context.close();
  if (FILM && answer === "allow") await page.video().saveAs(`${folder}/partner.webm`);
  return result;
}

/** What the scripted model says next, from who is speaking and what the tools have returned. */
function next(system, tools, results) {
  if (/You help a student with an essay/.test(system)) {
    if (!results.length) return { call: tools.find((name) => /citecheck/.test(name)), args: { request: "Claim: An entity must notify the Commissioner of an eligible data breach within 72 hours. Citation: Privacy Act 1988 (Cth) s 26WK(2). What is the finding?" } };
    return { text: `CiteCheck AU replied: ${results.at(-1)}` };
  }
  if (!results.length) return { call: "website_check_citation", args: { citation: "Privacy Act 1988 (Cth) s 26WK(2)", claim: "An entity must notify the Commissioner of an eligible data breach within 72 hours." } };
  const meaning = results.at(-1).match(/"meaning":\s*"((?:[^"\\]|\\.)*)"/)?.[1] || "nothing came back";
  const why = results.at(-1).match(/"why":\s*\[\s*"((?:[^"\\]|\\.)*)"/)?.[1] || "";
  return { text: `${meaning} ${why}`.trim() };
}

async function talk() {
  const { context, page, sent, problems } = await begin();
  const turns = [];
  await page.route("https://api.otari.ai/**", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.fulfill({ status: 200, headers: { ...open, "content-type": "application/json" }, body: JSON.stringify({ data: [] }) });
    const body = JSON.parse(request.postData());
    const system = body.messages.filter((message) => message.role === "system").map((message) => message.content).join("\n");
    const step = next(system, (body.tools || []).map((tool) => tool.function.name), body.messages.filter((message) => message.role === "tool").map((message) => String(message.content)));
    turns.push(`${/essay/.test(system) && !/You run the desk/.test(system) ? "Essay Helper" : "CiteCheck AU"}: ${step.call ? `calls ${step.call}` : `says “${step.text.slice(0, 160)}”`}`);
    const delta = step.call ? { role: "assistant", tool_calls: [{ index: 0, id: `call_${turns.length}`, type: "function", function: { name: step.call, arguments: JSON.stringify(step.args) } }] } : { role: "assistant", content: step.text };
    const events = [{ delta, finish_reason: null }, { delta: {}, finish_reason: step.call ? "tool_calls" : "stop" }].map((choice) => `data: ${JSON.stringify({ id: "x", object: "chat.completion.chunk", model: body.model, choices: [{ index: 0, ...choice }] })}\n\n`);
    await route.fulfill({ status: 200, headers: { ...open, "content-type": "text/event-stream" }, body: `${events.join("")}data: [DONE]\n\n` });
  });
  await page.goto(HELPER);
  await page.click("#chat > summary");
  await page.locator('#agent-app input[placeholder*="API key"]').fill("placeholder-not-a-key");
  await page.getByRole("button", { name: "Save and start" }).click();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Put the draft in the chat" }).click();
  await page.getByRole("button", { name: "Send", exact: true }).click();
  const card = page.locator(".ns-consent");
  await card.waitFor({ timeout: 30000 });
  const before = toPeer(sent).length;
  await card.getByRole("button", { name: "Allow", exact: true }).click();
  await page.waitForFunction(() => /CiteCheck AU replied|has not been checked/.test(document.querySelector("#ns-msgs").innerText), null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.locator("#agent-app").screenshot({ path: `${folder}/partner-agents.jpg`, type: "jpeg", quality: 80 });
  const reply = (await page.locator("#ns-msgs .ns-msg.bot").last().innerText()).replace(/\s+/g, " ");
  // On localhost only, the runtime also keeps the key in a cookie, so this page's own files carry it.
  const result = { before, reply, turns, problems, keyLeaks: sent.filter(({ url, headers }) => !/^https:\/\/api\.otari\.ai|^http:\/\/localhost:8097/.test(url) && JSON.stringify(headers).includes("placeholder-not-a-key")).length };
  await context.close();
  return result;
}

const allowed = await call("allow");
console.log(`Card: ${allowed.asked}\nSteps:\n  ${allowed.steps.join("\n  ").replace(/\n(?! )/g, " ")}\n${allowed.title}\n  ${allowed.findings.join("\n  ")}\n`);
say(allowed.asked.includes(`${PEER}/`) && /citecheck_au/.test(allowed.asked) && /The draft, \d+ words/.test(allowed.asked), "the card names the site called, its network, and what it receives");
say(allowed.before === 0, "nothing is fetched from CiteCheck AU before the visitor agrees");
say(["agent-manifest.json", "bridge/action-bridge.html"].every((name) => allowed.after.some((path) => path.includes(name))), `after Allow, its manifest and bridge are opened at ${PEER}`);
say(allowed.findings.map((one) => one.split(":")[0]).join(" ") === "direct no_basis direct no_basis" && /72 hours/.test(allowed.findings[1]) && /No title/.test(allowed.findings[3]), `four citations checked by the other site: ${allowed.title}`);
say(allowed.register > 0 && allowed.model === 0, `the check read the Register (${allowed.register} requests) and asked no model`);
say(!allowed.problems.length, `${allowed.problems.length} errors on the page ${allowed.problems.slice(0, 2).join(" | ")}`);
const declined = await call("decline");
say(declined.after.length === 0 && /not been checked/.test(declined.status), `after Decline, nothing is fetched from CiteCheck AU: “${declined.status}”`);
if (!process.env.PEER) {
  const agents = await talk();
  console.log(`\nAgents:\n  ${agents.turns.join("\n  ")}\nReply: ${agents.reply}\n`);
  say(agents.before === 0 && agents.turns.some((turn) => turn.startsWith("CiteCheck AU: calls website_check_citation")), "through the agents: CiteCheck AU's own agent runs, after the visitor agrees, and calls its own check");
  say(/No basis found/.test(agents.reply) && /72 hours/.test(agents.reply), "the finding comes back to Essay Helper: No basis found, “72 hours”");
  say(agents.keyLeaks === 0 && !agents.problems.length, `no other site was sent the key, ${agents.problems.length} errors ${agents.problems.slice(0, 2).join(" | ")}`);
}
await browser.close();
server.kill();
console.log(failed ? `${failed} failed.` : "All as expected.");
process.exitCode = failed ? 1 : 0;
