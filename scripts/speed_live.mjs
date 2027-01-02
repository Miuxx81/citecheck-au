// Times checks in Chrome on the live Register, from the press to the last finding. Give it several
// addresses to compare versions of the site, with the same steps on each, turn about.
//   node scripts/speed_live.mjs before=http://127.0.0.1:8095/ now=http://127.0.0.1:8096/
import { chromium } from "playwright-core";

const sites = process.argv.slice(2).map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]);
const ROUNDS = Number(process.env.ROUNDS) || 5;
// Real footnotes on laws that the sample does not use.
const ESSAY = "A director must exercise their powers with care and diligence.[1] An employer must not dismiss an employee because of age.[2] A person must not reproduce a work without licence.[3]\n\n[1] Corporations Act 2001 (Cth) s 180(1).\n[2] Fair Work Act 2009 (Cth) s 351(1).\n[3] Copyright Act 1968 (Cth) s 36(1).";
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });

/** Press, and wait until the check is over. Measured in the page, so the test's own delay does not count. */
const press = (page, selector) => page.evaluate((selector) => new Promise((done) => {
  const began = performance.now();
  let first = 0;
  let started = false;
  const look = () => {
    const busy = document.querySelector("#check-button").disabled;
    started ||= busy;
    if (!first && document.querySelector("#result .row")) first = performance.now() - began;
    if (started && !busy && first) done([first, performance.now() - began]); else setTimeout(look, 2);
  };
  document.querySelector(selector).click();
  look();
}), selector);
const STEPS = {
  "Sample essay, after three seconds on the page": async (page) => { await page.mouse.move(300, 300); await page.mouse.move(420, 380); await page.waitForTimeout(3000); return press(page, "[data-sample-essay]"); },
  "Sample essay, pressed at once": (page) => press(page, "[data-sample-essay]"),
  "Own text, pressed two seconds after pasting": async (page) => { await page.fill("#list", ESSAY); await page.waitForTimeout(2000); return press(page, "#check-button"); },
  "Own text, pressed at once": async (page) => { await page.fill("#list", ESSAY); return press(page, "#check-button"); },
};
const times = {};
for (let round = 0; round < ROUNDS; round += 1) for (const [step, run] of Object.entries(STEPS)) for (const [site, address] of sites) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (process.env.STAND_IN) await (await import(process.env.STAND_IN)).default(context);
  const page = await context.newPage();
  await page.goto(address, { waitUntil: "load" });
  await page.waitForSelector("nav [aria-current]", { state: "attached" });
  const result = await run(page).catch((error) => { console.log(`${site}, ${step}: ${error.message.split("\n")[0]}`); return null; });
  if (result) ((times[step] ||= {})[site] ||= []).push(result);
  await context.close();
}
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log(`Middle of ${ROUNDS} runs, in milliseconds: first result, all results.`);
for (const [step, by] of Object.entries(times)) {
  const ends = sites.map(([site]) => [site, middle(by[site].map(([first]) => first)), middle(by[site].map(([, all]) => all))]);
  console.log(`${step}: ${ends.map(([site, first, all]) => `${site} ${Math.round(first)}, ${Math.round(all)}`).join("; ")}${ends.length > 1 ? `; ${(ends[0][2] / ends.at(-1)[2]).toFixed(1)} times as fast` : ""}   ${JSON.stringify(Object.fromEntries(Object.entries(by).map(([site, list]) => [site, list.map(([, all]) => Math.round(all))])))}`);
}
await browser.close();
