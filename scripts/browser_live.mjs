// Opens the site in Chrome as a visitor would, against the live Register, with nothing
// stood in for. Needs the internet, Chrome and playwright-core.
//   node scripts/browser_live.mjs [address] [folder for pictures]
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright-core";

const [address = "", folder = "pictures"] = process.argv.slice(2);
const ACL = "Competition and Consumer Act 2010 (Cth) sch 2";
const MISLEADING = "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.";
// A right citation, a fair paraphrase, an invented rule under a real section number, an invented Act, a wrong section, an exact quotation and a regulation.
const TYPED = [
  [`${ACL} s 18(1)`, MISLEADING, "Directly supported", true],
  [`${ACL} s 18(1)`, "It is unlawful for a person, in trade or commerce, to engage in conduct that is misleading or deceptive.", "Inferred", true],
  [`${ACL} s 99`, "A consumer may recover three times the amount of the loss or damage.", "No basis found", true],
  ["Artificial Intelligence (Safety) Act 2024 (Cth) s 5", "A developer must register a high-risk system.", "No basis found", false],
  ["Competition and Consumer Act 2010 (Cth) s 18", MISLEADING, "No basis found", true],
  ["Constitution s 92", "Trade among the States “shall be absolutely free”.", "Directly supported", true],
  ["Insolvency Practice Rules (Bankruptcy) 2016 (Cth) s 42-5", "", "No proposition", true],
];
const ESSAY = `An entity must notify the Commissioner of an eligible data breach within 72 hours: Privacy Act 1988 (Cth) s 26WK(2). A person must not, in trade or commerce, engage in conduct that is misleading or deceptive (Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)). In Mabo v Queensland (No 2) (1992) 175 CLR 1, the High Court held that native title survived.

The entity must give a copy of the statement to the Commissioner under the Privacy Act 1998 (Cth) s 26WK(2). This paragraph ends here.

Nobody should rely on the Artificial Intelligence (Safety) Act 2024 (Cth) s 5.`;
// An answer as AI assistants write it: bold, bullets, a list under an Act, and a table.
const ANSWER = `## Short answer
Yes, the company must notify.

**Privacy Act 1988 (Cth)**
- **s 26WK(2)**: an entity must give a copy of the statement to the Commissioner as soon as practicable
- **s 6(1)** – defines “personal information”

| Citation | What it says |
| --- | --- |
| Competition and Consumer Act 2010 (Cth) sch 2 s 18(1) | A person must not, in trade or commerce, engage in conduct that is misleading or deceptive |

*This is general information only.*`;
// Citations as people type them: with the sentence in front, without brackets or spaces, in other punctuation, with a letter missing.
const UNTIDY = [
  ["An entity must notify the Commissioner within 72 hours Privacy Act 1988 (Cth) s 26WK(2)", "Privacy Act 1988 (Cth) s 26WK(2)", "No basis found"],
  ["privacy act 1988 cth s26wk(2)", "Privacy Act 1988 (Cth) s 26WK(2)", "No proposition"],
  ["Privacy Act 1988（Cth）s 6（1）", "Privacy Act 1988 (Cth) s 6(1)", "No proposition"],
  ["Privcy Act 1988 (Cth) s 6(1)", "Privacy Act 1988 (Cth) s 6(1)", "No proposition"],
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
  await page.waitForSelector("nav [aria-current]", { state: "attached" });
  return page;
}

/** The results, as read from the page. */
const rows = (page) => page.locator("#result .row").evaluateAll((all) => all.map((one) => ({
  place: one.querySelector(".number").textContent, code: one.dataset.verdict, kind: one.dataset.kind, content: one.dataset.content, finding: one.closest(".group").querySelector("h2").textContent,
  claim: one.querySelector(".claim")?.textContent || "", cite: one.querySelector(".cited").textContent.replace(/ \d+ form corrections?$/, "").replace(/\.$/, ""), why: one.querySelector(".why").textContent, hidden: one.hidden,
})));
/** The named parts of the first opened result. */
const evidence = async (page) => await page.waitForSelector("#result .row[open] dt") && page.locator("#result .row[open]").first().evaluate((one) => Object.fromEntries([...one.querySelectorAll(".more > dl > dt")].map((name) => [name.textContent, { text: name.nextElementSibling.textContent, law: name.nextElementSibling.querySelector("blockquote")?.textContent.length || 0, links: [...name.nextElementSibling.querySelectorAll("a")].map((a) => a.href) }])));
const inOrder = (all) => [...all].sort((a, b) => Number(a.place.replace(/\D/g, "")) - Number(b.place.replace(/\D/g, "")));

