// Checks what the assistant says in the chat. A model can put words in quotation marks that
// no Act contains, so the page looks for each quotation in the text it has read from the
// Register, and says so under the message when it is not there.
import { quoteAppears } from "./support.js";

const LEAST_WORDS = 4;

/** The quotations in a text, long enough to look for. */
export function quotations(text) {
  const found = [...String(text).matchAll(/“([^“”]{12,1200})”|"([^"\n]{12,1200})"/g)].map((match) => (match[1] || match[2]).trim());
  return [...new Set(found)].filter((quote) => quote.split(/\s+/).length >= LEAST_WORDS);
}

/** Everything in a report that an answer may quote: the law's text and the page's own findings. */
export function wordsOf(report) {
  return [
    report.text.map((line) => `${line.label || ""} ${line.text}`).join(" "),
    ...report.elsewhere.map((item) => item.text),
    [...(report.location?.trail || []), report.source?.name].filter(Boolean).join(" "),
    ...report.verdict.reasons, ...report.verdict.review, ...report.notices.map((notice) => notice.text),
    report.form?.corrected,
  ].filter(Boolean).map(String);
}

const inside = (quote, texts) => texts.some((text) => quoteAppears(quote.replace(/[.,;:]+$/, ""), text));

/**
 * Sort a message's quotations.
 *
 * :param message: The assistant's words.
 * :param sources: {law, visitor}. law is the text this page read from the Register, with
 *   the page's own findings. visitor is what the visitor typed.
 * :return: {unknown, yours}. unknown are in neither. yours are the visitor's words, not the law's.
 */
export function sortQuotations(message, { law, visitor }) {
  const unknown = [];
  const yours = [];
  for (const quote of quotations(message)) {
    if (inside(quote, law)) continue;
    (inside(quote, visitor) ? yours : unknown).push(quote);
  }
  return { unknown, yours };
}

/**
 * What the desk itself found for each check that an answer talks about, so an answer that
 * gets it wrong stands beside the finding.
 *
 * :param talk: The answer and the message it answers.
 * :param findings: [{id, citation, found}] from the desk, newest first.
 */
export function findingsNamed(talk, findings) {
  const said = talk.replace(/[*\s]+/g, " ").toLowerCase();
  const named = findings.filter(({ id, citation }) => new RegExp(`\\b${id}\\b`, "i").test(said) || (citation.length > 8 && said.includes(citation.replace(/\s+/g, " ").toLowerCase())));
  return named.slice(0, 3).map(({ id, found }) => `This page's own finding for ${id}: ${found}.`);
}

/** Watch a chat and keep a note under each answer: the desk's finding, and quotations it cannot find. */
export function watchAnswers(chat, sources) {
  const notes = new WeakMap();
  const look = () => {
    const typed = [...chat.querySelectorAll(".ns-msg.user")].map((node) => node.textContent);
    const known = sources();
    const answers = [...chat.querySelectorAll(".ns-msg.bot, .ns-msg.user")];
    for (const message of chat.querySelectorAll(".ns-msg.bot:not(.ns-turn-status):not(.ns-consent):not(.ns-linker)")) {
      const quoted = [...message.querySelectorAll("blockquote")].map((node) => ` “${node.textContent.replace(/["“”]/g, "").trim()}”`).join("");
      const { unknown, yours } = sortQuotations(message.textContent + quoted, { law: known.law, visitor: [...known.visitor, ...typed] });
      const asked = answers.slice(0, answers.indexOf(message)).reverse().find((node) => node.classList.contains("user"));
      const words = [
        ...(asked ? findingsNamed(`${asked.textContent} ${message.textContent}`, known.findings) : []),
        ...unknown.map((quote) => `Not in any text this page has read: “${quote}”. Do not rely on it.`),
        ...yours.map((quote) => `Your words, not the Act's: “${quote}”.`),
      ].join("\n");
      const old = notes.get(message);
      if ((old?.textContent || "") === words && (!words || old.isConnected)) continue;
      old?.remove();
      notes.delete(message);
      if (!words) continue;
      const note = document.createElement("div");
      note.className = `quote-note${unknown.length ? " unknown" : ""}`;
      note.setAttribute("role", "note");
      note.textContent = words;
      message.after(note);
      notes.set(message, note);
    }
  };
  let timer = 0;
  // Wait for a pause, because an answer arrives a few words at a time.
  const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(look, 700); });
  observer.observe(chat, { childList: true, subtree: true, characterData: true });
  return observer;
}
