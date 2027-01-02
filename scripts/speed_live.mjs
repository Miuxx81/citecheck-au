// Times checks in Chrome on the live Register, from pressing Check to seeing the finding.
// Give it several addresses to compare versions of the site, with the same steps on each.
//   node scripts/speed_live.mjs old=http://127.0.0.1:8095/ new=http://127.0.0.1:8096/
import { chromium } from "playwright-core";

const sites = process.argv.slice(2).map((pair) => [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)]);
const ROUNDS = 3;
const ACTS = [["Privacy Act 1988 (Cth) s 26WK(2)", "Privacy Act 1988 (Cth) s 13G(1B)"], ["Corporations Act 2001 (Cth) s 180(1)", "Corporations Act 2001 (Cth) s 181(1)"]];
const CLAIM = "A director must exercise their powers with care and diligence.";
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });

/** Press Check and wait for a finding that was not there before. */
const press = (page) => page.evaluate(() => new Promise((done) => {
  const shown = () => document.querySelector("#result")?.textContent || "";
  const before = shown();
  const began = performance.now();
  const look = () => (document.querySelector("#result h2") && shown() !== before && !document.querySelector("#check-button").disabled ? done(performance.now() - began) : setTimeout(look, 2));
  document.querySelector("#check-button").click();
  look();
}));
const open = async (context, address) => { const page = await context.newPage(); await page.goto(address); await page.waitForSelector("#samples button", { state: "attached" }); const one = page.locator('[name="mode"][value="one"]'); if (await one.count()) await one.check(); if (await page.locator("#keep").count()) await page.check("#keep"); await page.waitForTimeout(1500); return page; };
const fill = async (page, citation) => { await page.fill("#claim", CLAIM); await page.fill("#citation", citation); };

const times = {};
const keep = (site, step, ms) => ((times[step] ||= {})[site] ||= []).push(ms);
for (let round = 0; round < ROUNDS; round += 1) {
  for (const [first, second] of ACTS) {
    for (const [site, address] of sites) {
      const law = first.split(" (")[0];
      const pasted = await browser.newContext();
      let page = await open(pasted, address);
      await fill(page, first);
      keep(site, `${law}: pasted and pressed at once`, await press(page));
      await fill(page, second);
      keep(site, `${law}: another section`, await press(page));
      await page.close();
      page = await open(pasted, address);
      await fill(page, first);
      keep(site, `${law}: next visit`, await press(page));
      await pasted.close();
      const typed = await browser.newContext();
      page = await open(typed, address);
      await page.fill("#citation", "");
      await page.locator("#citation").pressSequentially(first, { delay: 90 });
      await page.locator("#claim").pressSequentially(CLAIM, { delay: 90 });
      keep(site, `${law}: typed in`, await press(page));
      await typed.close();
    }
  }
}
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log(`Middle of ${ROUNDS} runs, in milliseconds.`);
for (const [step, by] of Object.entries(times)) {
  const result = sites.map(([site]) => [site, middle(by[site])]);
  const ratio = result.length > 1 ? `  ${(result[0][1] / result[1][1]).toFixed(1)} times as fast` : "";
  console.log(`${step.padEnd(56)}${result.map(([site, ms]) => `${site} ${Math.round(ms)}`.padEnd(14)).join("")}${ratio}   ${JSON.stringify(Object.fromEntries(Object.entries(by).map(([site, list]) => [site, list.map(Math.round)])))}`);
}
await browser.close();
