// Opens the site in Chrome as a visitor would, against the live Register, with nothing
// stood in for. Needs the internet, Chrome and playwright-core.
//   node scripts/browser_live.mjs [address] [folder for pictures]
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [address = "", folder = "pictures"] = process.argv.slice(2);
const WANT = ["No basis found", "No basis found", "No basis found", "No basis found", "Directly supported", "Cannot verify"];
mkdirSync(folder, { recursive: true });
const server = address ? null : spawn("node", ["scripts/serve_site.mjs", ".", "--port", "8092"], { stdio: "ignore" });
if (server) await new Promise((done) => setTimeout(done, 1500));
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = 0;
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };

async function open(width, height) {
  const page = await (await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width > 600 ? 1.5 : 2 })).newPage();
  page.problems = [];
  page.register = [];
  page.on("pageerror", (error) => page.problems.push(error.message));
  page.on("console", (message) => message.type() === "error" && page.problems.push(message.text()));
  page.on("response", (reply) => { if (/legislation\.gov\.au/.test(reply.url())) page.register.push(reply.status()); });
  await page.goto(address || "http://127.0.0.1:8092/", { waitUntil: "load" });
  await page.waitForSelector("#samples button");
  return page;
}

async function finish(page) {
  await page.waitForFunction(() => !document.querySelector("#check-button").disabled, null, { timeout: 120000 });
  await page.waitForTimeout(400);
}

for (const [name, width, height] of [["desktop", 1280, 900], ["phone", 390, 844]]) {
  const page = await open(width, height);
  for (const [i, want] of WANT.entries()) {
    const button = page.locator("#samples button").nth(i);
    const label = await button.innerText();
    const began = Date.now();
    await button.click();
    await finish(page);
    const got = await page.locator("#result h2").first().innerText();
    say(got.includes(want), `${name}: “${label}” → ${got} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
    await page.locator("#result").screenshot({ path: `${folder}/${name}-${i + 1}.jpg`, type: "jpeg", quality: 80 });
  }
  // A right citation, a wrong section and a law that does not exist, pasted together.
  await page.locator("#samples button").nth(6).click();
  await finish(page);
  const three = await page.locator("#result .finding").evaluateAll((all) => all.map((one) => {
    const row = (label) => [...one.querySelectorAll("dt")].find((term) => term.textContent.startsWith(label))?.nextElementSibling;
    return { finding: one.querySelector("h2").textContent, citation: row("Citation")?.querySelector(".law")?.textContent, provision: row("Provision")?.querySelector(".law-text")?.textContent.slice(0, 90) || "", closer: row("Closer provision")?.querySelector("strong")?.textContent || "", links: [...row("Source")?.querySelectorAll("a") || []].map((link) => link.href) };
  }));
  for (const one of three) console.log(JSON.stringify(one));
  say(three.map((one) => one.finding).join("; ") === "Directly supported; No basis found; No basis found", `${name}: three footnotes → ${three.map((one) => one.finding).join("; ")}`);
  say(three.slice(0, 2).every((one) => one.provision && one.links.length === 2 && one.links.every((link) => /legislation\.gov\.au/.test(link))) && three.every((one) => one.citation), `${name}: text, links to the Register and AGLC4 form shown`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-7.jpg`, type: "jpeg", quality: 80 });
  if (name === "desktop") {
    await page.check('[name="mode"][value="one"]');
    await page.fill("#claim", "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.");
    await page.fill("#citation", "Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)");
    await page.click("#check-button");
    await finish(page);
    const got = await page.locator("#result h2").first().innerText();
    say(got.includes("Directly supported"), `${name}: typed in, CCA sch 2 s 18(1) → ${got}`);
    await page.locator("#result").screenshot({ path: `${folder}/${name}-typed.jpg`, type: "jpeg", quality: 80 });
  }
  const left = () => page.evaluate(async () => [localStorage.getItem("citecheck-au.desk.v1") !== null, (await caches.keys()).some((key) => key.startsWith("citecheck-"))].some(Boolean));
  say(!(await left()), `${name}: nothing is left on the computer by default`);
  await page.check("#keep");
  say(await left(), `${name}: checks are kept once “Keep checks on this computer” is ticked`);
  await page.uncheck("#keep");
  await page.waitForTimeout(300);
  say(!(await left()), `${name}: and removed when it is cleared`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  say(wide <= width, `${name}: page is ${wide} px wide on a ${width} px screen`);
  say(page.register.length > 0 && page.register.every((status) => status === 200), `${name}: ${page.register.length} answers from the live Register, statuses ${[...new Set(page.register)].join(", ")}`);
  say(!page.problems.length, `${name}: ${page.problems.length} errors in the console ${page.problems.slice(0, 3).join(" | ")}`);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `${folder}/${name}-page.jpg`, type: "jpeg", quality: 80, fullPage: true });
}
await browser.close();
server?.kill();
console.log(failed ? `${failed} failed.` : "All as expected.");
process.exitCode = failed ? 1 : 0;
