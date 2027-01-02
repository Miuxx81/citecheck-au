// Is the published site working? Opens it as a visitor would, runs the sample essay, and calls it
// from Essay Helper. Takes about ten seconds.
//   node scripts/smoke.mjs [address]
// Ends with 0 when all is well, 1 when the site is at fault, and 2 when only the Register does not
// answer. In that case it makes sure that the page says so and gives no finding in its place.
import { chromium } from "playwright-core";

const address = process.argv[2] || "https://miuxx81.github.io/citecheck-au/";
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
if (process.env.STAND_IN) await (await import(process.env.STAND_IN)).default(context);
const faults = [];
let registerDown = false;
const say = (ok, text) => { if (!ok) faults.push(text); console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };
const page = await context.newPage();
page.on("pageerror", (error) => faults.push(error.message));
try {
  const began = Date.now();
  await page.goto(address, { waitUntil: "load", timeout: 30000 });
  await page.waitForSelector("nav [aria-current]", { state: "attached" });
  await page.locator("[data-sample-essay]").first().click();
  await page.waitForFunction(() => document.querySelectorAll("#result .row").length === 9 && !document.querySelector("#check-button").disabled, null, { timeout: 90000 });
  const found = Object.fromEntries(await page.locator("#result .row").evaluateAll((all) => all.map((one) => [one.querySelector(".number").textContent, [one.dataset.verdict, one.querySelector(".why").textContent]])));
  const codes = Object.values(found).map(([code]) => code).join(" ");
  const laws = [1, 2, 3, 6].map((number) => found[number]);
  registerDown = laws.some(([code, why]) => code === "unverifiable" && /Register|answer|connection/i.test(why));
  if (registerDown) say(laws.filter(([code]) => code === "unverifiable").every(([, why]) => why.length > 10), `the Register does not answer, and the page says so: “${laws.find(([code]) => code === "unverifiable")[1]}”`);
  else say(codes === "no_basis inferred no_basis no_basis no_basis direct unverifiable unverifiable unverifiable", `sample essay: ${codes} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
  if (!registerDown) {
    await page.goto(new URL("essay-helper/", address).href, { waitUntil: "load" });
    await page.click("#ask");
    await page.click('#consent button[value="allow"]');
    await page.waitForFunction(() => !document.querySelector("#answer").hidden || /not been checked/.test(document.querySelector("#status").textContent), null, { timeout: 90000 });
    const title = await page.locator("#answer-title").textContent();
    say(/^4 citations: 2 with no basis found/.test(title), `Essay Helper's call: ${title || await page.locator("#status").textContent()}`);
  }
} catch (error) { say(false, error.message.split("\n")[0]); }
await browser.close();
process.exitCode = faults.length ? 1 : registerDown ? 2 : 0;
console.log(["The site works.", "The site is at fault.", "The site works. The Register does not answer."][process.exitCode]);