async function finish(page) {
  await page.waitForFunction(() => !document.querySelector("#check-button").disabled, null, { timeout: 120000 });
  await page.waitForTimeout(400);
}

for (const [name, width, height] of [["desktop", 1280, 900], ["phone", 390, 844]]) {
  const page = await open(width, height);
  // The sample essay, as a visitor with nothing to hand sees it: one press from the first screen.
  const began = Date.now();
  await page.locator("[data-sample-essay]").first().click();
  await page.waitForSelector(".row");
  const first = Date.now() - began;
  await finish(page);
  const essay = await rows(page);
  for (const one of essay) console.log(`  ${one.finding} | ${one.place} | ${one.why}`);
  say(essay.map(({ code, place }) => `${code} ${place}`).join(", ") === "no_basis 1, no_basis 3, no_basis 4, no_basis 5, inferred 2, unverifiable 7, unverifiable 8, unverifiable 9, direct 6", `${name}: sample essay, nine citations under their findings. First result after ${(first / 1000).toFixed(1)} s, all after ${((Date.now() - began) / 1000).toFixed(1)} s`);
  const top = await page.evaluate(() => ({ bar: document.querySelector(".summary").getBoundingClientRect().top, row: document.querySelector(".row").getBoundingClientRect().top, high: innerHeight, open: document.querySelectorAll(".row[open]").length, rest: document.querySelector('.group[data-group="direct"]').open, counts: [...document.querySelectorAll(".counts button")].map((one) => one.textContent).join(", ") }));
  say(top.bar >= -2 && top.row < top.high * 0.75 && top.open === 1 && !top.rest && top.counts === "4 No basis found, 1 Inferred, 3 Cannot verify, 1 Directly supported, 4 Form to correct, 1 Wrong year", `${name}: the counts and the first problem are on the screen, its evidence open, what needs nothing closed (${JSON.stringify(top)})`);
  await page.screenshot({ path: `${folder}/${name}-sample.jpg`, type: "jpeg", quality: 80 });
  const [saved] = await Promise.all([page.waitForEvent("download"), page.click(".summary >> text=Save report")]);
  const report = readFileSync(await saved.path(), "utf8");
  say((report.match(/<article>/g) || []).length === 9 && /as soon as practicable/.test(report) && /\(Cth\) sch 2 s 18\(1\)/.test(report) && !/<script/.test(report), `${name}: the report holds all nine, with the provisions`);
  await page.check('[name="mode"][value="one"]');
  for (const [i, [citation, claim, want, hasText]] of TYPED.entries()) {
    await page.fill("#claim", claim);
    await page.fill("#citation", citation);
    await page.click("#check-button");
    await finish(page);
    const [one] = await rows(page);
    const parts = await evidence(page);
    const marks = await page.locator("#result .row[open] .claim mark").evaluateAll((all) => all.map((mark) => mark.className).join(" "));
    const law = (parts["The provision"] || parts["Provision cited"])?.law || 0;
    say(one.finding === want, `${name}: ${citation} → ${one.finding}. ${one.why}`);
    say((hasText ? law > 0 : /No title/.test(one.why)) && parts["AGLC4 form"] && parts.Source && Boolean(parts["Your decision"]) === (want !== "No proposition"), `${name}:   ${law} characters of the provision, marks: ${marks || "none"}, parts: ${Object.keys(parts).join(", ")}`);
    await page.locator("#result").screenshot({ path: `${folder}/${name}-typed-${i + 1}.jpg`, type: "jpeg", quality: 80 });
  }
  // A right citation, a wrong section and a law that does not exist, pasted together.
  await page.check('[name="mode"][value="list"]');
  await page.fill("#list", `${MISLEADING} | ${ACL} s 18(1).\n${MISLEADING} | Competition and Consumer Act 2010 (Cth) s 18.\nPrivacy Protection Act 1997 (Cth) s 12.`);
  await page.click("#check-button");
  await finish(page);
  const three = inOrder(await rows(page));
  say(three.map((one) => one.finding).join("; ") === "Directly supported; No basis found; No basis found", `${name}: three footnotes → ${three.map((one) => one.finding).join("; ")}`);
  const first3 = await evidence(page);
  say(first3["Provision cited"].law > 0 && /sch 2 s 18\(1\)/.test(first3["Closer provision"].text) && first3.Source.links.length === 2 && first3.Source.links.every((link) => /legislation\.gov\.au/.test(link)), `${name}: the first problem shows the provision, the closer one and links to the Register`);
  await page.click("text=Use sch 2 s 18(1)");
  await finish(page);
  say((await rows(page)).map((one) => one.finding).join("; ") === "No basis found; Directly supported; Directly supported", `${name}: “Use sch 2 s 18(1)” puts it in the text and checks again`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-three.jpg`, type: "jpeg", quality: 80 });
  // A list of every main kind of source, with "ibid" and "(n 5)". Only the Commonwealth Act is opened.
  await page.fill("#list", ["1 Mabo vs Queensland (No 2) (1992) 175 CLR 1, p 42.", "2 Ibid 45.", "3 Privacy Act 1988 (Cth) section 6(1).", "4 Ibid s 13G.", "5 Jane Citizen, \"Costs\" (2014) 35(2) MULR 123, 125.", "6 Retail Leases Act 2003 (Vic) s 52.", "7 Citizen, above n 5, 130.", "8 Citizen (n 40) 131.", "9 Notes from the seminar."].join("\n"));
  await page.click("#check-button");
  await finish(page);
  const entries = inOrder(await rows(page));
  for (const one of entries) console.log(`  ${one.place} ${one.kind} ${one.content}: ${one.cite}`);
  say(entries.map((one) => `${one.place} ${one.kind} ${one.content}`).join("; ") === "1 reported format; 2 ibid format; 3 act checked; 4 ibid checked; 5 journal format; 6 stateAct format; 7 again format; 8 again format; 9 unclassified cannot", `${name}: nine footnotes sorted by kind, and content checked for the Commonwealth Act only`);
  say(entries[0].cite.endsWith("Mabo v Queensland (No 2) (1992) 175 CLR 1, 42") && entries[6].cite.endsWith("Citizen (n 5) 130") && entries[4].cite.includes("Melbourne University Law Review"), `${name}: AGLC4 forms corrected`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-footnotes.jpg`, type: "jpeg", quality: 80 });
  // An essay: three citations in one paragraph, a wrong year, and an Act that does not exist.
  await page.fill("#list", ESSAY);
  await page.click("#check-button");
  await finish(page);
  const found = (await rows(page)).sort((a, b) => a.place.localeCompare(b.place));
  for (const one of found) console.log(`  ${one.place} | ${one.code} | ${one.cite} | ${one.claim}`);
  say(found.length === 5 && ["direct", "unverifiable"].every((code) => found.filter((one) => one.code === code).length === 1) && found.filter((one) => one.code === "no_basis").length === 3, `${name}: five citations found in the essay, each with its own finding`);
  const breach = found.find(({ cite }) => cite === "Privacy Act 1988 (Cth) s 26WK(2)");
  say(breach?.claim === "An entity must notify the Commissioner of an eligible data breach within 72 hours", `${name}: the proposition is kept apart from the Act's name`);
  await page.locator("#result .row[open]").evaluateAll((all) => all.forEach((one) => { one.open = false; }));
  await page.locator("#result .row", { hasText: "Privacy Act 1998" }).locator("summary").first().click();
  const other = (await evidence(page))["If you meant"].text;
  say(/Privacy Act 1988 \(Cth\) s 26WK\(2\)/.test(other) && /Directly supported|Inferred/i.test(other), `${name}: Privacy Act 1998 → ${other.replace(/\s+/g, " ")}`);
  const bar = await page.locator(".counts button").allInnerTexts();
  await page.click('[data-filter="no_basis"]');
  const bad = await page.locator("#result .row:visible").count();
  await page.click('[data-filter="year"]');
  const justOne = await page.locator("#result .row:visible").count();
  await page.click('[data-filter="year"]');
  say(bad === 3 && justOne === 1 && await page.locator("#result .row:not([hidden])").count() === 5, `${name}: ${bar.map((text) => text.replace(/\s+/g, " ")).join(", ")}. Pressing them leaves ${bad}, then ${justOne}`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-essay.jpg`, type: "jpeg", quality: 80 });
  await page.fill("#list", ANSWER);
  await page.click("#check-button");
  await finish(page);
  const answer = (await rows(page)).sort((a, b) => a.place.localeCompare(b.place));
  for (const one of answer) console.log(`  ${one.place} ${one.cite} [${one.code}]`);
  say(answer.length === 4 && answer.some(({ cite }) => /s 26WK\(2\)/.test(cite)) && answer.some(({ cite }) => /s 6\(1\)/.test(cite)) && answer.find(({ place }) => place === "Row 1")?.code === "direct", `${name}: an AI answer with a list under an Act and a table`);
  await page.locator("#result").screenshot({ path: `${folder}/${name}-answer.jpg`, type: "jpeg", quality: 80 });
  // A misspelt name is offered while typing. One that can be only one Act is read as that Act, and the page says so.
  await page.check('[name="mode"][value="one"]');
  await page.fill("#claim", "");
  await page.fill("#citation", "");
  await page.locator("#citation").pressSequentially("privcy act s 6(1)");
  await page.waitForSelector("#suggestions li");
  const offered = await page.locator("#suggestions li").first().innerText();
  for (const [typed, form, finding] of UNTIDY) {
    await page.fill("#claim", "");
    await page.fill("#citation", typed);
    await page.click("#check-button");
    await finish(page);
    const [one] = await rows(page);
    const got = [one.cite, one.finding];
    say(got[0] === form && got[1] === finding, `${name}: “${typed}” → ${got.join(" ")}`);
  }
  say(offered === "Privacy Act 1988 (Cth) s 6(1)", `${name}: “privcy act” offers ${offered}`);
  await page.click('nav [data-view="record"]');
  await page.locator("#desk-list .row", { hasText: "(Cth) s 18." }).last().locator("summary").first().click();
  await page.locator("#desk-list .row[open] >> text=Check again").click();
  await finish(page);
  say(await page.isChecked('[name="mode"][value="one"]') && (await page.inputValue("#citation")).includes("s 18"), `${name}: “Check again” in the record fills the form with what was asked`);
  await page.click('nav [data-view="record"]');
  const left = () => page.evaluate(async () => [localStorage.getItem("citecheck-au.desk.v1") !== null, (await caches.keys()).some((key) => key.startsWith("citecheck-"))].some(Boolean));
  say(!(await left()), `${name}: nothing is left on the computer by default`);
  await page.check("#keep");
  say(await left(), `${name}: checks are kept once “Keep checks on this computer” is ticked`);
  await page.uncheck("#keep");
  await page.waitForTimeout(300);
  say(!(await left()), `${name}: and removed when it is cleared`);
  await page.click('nav [data-view="check"]');
  const wide = await page.evaluate(() => document.documentElement.scrollWidth);
  say(wide <= width, `${name}: page is ${wide} px wide on a ${width} px screen`);
  say(page.register.length > 0 && page.register.every((status) => status === 200), `${name}: ${page.register.length} answers from the live Register, statuses ${[...new Set(page.register)].join(", ")}`);
  say(!page.problems.length, `${name}: ${page.problems.length} errors in the console ${page.problems.slice(0, 3).join(" | ")}`);
  await page.evaluate(() => scrollTo(0, 0));
  await page.screenshot({ path: `${folder}/${name}-page.jpg`, type: "jpeg", quality: 80, fullPage: true });
}
// The Register does not answer, and then it does.
{
  const page = await open(1280, 900);
  const stop = (route) => route.abort();
  await page.context().route(/legislation\.gov\.au/, stop);
  await page.locator("[data-sample-essay]").first().click();
  await finish(page);
  const down = await rows(page);
  const told = await page.locator(".summary .warn").innerText();
  say(inOrder(down).slice(0, 6).every((one) => one.code === "unverifiable") && /did not answer for 6 citations/.test(told), `Register down: “${told}”`);
  await page.context().unroute(/legislation\.gov\.au/, stop);
  await page.click("text=Check again");
  await finish(page);
  say((await rows(page)).filter((one) => one.code === "no_basis").length === 4, "Register back: “Check again” gives the findings");
}
await browser.close();
server?.kill();
console.log(failed ? `${failed} failed.` : "All as expected.");
process.exitCode = failed ? 1 : 0;
