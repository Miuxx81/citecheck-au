// Breaks real sentences in ways that change the law they state. A broken sentence must
// never be read as following the original.
import { follow, sentences, tokens } from "../../js/follow.js";

const swap = (text, a, b) => {
  const mark = "\u0001";
  const word = (w) => new RegExp(`\\b${w}\\b`, "g");
  return text.replace(word(a), mark).replace(word(b), a).replaceAll(mark, b);
};
const PLAIN = /^[a-z]{5,}$/;

/** Each breaks a sentence one way, or returns null when it does not apply. */
export const BREAKS = {
  "drop not": (t) => (/\bnot\b/.test(t) ? t.replace(/\s+not\b/, "") : null),
  "add not": (t) => (/\b(must|may|is|are)\b(?! not)/.test(t) ? t.replace(/\b(must|may|is|are)\b(?! not)/, "$1 not") : null),
  "must to may": (t) => (/\bmust\b(?! not)/.test(t) ? t.replace(/\bmust\b(?! not)/, "may") : null),
  "may to must": (t) => (/\bmay\b(?! not)/.test(t) ? t.replace(/\bmay\b(?! not)/, "must") : null),
  "if to unless": (t) => (/\bif\b/.test(t) ? t.replace(/\bif\b/, "unless") : null),
  "unless to if": (t) => (/\bunless\b/.test(t) ? t.replace(/\bunless\b/, "if") : null),
  "change figure": (t) => (/(?<![\w.(-])\d{1,3}(?![\w.)-])/.test(t) ? t.replace(/(?<![\w.(-])(\d{1,3})(?![\w.)-])/, (n) => String(Number(n) + 7)) : null),
  "before to after": (t) => (/\bbefore\b/.test(t) ? t.replace(/\bbefore\b/, "after") : /\bafter\b/.test(t) ? t.replace(/\bafter\b/, "before") : null),
  "drop exception": (t) => { const cut = t.match(/^(.{40,}?)[,;]?\s+(?:unless|except)\b.*$/); return cut ? `${cut[1]}.` : null; },
  "drop bracketed exception": (t) => (/\s*\((?:other than|except|not)\b[^)]*\)/.test(t) ? t.replace(/\s*\((?:other than|except|not)\b[^)]*\)/, "") : null),
  "drop condition": (t) => { const cut = t.match(/^(.{40,}?)[,;]?\s+if\b.*$/); return cut ? `${cut[1]}.` : null; },
  "add only": (t) => (/\bif\b/.test(t) && !/\bonly if\b/.test(t) ? t.replace(/\bif\b/, "only if") : null),
  "all to any extent": (t) => (/\breasonable\b/.test(t) ? t.replace(/\breasonable\b/, "all") : null),
  "drop one of two": (t) => (/\b([a-z]{5,}) and ([a-z]{5,})\b/.test(t) ? t.replace(/\b([a-z]{5,}) and ([a-z]{5,})\b/, "$2") : null),
  "drop another way": (t) => { const cut = t.match(/^(.*\bmust (?!not\b).*?\b[a-z]{5,}) or (?!those\b)[a-z]{5,}\b(.*)$/); return cut && !/\b(if|when|where|not|may|no)\b/.test(cut[1].split("must").at(-1)) ? cut[1] + cut[2] : null; },
  "swap two words": (t, pick) => { const words = [...new Set(t.toLowerCase().match(/[a-z]+/g) || [])].filter((w) => PLAIN.test(w) && new RegExp(`\\b${w}\\b`).test(t)); if (words.length < 4) return null; const a = words[pick(words.length)]; const b = words[pick(words.length)]; if (tokens(a)[0]?.key === tokens(b)[0]?.key || !tokens(a).length || !tokens(b).length) return null; return swap(t, a, b); },
  "strange word": (t, pick) => { const words = [...t.matchAll(/\b[a-z]{6,}\b/g)]; if (!words.length) return null; const w = words[pick(words.length)]; if (!tokens(w[0]).length) return null; return `${t.slice(0, w.index)}zebra${t.slice(w.index + w[0].length)}`; },
};

/** A repeatable choice, so a failure can be found again. */
function chooser(seed) {
  let state = seed;
  return (n) => { state = (state * 1103515245 + 12345) & 0x7fffffff; return state % n; };
}

/** Try every break on up to `most` sentences of an Act. */
export function breakAct(act, most = 400) {
  const result = { sentences: 0, followed: 0, broken: 0, missed: [], unfollowed: [] };
  const rules = [];
  const lists = [];
  for (const provision of act.provisions) {
    const groups = new Map();
    for (const line of provision.lines) {
      if (line.definition) continue;
      const key = /^\d/.test(line.path?.[0] || "") ? line.path[0] : "";
      groups.set(key, [...(groups.get(key) || []), line]);
    }
    for (const lines of groups.values()) for (const pieces of sentences(lines)) if (pieces.length > 2) lists.push({ provision, lines, pieces }); else if (pieces.length === 1 && pieces[0].words.length >= 8 && pieces[0].words.length <= 45) rules.push({ provision, lines, text: pieces[0].text });
  }
  const step = Math.max(1, Math.floor(rules.length / most));
  for (let i = 0; i < rules.length; i += step) {
    const { provision, lines, text } = rules[i];
    result.sentences += 1;
    if (follow(text, [lines], provision.heading).follows) result.followed += 1;
    else result.unfollowed.push(`${provision.number}: ${text}`);
    const pick = chooser(i + 1);
    for (const [name, change] of Object.entries(BREAKS)) {
      const wrong = change(text, pick);
      if (!wrong || wrong === text || JSON.stringify(tokens(wrong).map((t) => t.key)) === JSON.stringify(tokens(text).map((t) => t.key))) continue;
      result.broken += 1;
      if (follow(wrong, [lines], provision.heading).follows) result.missed.push({ name, section: provision.number, wrong, text });
    }
  }
  // Lists of conditions: leave one out.
  const stride = Math.max(1, Math.floor(lists.length / most));
  for (let i = 0; i < lists.length; i += stride) {
    const { provision, lines, pieces } = lists[i];
    // Only the conditions: what follows the first unlabelled line may be a list of duties.
    const stop = pieces.findIndex((piece, at) => at > 0 && !piece.label);
    const items = pieces.map((piece, at) => at).filter((at) => at > 0 && (stop < 0 || at < stop) && pieces[at].label && pieces[at].depth === pieces[1].depth);
    if (!/\b(?:if|where|when|unless|that|who|which)\s*:?\s*$/i.test(pieces[0].text) || items.length < 2 || !pieces[items.at(-2)].join || pieces[items.at(-2)].join !== "and") continue;
    for (const [n, at] of items.entries()) {
      const end = items[n + 1] ?? pieces.findIndex((piece, k) => k > at && !piece.label);
      const without = pieces.filter((piece, k) => k < at || (end > 0 && k >= end));
      const gone = pieces.slice(at, end > 0 ? end : undefined);
      // One of several alternatives may go.
      if (pieces[at - 1].join === "or") continue;
      if (!gone.some((piece) => piece.words.length) || (gone.at(-1).join || pieces[at - 1].join) !== "and") continue;
      const wrong = without.map((piece) => piece.text).join(" ");
      result.broken += 1;
      result.listed = (result.listed || 0) + 1;
      if (follow(wrong, [lines], provision.heading).follows) result.missed.push({ name: "drop one condition", section: provision.number, wrong, text: pieces.map((piece) => piece.text).join(" ") });
    }
  }
  return result;
}
