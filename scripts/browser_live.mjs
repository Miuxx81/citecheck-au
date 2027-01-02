// Opens the site in Chrome as a visitor would, against the live Register, with nothing
// stood in for. Needs the internet, Chrome and playwright-core.
//   node scripts/browser_live.mjs [address] [folder for pictures]
import { spawn } from "node:child_process";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const [address = "", folder = "pictures"] = process.argv.slice(2);
const WANT = ["No basis found", "No basis found", "Directly supported"];
const ACL = "Competition and Consumer Act 2010 (Cth) sch 2";
const MISLEADING = "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.";
// A right citation, a fair paraphrase, an invented rule under a real section number, and an invented Act.
const TYPED = [
  [`${ACL} s 18(1)`, MISLEADING, "Directly supported", true],
  [`${ACL} s 18(1)`, "It is unlawful for a person, in trade or commerce, to engage in conduct that is misleading or deceptive.", "Inferred", true],
  [`${ACL} s 99`, "A consumer may recover three times the amount of the loss or damage.", "No basis found", true],
  ["Artificial Intelligence (Safety) Act 2024 (Cth) s 5", "A developer must register a high-risk system.", "No basis found", false],
];
mkdirSync(folder, { recursive: true });
const server = address ? null : spawn("node", ["scripts/serve_site.mjs", ".", "--port", "8092"], { stdio: "ignore" });
if (server) await new Promise((done) => setTimeout(done, 1500));
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
let failed = 0;
const say = (ok, text) => { if (!ok) failed += 1; console.log(`${ok ? "ok  " : "FAIL"} ${text}`); };

