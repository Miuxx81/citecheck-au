// Small helpers for building the page. Text is always set as text, so nothing from a source runs as code.

export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (name.startsWith("on")) node.addEventListener(name.slice(2), value);
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(name, value === true ? "" : value);
  }
  node.append(...children.flat(3).filter((child) => child || child === 0));
  return node;
}
export const button = (text, onclick, attributes = {}) => el("button", { type: "button", onclick, ...attributes }, text);
export const link = (url, label) => url && el("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, label);

/** A citation with its italics. Details it lacks, such as {publisher}, stand out. */
export const written = (runs) => runs.map(({ text, italic }) => {
  const parts = text.split(/(\{[^{}]+\})/).map((part) => (part[0] === "{" ? el("span", { class: "gap", title: "Detail to add" }, part) : part));
  return italic ? el("i", {}, parts) : parts;
});
export const ending = (runs) => (/[.?!]$/.test(runs.at(-1)?.text || "") ? "" : ".");

/** Copy paragraphs with their italics, as rich text and as plain text. */
export const copies = (paragraphs, label = "Copy") => button(label, async ({ target }) => {
  const nodes = paragraphs().map((children) => el("p", {}, children));
  const bodies = { "text/plain": nodes.map((node) => node.textContent).join("\n"), "text/html": nodes.map((node) => node.outerHTML.replace(/ class="gap" title="[^"]*"/g, "")).join("") };
  try {
    await navigator.clipboard.write([new ClipboardItem(Object.fromEntries(Object.entries(bodies).map(([type, body]) => [type, new Blob([body], { type })])))]);
    target.textContent = "Copied";
  } catch {
    target.textContent = "Blocked by the browser";
  }
  setTimeout(() => { target.textContent = label; }, 2500);
}, { class: label === "Copy" ? "plain" : null });

/** Text on the clipboard or in a page, with its italics between asterisks. Null when it has none. */
export function withItalics(html) {
  const body = new DOMParser().parseFromString(html, "text/html").body;
  let found = false;
  const read = (node, italic) => {
    if (node.nodeType === 3) return node.data.replace(/\s+/g, " ");
    if (node.nodeType !== 1 || /^(?:STYLE|SCRIPT)$/.test(node.tagName)) return "";
    if (node.tagName === "BR") return "\n";
    const on = /^(?:I|EM|CITE)$/.test(node.tagName) || /font-style:\s*italic/i.test(node.getAttribute("style") || "");
    let inside = [...node.childNodes].map((child) => read(child, italic || on)).join("");
    if (on && !italic && inside.trim()) { found = true; inside = inside.replace(/^(\s*)([\s\S]*?)(\s*)$/, "$1*$2*$3"); }
    return /^(?:P|DIV|LI|TR|H\d)$/.test(node.tagName) ? `\n${inside}\n` : inside;
  };
  const text = read(body, false).replace(/\*(\s*)\*/g, "$1").replace(/[ \t]*\n\s*/g, "\n").trim();
  return found ? text : null;
}
