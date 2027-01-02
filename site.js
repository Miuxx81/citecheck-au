// Starts the assistant in the page's own section. The page works without it.
import { App } from "./js/app.js";
import { watchAnswers, wordsOf } from "./js/quote-guard.js";

const status = document.querySelector("#assistant-status");
const base = new URL("./", import.meta.url).href;
try {
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  watchAnswers(document.querySelector("#ns-msgs"), () => ({
    law: [...App.desk.checker.read, ...App.desk.items.flatMap((item) => wordsOf(item.report))],
    visitor: App.desk.items.map((item) => item.report.input.claim),
    findings: App.desk.items.map(({ id, report }) => ({ id, citation: report.input.citation, found: report.verdict.label })),
  }));
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "AI key needed. Add it under AI model settings." : "Ready.";
  // The key belongs to the settings, below the chat.
  for (const box of document.querySelectorAll('[data-ns-slot="settings"] details')) box.open = false;
  const first = document.querySelector("#ns-msgs .ns-msg.bot");
  if (first && !needsKey) first.textContent = "Enter a proposition and its citation, or a check number: C1 is [1].";
} catch (error) {
  status.textContent = "The assistant did not load. Checking still works.";
  console.error(error);
}
