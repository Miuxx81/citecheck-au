// Checks what the assistant says in the chat. A model can put words in quotation marks that no
// Act contains, so the page looks for each quotation in the text it has read, and says so.
import { quoteAppears } from "./support.js";

/** The quotations in a text, long enough to look for. */
export const quotations = (text) => [...new Set([...String(text).matchAll(/“([^“”]{12,1200})”|"([^"\n]{12,1200})"/g)].map((match) => (match[1] || match[2]).trim()))].filter((quote) => quote.split(/\s+/).length >= 4);

/** Everything in a report that an answer may quote: the law's text and the page's own findings. */
export const wordsOf = ({ text, elsewhere, location, source, verdict, notices, form }) => [
  text.map((line) => `${line.label || ""} ${line.text}`).join(" "), ...elsewhere.map((item) => item.text), [...(location?.trail || []), source?.name].join(" "),
  ...verdict.reasons, ...verdict.review, ...notices.map((notice) => notice.text), form?.corrected,
].filter(Boolean).map(String);

const inside = (quote, texts) => texts.some((text) => quoteAppears(quote.replace(/[.,;:]+$/, ""), text));

/** Sort a message's quotations: unknown are in neither source, yours are the visitor's words, not the law's. */
export function sortQuotations(message, { law, visitor }) {
  const foreign = quotations(message).filter((quote) => !inside(quote, law));
  return { unknown: foreign.filter((quote) => !inside(quote, visitor)), yours: foreign.filter((quote) => inside(quote, visitor)) };
}

/** What the page found for each check an answer talks about, so an answer that gets it wrong stands beside it. */
export function findingsNamed(talk, findings) {
  const plain = (text) => text.replace(/[*\s]+/g, " ").toLowerCase();
  return findings.filter(({ id, citation }) => new RegExp(`\\b${id}\\b`, "i").test(talk) || (citation.length > 8 && plain(talk).includes(plain(citation)))).slice(0, 3).map(({ id, found }) => `Finding for ${id}: ${found}.`);
}

/** Watch a chat and keep a note under each answer: the finding, and quotations not in the text. */
export function watchAnswers(chat, sources) {
  const notes = new WeakMap();
  const look = () => {
    const known = sources();
    let asked = "";
    const typed = [...chat.querySelectorAll(".ns-msg.user")].map((node) => node.textContent);
    for (const message of chat.querySelectorAll(".ns-msg.user, .ns-msg.bot:not(.ns-turn-status):not(.ns-consent):not(.ns-linker)")) {
      if (message.classList.contains("user")) { asked = message.textContent; continue; }
      const quoted = [...message.querySelectorAll("blockquote")].map((node) => ` “${node.textContent.replace(/["“”]/g, "").trim()}”`).join("");
      const { unknown, yours } = sortQuotations(message.textContent + quoted, { law: known.law, visitor: [...known.visitor, ...typed] });
      const words = [
        ...(asked ? findingsNamed(`${asked} ${message.textContent}`, known.findings) : []),
        ...unknown.map((quote) => `Quotation not found in the text read: “${quote}”.`), ...yours.map((quote) => `From the proposition, not the Act: “${quote}”.`),
      ].join("\n");
      const note = notes.get(message) || Object.assign(document.createElement("div"), { role: "note" });
      if (note.textContent === words && (!words || note.isConnected)) continue;
      note.textContent = words;
      note.className = `quote-note${unknown.length ? " unknown" : ""}`;
      notes.set(message, note);
      if (words) message.after(note); else note.remove();
    }
  };
  let timer = 0;
  // Wait for a pause, because an answer arrives a few words at a time.
  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(look, 700); }).observe(chat, { childList: true, subtree: true, characterData: true });
}
