// Essay Helper: a second, separate agent site. It has no law and no checking code of its own.
// It reads CiteCheck AU's published manifest, opens the bridge named there, and calls one of the
// reads that the bridge offers. Both are parts of the contest's runtime, which is used unchanged.
// The whole call runs without a key, because it needs no model. The chat below it does.
import { ActionBridgeClient, sameOriginAsset } from "../runtime/action-transport.js";
import { manifestAllowsPeer } from "../runtime/engine.js";
import { randomUuid } from "../runtime/web-crypto.js";

const $ = (selector) => document.querySelector(selector);
const base = new URL("./", import.meta.url).href;
const read = async (url) => { const reply = await fetch(url, { credentials: "omit" }); if (!reply.ok) throw new Error(`${url} answered ${reply.status}.`); return reply.json(); };
const el = (tag, attributes, ...children) => { const node = Object.assign(document.createElement(tag), attributes); node.append(...children.filter(Boolean)); return node; };

/** The peer is the one tool that this site's own network declares, so the page and the agent call the same site. */
async function peerOf() {
  const own = await read(new URL("agent-manifest.json", base));
  const network = await read(new URL(own.networks[0].hocon, base));
  let address = network.tools[0].tools.find((tool) => /^https?:/.test(tool));
  // For tests on this computer only: call a copy of CiteCheck AU that is served here too.
  const other = location.hostname === "localhost" && new URLSearchParams(location.search).get("peer");
  if (other) address = `${other.replace(/\/$/, "")}/${address.split("/").at(-1)}`;
  if (!manifestAllowsPeer(address, own, new Set(other ? [new URL(address).origin] : []))) throw new Error(`This site's manifest does not allow calls to ${new URL(address).origin}.`);
  return { folder: address.slice(0, address.lastIndexOf("/") + 1), name: address.split("/").at(-1), origin: new URL(address).origin };
}

/** Ask before the first contact: who is called, what it gets, and why. */
function allowed(peer, text) {
  $("#consent-origin").textContent = peer.folder;
  $("#consent-network").textContent = peer.name;
  $("#consent-what").textContent = `The draft, ${text.split(/\s+/).length} words.`;
  const dialog = $("#consent");
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => { dialog.addEventListener("close", () => resolve(dialog.returnValue === "allow"), { once: true }); });
}

let began = 0;
const note = (...words) => $("#log").append(el("li", {}, el("time", {}, `${((performance.now() - began) / 1000).toFixed(2)} s`), el("span", {}, ...words)));
const code = (text) => el("code", {}, text);

function show(reply) {
  const { no_basis: none, inferred, direct } = reply.findings;
  $("#answer-title").textContent = reply.citations ? `${reply.citations} ${reply.citations === 1 ? "citation" : "citations"}: ${none} with no basis found, ${inferred} inferred, ${direct} directly supported` : "No citation was found in this draft";
  $("#findings").replaceChildren(...reply.results.map((one) => {
    const item = el("li", {}, el("p", { className: "finding" }, one.finding), one.claim && el("p", { className: "claim" }, one.claim), el("p", {}, one.corrected || one.citation), el("p", {}, one.why),
      one.instead && el("p", {}, `Instead: ${one.instead}`), one.link && el("p", {}, el("a", { href: one.link, target: "_blank", rel: "noopener noreferrer" }, "Official text")));
    item.dataset.verdict = one.verdict;
    return item;
  }));
  $("#answer").hidden = false;
  $("#answer").focus({ preventScroll: true });
  $("#answer").scrollIntoView({ block: "start" });
}

async function ask() {
  const text = $("#draft").value.trim();
  if (text.length < 3) { $("#status").textContent = "Write a draft first."; return; }
  const peer = await peerOf();
  if (!await allowed(peer, text)) { $("#status").textContent = "Declined. CiteCheck AU was not contacted, and the citations have not been checked."; return; }
  began = performance.now();
  $("#log").replaceChildren();
  $("#raw").textContent = "";
  $("#log-section").hidden = false;
  $("#same").hidden = peer.origin !== location.origin;
  $("#same").textContent = "At this address both sites share one origin. The steps are the same from any other address.";
  $("#status").textContent = "Asking CiteCheck AU…";
  note("You allowed contact with ", code(peer.origin), ".");
  const manifest = await read(new URL("agent-manifest.json", peer.folder));
  const network = manifest.networks.find((one) => one.name === peer.name);
  if (!network) throw new Error(`${peer.folder} publishes no network named ${peer.name}.`);
  note("Read ", code(`${peer.folder}agent-manifest.json`), `. It publishes the network “${network.name}”, led by “${network.front_man}”.`);
  const bridge = new ActionBridgeClient(sameOriginAsset(peer.folder, manifest.actions.bridge), manifest.brand);
  try {
    await bridge.connect();
    const offered = await bridge.request("catalog");
    note("Opened its bridge, a hidden page on ", code(peer.origin), ". It offers ", ...offered.flatMap(({ name }, i) => [i ? ", " : "", code(name)]), ".");
    const tool = offered.find(({ name, effect }) => name === "check_text" && effect === "read");
    if (!tool) throw new Error("CiteCheck AU does not offer check_text.");
    const request = { name: tool.name, args: { text }, requestId: randomUuid() };
    note("Called ", code("check_text"), " with the draft.");
    const reply = await bridge.request("execute", request);
    note(`CiteCheck AU read the Register and returned ${reply.citations} ${reply.citations === 1 ? "finding" : "findings"}.`);
    $("#raw").textContent = `${JSON.stringify(request, null, 2)}\n\n${JSON.stringify(reply, null, 2)}`;
    show(reply);
    $("#status").textContent = "";
  } finally { bridge.dispose(); }
}

$("#draft-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("#ask").disabled = true;
  try { await ask(); } catch (error) { console.error(error); $("#status").textContent = `The citations have not been checked. ${error.message}`; }
  $("#ask").disabled = false;
});

// The same question through this site's agent. It needs a model, so it needs the visitor's key.
// Saving a key loads the page again, so an open chat is opened again too.
const memory = { get: () => { try { return sessionStorage.getItem("chat-open") === "yes"; } catch { return false; } }, set: (open) => { try { sessionStorage.setItem("chat-open", open ? "yes" : "no"); } catch { /* Private windows may refuse. The chat then starts closed. */ } } };
let started = null;
$("#chat").addEventListener("toggle", () => {
  memory.set($("#chat").open);
  if (!$("#chat").open) return;
  started ??= import("../runtime/index.js").then(({ boot }) => boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("../runtime/sandbox-worker.js", base).href })).catch((error) => { console.error(error); $("#assistant-status").textContent = "The assistant did not load."; });
});
$("#to-chat").addEventListener("click", () => {
  const box = $("#ns-input");
  if (!box) return;
  box.value = `Check the citations in this draft: ${$("#draft").value}`;
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus();
});
if (memory.get()) { $("#chat").open = true; $("#chat").scrollIntoView(); }