async function open(width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: width > 600 ? 1.5 : 2 });
  if (process.env.STAND_IN) await (await import(process.env.STAND_IN)).default(context);
  const page = await context.newPage();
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
    const got = await page.locator("#result h2").first().textContent();
    say(got.includes(want), `${name}: “${label}” → ${got} (${((Date.now() - began) / 1000).toFixed(1)} s)`);
    await page.locator("#result").screenshot({ path: `${folder}/${name}-${i + 1}.jpg`, type: "jpeg", quality: 80 });
  }
  for (const [i, [citation, claim, want, hasText]] of TYPED.entries()) {
    await page.fill("#claim", claim);
    await page.fill("#citation", citation);
    await page.click("#check-button");
    await finish(page);
    const sheet = await page.locator("#result .finding").first().evaluate((one) => ({
      stamp: one.querySelector(".stamp")?.textContent, scale: [...one.querySelectorAll(".scale li")].map((item) => item.textContent).join("/"), exhibit: one.querySelector("figure:not(.closer) blockquote")?.textContent.length || 0,
      same: one.querySelectorAll(".proposition mark.same").length, none: one.querySelectorAll(".proposition mark.none").length, footnote: one.querySelector(".footnote i")?.textContent, notes: one.querySelector("aside")?.children.length || 0, sign: Boolean(one.querySelector(".sign form")), because: one.querySelector(".because")?.textContent,
    }));
    say(sheet.stamp === want && sheet.scale === "Directly supported/Inferred/No basis found/Cannot verify", `${name}: ${citation} → ${sheet.stamp}. ${sheet.because}`);
    say((hasText ? sheet.exhibit > 0 : /No title/.test(sheet.because)) && sheet.footnote && sheet.sign && (sheet.notes > 0 || want === "Directly supported"), `${name}:   exhibit ${sheet.exhibit} characters, ${sheet.same} runs in both, ${sheet.none} words not there, footnote, ${sheet.notes} notes, signature`);
    await page.locator("#result").screenshot({ path: `${folder}/${name}-typed-${i + 1}.jpg`, type: "jpeg", quality: 80 });
  }
  if (name === "desktop") {
    await page.fill("#claim", MISLEADING);
    await page.fill("#citation", `${ACL} s 18(1)`);
    await page.click("#check-button");
    await finish(page);
    await page.locator(".proposition mark.same").first().click();
    say(await page.locator("figure mark.lit").count() > 0, `${name}: pressing a word lights its counterpart in the provision`);
  }
  // A right citation, a wrong section and a law that does not exist, pasted together.
  await page.check('[name="mode"][value="list"]');
  await page.fill("#list", `${MISLEADING} | ${ACL} s 18(1).\n${MISLEADING} | Competition and Consumer Act 2010 (Cth) s 18.\nPrivacy Protection Act 1997 (Cth) s 12.`);
  await page.click("#check-button");
  await finish(page);
  const three = await page.locator("#result .finding").evaluateAll((all) => all.map((one) => ({
    number: one.querySelector(".number").textContent, finding: one.querySelector(".stamp").textContent, citation: one.querySelector(".footnote .law").textContent.replace("Copy", "").trim(), provision: one.querySelector("figure:not(.closer) blockquote")?.textContent.slice(0, 90) || "",
    closer: one.querySelector(".closer strong")?.textContent || "", links: [...one.querySelectorAll(".provenance a")].map((link) => link.href),
  })));
  for (const one of three) console.log(JSON.stringify(one));
  say(three.map((one) => one.finding).join("; ") === "Directly supported; No basis found; No basis found", `${name}: three footnotes → ${three.map((one) => one.finding).join("; ")}`);
  say(three.slice(0, 2).every((one) => one.provision && one.links.length === 2 && one.links.every((link) => /legislation\.gov\.au/.test(link))) && three.every((one) => one.citation), `${name}: text, links to the Register and AGLC4 form shown`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-three.jpg`, type: "jpeg", quality: 80 });
  // A list of every main kind of source, with "ibid" and "(n 5)". Only the Commonwealth Act is opened.
  await page.fill("#list", ["1 Mabo vs Queensland (No 2) (1992) 175 CLR 1, p 42.", "2 Ibid 45.", "3 Privacy Act 1988 (Cth) section 6(1).", "4 Ibid s 13G.", "5 Jane Citizen, \"Costs\" (2014) 35(2) MULR 123, 125.", "6 Retail Leases Act 2003 (Vic) s 52.", "7 Citizen, above n 5, 130.", "8 Citizen (n 40) 131.", "9 Notes from the seminar."].join("\n"));
  await page.click("#check-button");
  await finish(page);
  const entries = await page.locator("#result .entry").evaluateAll((all) => all.map((one) => `${one.querySelector(".number").textContent} ${one.dataset.kind} ${one.dataset.content}: ${one.querySelector(".law").textContent.replace(" Copy", "")}`));
  for (const one of entries) console.log(`  ${one}`);
  say(entries.map((one) => one.split(":")[0]).join("; ") === "1 reported format; 2 ibid format; 3 act checked; 4 ibid checked; 5 journal format; 6 stateAct format; 7 again format; 8 again format; 9 unclassified cannot", `${name}: nine footnotes sorted by kind, and content checked for the Commonwealth Act only`);
  say(entries[0].endsWith("Mabo v Queensland (No 2) (1992) 175 CLR 1, 42.") && entries[6].endsWith("Citizen (n 5) 130.") && entries[4].includes("Melbourne University Law Review"), `${name}: AGLC4 forms corrected`);
  const total = await page.locator(".summary tfoot tr").innerText();
  say(total.replace(/\s+/g, " ") === "Total 2 6 1 5", `${name}: count by kind and status: ${total.replace(/\s+/g, " ")}`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-footnotes.jpg`, type: "jpeg", quality: 80 });
  // A misspelt name: offered while typing, never swapped without asking.
  await page.check('[name="mode"][value="one"]');
  await page.fill("#claim", "");
  await page.fill("#citation", "");
  await page.locator("#citation").pressSequentially("privcy act s 6(1)");
  await page.waitForSelector("#suggestions li");
  const offered = await page.locator("#suggestions li").first().innerText();
  await page.click("#check-button");
  await finish(page);
  const unswapped = await page.locator("#result .stamp").textContent();
  await page.locator(".choices button").first().click();
  await finish(page);
  say(offered === "Privacy Act 1988 (Cth) s 6(1)" && unswapped === "Cannot verify" && /^No finding/.test(await page.locator("#result .stamp").textContent()) && (await page.inputValue("#citation")) === offered, `${name}: “privcy act” → ${unswapped}, offers ${offered}`);
  await page.click('nav [data-view="record"]');
  await page.locator(".open").last().click();
  say(await page.isChecked('[name="mode"][value="one"]') && (await page.inputValue("#citation")).includes("s 18"), `${name}: a check opened from the record fills the form with what was asked`);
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
