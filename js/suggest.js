// Names of Acts under the citation field, as it is typed. Arrows and Enter choose, Escape closes.
// The name stays as typed until one is chosen.
import { nameTyped, suggested } from "./citation.js";
import { el } from "./dom.js";

export function suggestActs({ input, list, register, onPick }) {
  let options = [];
  let at = -1;
  let turn = 0;
  const close = () => { options = []; at = -1; list.hidden = true; input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-activedescendant"); };
  const pick = (i) => { input.value = options[i]; close(); input.focus(); onPick(); };
  const mark = (to) => {
    at = (to + options.length + 1) % (options.length + 1);
    [...list.children].forEach((node, i) => node.setAttribute("aria-selected", String(i === at)));
    if (at < options.length) input.setAttribute("aria-activedescendant", `suggestion-${at}`); else input.removeAttribute("aria-activedescendant");
  };
  const look = async () => {
    const mine = turn += 1;
    const typed = nameTyped(input.value);
    // With its jurisdiction in place, the name is finished.
    if (!typed || typed.name.length < 2 || /\(Cth\)/i.test(input.value)) { close(); return; }
    const found = await register.suggest(typed.name, 4).catch(() => []);
    // A newer letter, or the field left, makes this answer stale.
    if (mine !== turn || document.activeElement !== input) return;
    if (!found.length || found.some((one) => one.exact)) { close(); return; }
    options = found.map(({ name }) => suggested(name, typed));
    at = options.length;
    list.replaceChildren(...found.map(({ name, now }, i) => el("li", { id: `suggestion-${i}`, role: "option", "aria-selected": "false", onpointerdown: (event) => { event.preventDefault(); pick(i); } }, el("i", {}, name), " ", options[i].slice(name.length + 1), now && el("span", { class: "hint" }, ` now ${now}`))));
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };
  input.addEventListener("input", look);
  // The list takes up room above the Check button. Keep it until a click is over, so that the button stays where it was pressed.
  let pressed = false;
  window.addEventListener("pointerdown", () => { pressed = true; }, true);
  window.addEventListener("click", () => { pressed = false; if (document.activeElement !== input) close(); });
  input.addEventListener("blur", () => { turn += 1; if (!pressed) close(); });
  input.addEventListener("keydown", (event) => {
    if (list.hidden) return;
    if (event.key === "ArrowDown") mark(at + 1);
    else if (event.key === "ArrowUp") mark(at - 1);
    else if (event.key === "Escape") close();
    else if (event.key === "Enter" && at < options.length && !event.ctrlKey && !event.metaKey) pick(at);
    else { if (event.key === "Enter") { turn += 1; close(); } return; }
    event.preventDefault();
  });
}
