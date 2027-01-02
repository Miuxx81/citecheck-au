// A second, very small agent site. It has one agent and one tool: CiteCheck AU's network.
import { boot } from "../runtime/index.js";

const status = document.querySelector("#assistant-status");
const base = new URL("./", import.meta.url).href;
document.querySelector("#draft-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const box = document.querySelector("#ns-input");
  if (!box) return;
  box.value = `Check the citation in this draft: ${document.querySelector("#draft").value}`;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
});
try {
  await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("../runtime/sandbox-worker.js", base).href });
  status.textContent = "";
} catch (error) {
  status.textContent = "The assistant did not load.";
  console.error(error);
}
