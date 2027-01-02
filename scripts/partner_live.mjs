// One agent site calls another across the web. Essay Helper is served from this computer, so it
// is a different origin from the published CiteCheck AU, which it calls. The consent card, the
// fetching of the other site's network, its bridge, its check and the Register are all real.
// The model is a script, so the run is repeatable and needs no key. It stands in only for the
// model's choice of words: the finding comes from CiteCheck AU's own code.
//   node scripts/partner_live.mjs [folder for pictures]
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const PEER = "https://miuxx81.github.io";
const folder = process.argv[2] || "pictures";
mkdirSync(folder, { recursive: true });
const server = spawn("node", ["scripts/serve_site.mjs", ".", "--port", "8097"], { stdio: "ignore" });
await new Promise((done) => setTimeout(done, 1500));
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = 0;
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };
const open = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };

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

async function visit(answer) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (process.env.STAND_IN) await (await import(process.env.STAND_IN)).default(context);
  const page = await context.newPage();
  const sent = [];
  const turns = [];
  const problems = [];
  context.on("request", (request) => sent.push({ url: request.url(), headers: request.headers(), at: turns.length }));
  page.on("pageerror", (error) => problems.push(error.message));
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
  await page.goto("http://localhost:8097/essay-helper/");
  await page.locator('#agent-app input[placeholder*="API key"]').fill("placeholder-not-a-key");
  await page.getByRole("button", { name: "Save and start" }).click();
  await page.waitForTimeout(2500);
  await page.getByRole("button", { name: "Put in chat" }).click();
  await page.getByRole("button", { name: "Send" }).click();
  const card = page.locator(".ns-consent");
  await card.waitFor({ timeout: 30000 });
  const asked = (await card.innerText()).replace(/\s+/g, " ");
  const toPeer = () => sent.filter(({ url }) => url.startsWith(PEER)).map(({ url }) => url.slice(PEER.length));
  const before = toPeer().length;
  await page.screenshot({ path: `${folder}/partner-asks.jpg`, type: "jpeg", quality: 80 });
  await card.getByRole("button", { name: answer, exact: true }).click();
  await page.waitForFunction(() => /CiteCheck AU replied|has not been checked/.test(document.querySelector("#ns-msgs").innerText), null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${folder}/partner-${answer.toLowerCase()}.jpg`, type: "jpeg", quality: 80 });
  const reply = (await page.locator("#ns-msgs .ns-msg.bot").last().innerText()).replace(/\s+/g, " ");
  // On localhost only, the runtime also keeps the key in a cookie, so this page's own files carry it.
  const result = { asked, before, after: toPeer(), reply, turns, problems, register: sent.filter(({ url }) => /api\.prod\.legislation/.test(url)).length, keyLeaks: sent.filter(({ url, headers }) => !/^https:\/\/api\.otari\.ai|^http:\/\/localhost:8097/.test(url) && JSON.stringify(headers).includes("placeholder-not-a-key")).length };
  await context.close();
  return result;
}

const allowed = await visit("Allow");
console.log(`Card: ${allowed.asked}\nFetched from ${PEER} after Allow:\n  ${[...new Set(allowed.after)].join("\n  ")}\nTurns:\n  ${allowed.turns.join("\n  ")}\nReply: ${allowed.reply}\n`);
say(/CiteCheck AU/.test(allowed.asked) && /miuxx81\.github\.io/.test(allowed.asked), "the card names CiteCheck AU and its address");
say(allowed.before === 0, "nothing is fetched from CiteCheck AU before the visitor agrees");
say(["agent-manifest.json", "citecheck_au.network.json", "bridge/action-bridge.html"].every((name) => allowed.after.some((path) => path.includes(name))), "after Allow, its manifest, network and bridge are fetched from the public site");
say(allowed.turns.some((turn) => turn.startsWith("CiteCheck AU: calls website_check_citation")), "CiteCheck AU's own agent runs and calls its own check");
say(allowed.register > 0, `the check read the Register (${allowed.register} requests)`);
say(/No basis found/.test(allowed.reply) && /72 hours/.test(allowed.reply), "the finding comes back to Essay Helper: No basis found, “72 hours”");
say(allowed.keyLeaks === 0, "no other site was sent the key");
say(!allowed.problems.length, `${allowed.problems.length} errors on the page ${allowed.problems.slice(0, 2).join(" | ")}`);
const declined = await visit("Decline");
console.log(`\nAfter Decline: ${declined.reply}`);
say(declined.after.length === 0, "after Decline, nothing is fetched from CiteCheck AU");
await browser.close();
server.kill();
console.log(failed ? `${failed} failed.` : "All as expected.");
process.exitCode = failed ? 1 : 0;
