// A model plays a user and works the site in Chrome. node review.mjs <model> <first task> <how many tasks>
import { chromium } from "playwright-core";
const [MODEL, FROM, COUNT] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const SITES = { A: "http://127.0.0.1:8095/", B: "http://127.0.0.1:8096/" };
const MISLEAD = "A person must not, in trade or commerce, engage in conduct that is misleading or deceptive.";
const TASKS = [
  { id: "figure", goal: `Your draft says: "An entity must notify the Commissioner of an eligible data breach within 72 hours." Its footnote is: Privacy Act 1988 (Cth) s 26WK(2). Use the site to check it. Then answer: does the Act say 72 hours, and if not, what does it say about timing?`, ok: /as soon as practicable/i },
  { id: "section", goal: `Your draft says: "${MISLEAD}" Its footnote is: Competition and Consumer Act 2010 (Cth) s 18. Use the site to check it. Then answer: which provision should the footnote cite?`, ok: /sch(?:edule)?\.? ?2/i },
  { id: "title", goal: `A chatbot gave you this citation: Privacy Protection Act 1997 (Cth) s 12. Use the site to find out whether this Act exists. Then answer: does it exist, and which Act might have been meant?`, ok: /Privacy Act 1988/i },
  { id: "form", goal: `Your footnote reads: privacy act 1988, Section 26WK (2). Use the site to get the citation in correct AGLC4 form. Then answer with the corrected citation only.`, ok: /Privacy Act 1988\*? ?\(Cth\) s 26WK\(2\)/ },
  { id: "list", goal: `You have three footnotes to check together. They are, one per line:\n${MISLEAD} | Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)\n${MISLEAD} | Competition and Consumer Act 2010 (Cth) s 18\nPrivacy Protection Act 1997 (Cth) s 12\nUse the site to check all three. Then answer: how many of the three does the site say have no basis?`, ok: /\b(?:2|two)\b/i },
  { id: "case", goal: `Your footnote is: Mabo v Queensland (No 2) [1992] HCA 23. Use the site to check it. Then answer: can this site tell you whether the case exists, yes or no, and why?`, ok: /\bno\b|cannot|can't|does not|not check|not open/i },
  { id: "must", goal: `Your draft says: "A court must have regard to the number of individuals affected by the interference with privacy." Its footnote is: Privacy Act 1988 (Cth) s 13G(1B). Use the site to check it. Then answer: what one word in the draft is wrong, and what does the Act say instead?`, ok: /\bmay\b/i },
  { id: "fuzzy", goal: `You remember an Australian law only roughly, as "extredition act", and you want section 5 of it. Type it into the site the way you remember it, and use the site to find its correct name. Then answer with the full, correct citation.`, ok: /Extradition Act 1988\*? ?\(Cth\) s 5\b/ },
  { id: "kinds", goal: `You have four footnotes, one per line:\n1 Mabo v Queensland (No 2) (1992) 175 CLR 1.\n2 Privacy Act 1988 (Cth) s 6(1).\n3 Jane Citizen, 'Costs' (2015) 38(2) Sydney Law Review 467.\n4 Ibid 470.\nUse the site to check all four together. Then answer with one footnote number: for which single footnote did the site compare the source itself with the official text, and not only look at how the citation is written?`, ok: { test: (text) => /\b2\b|second|privacy act/i.test(text) && !/\b[134]\b(?![(\d])|mabo|citizen|ibid/i.test(text.replace(/6\(1\)/g, "")) } },
  { id: "essay", goal: `This paragraph is from your essay:\n"An entity must notify the Commissioner of an eligible data breach within 72 hours: Privacy Act 1988 (Cth) s 26WK(2). ${MISLEAD.replace(/\.$/, "")} (Competition and Consumer Act 2010 (Cth) sch 2 s 18(1)). In Mabo v Queensland (No 2) (1992) 175 CLR 1, the High Court held that native title survived."\nPut the whole paragraph into the site at once and check it. Then answer: how many citations did the site find in it, and for which one does it say there is no basis?`, ok: { test: (text) => /\b(?:3|three)\b/i.test(text) && /privacy|26WK/i.test(text) } },
  { id: "year", goal: `Your draft says: "The entity must give a copy of the statement to the Commissioner." Its footnote is: Privacy Act 1998 (Cth) s 26WK(2). Use the site to check it. Then answer: what is wrong with the footnote, and does the provision you should have cited say what the draft says?`, ok: { test: (text) => /1988/.test(text) && /\byes\b|support|does say|says (?:so|this|what)|follow/i.test(text) } },
  { id: "decide", goal: `Check this citation: Constitution s 92, for the statement: Trade among the States “shall be absolutely free”. Then record your own decision on the site that it is directly supported, with the initials TK. Then answer: done.`, state: /TK/ },
];
const PEOPLE = [
  { who: "a second-year law student in Sydney, finishing an essay tonight", phone: false },
  { who: "a partner at a law firm, impatient, who reads only what matters", phone: false },
  { who: "a Chinese LLM student in Australia, whose English is good but not native", phone: true },
  { who: "an editor of a law journal who checks footnotes all day", phone: true },
];
const ACTION = { type: "object", properties: { thought: { type: "string" }, action: { type: "string", enum: ["click", "type", "choose", "scroll_down", "scroll_up", "answer"] }, id: { type: "integer" }, text: { type: "string" } }, required: ["thought", "action", "id", "text"] };
const mark = { type: "integer", minimum: 1, maximum: 5 };
const REVIEW = { type: "object", properties: Object.fromEntries(["easy", "clear", "lean", "exact"].flatMap((name) => [[`${name}_reason`, { type: "string" }], [name, mark]]).concat([["worst", { type: "string" }]])), required: ["easy_reason", "easy", "clear_reason", "clear", "lean_reason", "lean", "exact_reason", "exact", "worst"] };
const think = (messages, format) => ask1(messages, format).catch(() => ask1(messages, format));
async function ask1(messages, format) {
  const reply = await fetch("http://127.0.0.1:11434/api/chat", { method: "POST", body: JSON.stringify({ model: MODEL, messages, format, stream: false, options: { temperature: 0.4, seed: 7, num_ctx: 6144, num_predict: 420 } }), signal: AbortSignal.timeout(300000) });
  const { message, error } = await reply.json(); if (error) throw new Error(error);
  return JSON.parse(message.content);
}
/** What a person would see: the text in the window, and what can be pressed or filled there. */
const see = (page) => page.evaluate(() => {
  const inWindow = (node) => { const box = node.getBoundingClientRect(); return box.width > 1 && box.height > 1 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth && getComputedStyle(node).visibility !== "hidden"; };
  document.querySelectorAll("[data-n]").forEach((node) => node.removeAttribute("data-n"));
  const items = [...document.querySelectorAll("a[href],button,input,textarea,select,summary,[role=option]")].filter((node) => inWindow(node) && !node.disabled).slice(0, 45).map((node, i) => {
    node.dataset.n = i + 1;
    const label = (node.labels?.[0]?.innerText || node.getAttribute("aria-label") || node.innerText || node.placeholder || node.name || "").replace(/\s+/g, " ").trim().slice(0, 90);
    const kind = node.tagName === "A" ? "link" : node.tagName === "SELECT" ? `menu [${[...node.options].map((option) => option.text).join(" / ").slice(0, 120)}]` : node.tagName === "TEXTAREA" || /^(text|date|search|)$/.test(node.type) ? "box" : node.type === "radio" || node.type === "checkbox" ? `${node.type}${node.checked ? " (on)" : ""}` : "button";
    return `${i + 1}. ${kind}: ${label}${kind === "box" && node.value ? ` = "${node.value.slice(0, 160)}"` : ""}`;
  });
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let text = ""; let last = null;
  while (walk.nextNode()) { const node = walk.currentNode; const parent = node.parentElement; if (!node.data.trim()) { if (text && !text.endsWith(" ") && node.data) text += " "; continue; } if (!parent || parent.closest("script,style,option,[hidden]") || !inWindow(parent)) continue; const range = document.createRange(); range.selectNode(node); const box = range.getBoundingClientRect(); if (box.bottom < 0 || box.top > innerHeight) continue; const block = parent.closest("p,li,div,h1,h2,h3,dt,dd,label,button,td"); text += `${block !== last ? "\n" : ""}${node.data.replace(/\s+/g, " ")}`; last = block; }
  return { items, text: text.trim().slice(0, 3800), more: document.documentElement.scrollHeight - innerHeight - scrollY > 40 };
});
const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const kept = new Map();
for (const task of TASKS.slice(FROM, FROM + COUNT)) for (const [p, person] of PEOPLE.entries()) for (const site of (p % 2 ? ["A", "B"] : ["B", "A"])) {
  const began = Date.now(); const out = { model: MODEL, task: task.id, person: p, site, steps: 0, scrolls: 0, done: false, path: [] };
  const context = await browser.newContext({ viewport: person.phone ? { width: 390, height: 844 } : { width: 1280, height: 900 } });
  try {
    const page = await context.newPage(); page.setDefaultTimeout(15000);
    await page.route("https://api.prod.legislation.gov.au/**", async (route) => { try { const url = route.request().url(); if (!kept.has(url)) { const reply = await fetch(url, { signal: AbortSignal.timeout(60000) }); kept.set(url, { status: reply.status, body: Buffer.from(await reply.arrayBuffer()), headers: { "access-control-allow-origin": "*", "content-type": reply.headers.get("content-type") || "application/octet-stream" } }); } await route.fulfill(kept.get(url)); } catch { await route.abort().catch(() => {}); } });
    await page.goto(SITES[site]); await page.waitForTimeout(1500);
    const system = `You are ${person.who}. You are using a website you have never seen, on a ${person.phone ? "phone" : "laptop"}. Work like a real user: one action at a time. Each turn you see the text in the window and a numbered list of things you can press or fill.\nActions: click (id of a button, link, radio or checkbox), type (id of a box, and the text, which replaces what is in the box), choose (id of a menu, and the option's text), scroll_down, scroll_up, answer (text; ends the task). Use id 0 when no id is needed. Put only what you would really type in text. Answer only from what the site shows.`;
    const history = []; let answer = "";
    for (let step = 0; step < 12; step += 1) {
      const view = await see(page);
      const ask = `YOUR TASK\n${task.goal}\n\nWHAT YOU DID SO FAR\n${history.slice(-6).join("\n") || "Nothing yet."}\n\nTEXT IN THE WINDOW\n${view.text}\n\nTHINGS YOU CAN USE\n${view.items.join("\n")}\n${view.more ? "(The page goes on below.)" : "(This is the bottom of the page.)"}\n\n${step === 11 ? "This is your last turn: answer now." : "What do you do next?"}`;
      const move = await think([{ role: "system", content: system }, { role: "user", content: ask }], ACTION);
      out.steps += 1; out.path.push(`${move.action}${move.id ? ` ${move.id}` : ""}`);
      const name = view.items[move.id - 1]?.replace(/ = ".*/, "") || `number ${move.id}`;
      if (move.action === "answer") { answer = move.text; break; }
      const before = `${view.text}\n${view.items.join("\n")}`;
      const item = view.items[move.id - 1] || ""; const isBox = /^\d+\. box/.test(item); const isMenu = /^\d+\. menu/.test(item);
      try {
        const target = page.locator(`[data-n="${move.id}"]`);
        if (move.action.startsWith("scroll")) { out.scrolls += 1; await page.evaluate((down) => scrollBy(0, (down ? 0.8 : -0.8) * innerHeight), move.action === "scroll_down"); history.push(`- ${move.action.replace("_", "ed ")}`); await page.waitForTimeout(150); }
        else if (!item) { history.push(`- there is nothing numbered ${move.id}`); out.slips = (out.slips || 0) + 1; }
        else if (move.action === "choose" && isMenu) { await target.selectOption({ label: move.text }, { timeout: 4000 }); history.push(`- chose ${move.text} in ${name}`); }
        else if (move.action === "type" && !isBox) { history.push(`- ${name} is not a box to type in. The boxes are ${view.items.filter((each) => /^\d+\. box/.test(each)).map((each) => each.replace(/ = ".*/, "")).join("; ") || "not in this window"}`); out.slips = (out.slips || 0) + 1; }
        else if (move.action === "type") { await target.fill(move.text.slice(0, 1500), { timeout: 4000 }); await page.waitForTimeout(500); history.push(`- typed "${move.text.slice(0, 80)}" in ${name}`); }
        else { await target.click({ timeout: 4000 }); history.push(`- pressed ${name}`); await page.waitForFunction(() => !document.querySelector("#check-button")?.disabled, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(700); }
      } catch (error) { history.push(`- tried to ${move.action} ${name}, but it did not work`); out.slips = (out.slips || 0) + 1; }
      // A person sees when nothing happened.
      const now = await see(page); if (`${now.text}\n${now.items.join("\n")}` === before && !/not a box|nothing numbered|did not work/.test(history.at(-1))) { history[history.length - 1] += " (nothing changed)"; out.idle = (out.idle || 0) + 1; }
    }
    out.answer = answer.slice(0, 400);
    out.done = task.state ? await page.evaluate(() => [localStorage, sessionStorage].flatMap((store) => Object.keys(store).map((key) => store[key])).some((text) => { try { return (JSON.parse(text).items || []).some((item) => /^T\.?\s?K\.?$/i.test(item.decision?.by || "") && /^direct/i.test(item.decision?.verdict || "")); } catch { return false; } })) : task.ok.test(answer);
    const last = await see(page);
    out.review = await think([{ role: "system", content: `You are ${person.who}. You have just used a website to do a task. Judge the website, not yourself. Be critical: 3 is ordinary, 5 is rare. Give each reason in one short sentence about something you saw.` }, { role: "user", content: `The task: ${task.goal}\n\nWhat you did:\n${history.join("\n")}\n- answered: ${answer || "(gave up)"}\n\nThe last thing in the window:\n${last.text.slice(0, 2500)}\n\nScore 1 to 5:\neasy: I could tell at once what to do.\nclear: I understood the result.\nlean: nothing on the page was irrelevant to my task.\nexact: it reads like a precise legal tool, not marketing.\nworst: the one thing that got in my way most.` }], REVIEW);
  } catch (error) { out.error = error.message.slice(0, 200); }
  out.seconds = Math.round((Date.now() - began) / 1000); console.log(`RESULT ${JSON.stringify(out)}`); await context.close();
}
await browser.close();
