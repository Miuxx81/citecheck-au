// Fuzzy search of names: misspelt, shortened, out of order, as initials, or with a wrong or
// missing year. It only suggests. Nothing here changes a citation or says that a law exists.

const SMALL = new Set(["act", "the", "of", "and", "for", "a", "an", "to", "in", "on", "by", "with", "cth"]);
// Side Acts come after the principal one, unless they are asked for.
const SIDE = /\b(?:imposition|levy|levies|charges?|fees|rates?|collection|amendments?|repeal|transitional|consequential|application|agreement|agreements|loans?|bounty|bounties|excise|customs)\b/;
// The Acts most often cited, to settle ties: CCA is not the Crimes (Currency) Act.
const COMMON = ["administrative appeals", "administrative decisions judicial review", "acts interpretation", "anti money laundering and counter terrorism financing", "australian securities and investments commission", "bankruptcy", "competition and consumer", "copyright", "corporations", "crimes", "criminal code", "customs", "defence", "disability discrimination", "environment protection and biodiversity conservation", "evidence", "fair work", "family law", "federal court of australia", "freedom of information", "a new tax system goods and services tax", "income tax assessment", "insurance contracts", "judiciary", "migration", "native title", "patents", "personal property securities", "privacy", "racial discrimination", "sex discrimination", "age discrimination", "superannuation industry supervision", "taxation administration", "telecommunications interception and access", "trade marks", "trade practices", "social security", "online safety", "legislation", "australian human rights commission", "national consumer credit protection", "security of critical infrastructure", "designs", "extradition", "public service", "modern slavery", "aged care", "banking"];
// Names in use that no spelling rule would find.
const ALIASES = { cca: "Competition and Consumer Act 2010", acl: "Competition and Consumer Act 2010", "australian consumer law": "Competition and Consumer Act 2010", "corps": "Corporations Act 2001", tpa: "Trade Practices Act 1974", electoral: "Commonwealth Electoral Act 1918", crimes: "Crimes Act 1914" };

export const plainWords = (text) => text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’.]/g, "").replace(/&/g, " and ").match(/[a-z]+|\d+/g) || [];

/** Edits between two words, a swap of neighbours counting as one. Stops counting past the most allowed. */
export function distance(a, b, most = 2) {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    if (Math.min(...next) > most) return most + 1;
    [before, row] = [row, next];
  }
  return row[b.length];
}

const stem = (word) => (word.length > 3 ? word.replace(/(?:ies|y)$/, "i").replace(/s$/, "") : word);

/** How well a typed word fits a word of a name, from 0 to 1. */
function fit(typed, word) {
  if (typed === word) return 1;
  if (/^\d/.test(typed) || /^\d/.test(word)) return 0;
  if (stem(typed) === stem(word)) return 0.97;
  if (typed.length > 1 && word.startsWith(typed)) return typed.length > 2 ? 0.9 : 0.7;
  if (typed.length < 4) return 0;
  const allowed = typed.length < 5 ? 1 : typed.length < 9 ? 2 : 3;
  const most = Math.min(allowed, Math.floor(Math.max(typed.length, word.length) / 3));
  const edits = distance(typed, word, most);
  if (edits <= most) return typed[0] === word[0] ? 0.92 - 0.1 * edits : 0.8 - 0.14 * edits;
  // A misspelt beginning: "competiton" is complete, "compettit" is not.
  if (typed.length > 4 && word.length > typed.length) { const start = distance(typed, word.slice(0, typed.length), 1); if (start <= 1) return 0.75; }
  if (word.length > 3 && sound(typed) === sound(word)) return 0.72;
  // "cmptn", "regs": the letters in order, with the first and last.
  if (typed.length > 3 && typed[0] === word[0] && !/[aeiou]/.test(typed.slice(1)) && subsequence(typed, word)) return 0.6;
  return 0;
}
/** Words that sound alike: "copywrite" and "copyright", "fare" and "fair". */
const sound = (word) => word[0] + word.slice(1).replace(/wr/g, "r").replace(/gh/g, "").replace(/ph/g, "f").replace(/c(?=[eiy])/g, "s").replace(/ck|c|q/g, "k").replace(/z/g, "s").replace(/[aeiouyhw]/g, "").replace(/(.)\1+/g, "$1");
const subsequence = (short, long) => { let at = -1; return [...short].every((letter) => (at = long.indexOf(letter, at + 1)) >= 0); };

/** The initials a name goes by: "cca", "cc", "foi", "itaa". */
function initialsOf(name) {
  const out = new Set();
  const take = (text) => {
    const words = plainWords(text).filter((word) => !/^\d/.test(word) && word !== "act");
    if (words.length < 2) return;
    for (const list of [words, words.filter((word) => !SMALL.has(word))]) { const letters = list.map((word) => word[0]).join(""); if (letters.length > 1) { out.add(letters); out.add(`${letters}a`); } }
  };
  take(name);
  for (const [, inside] of name.matchAll(/\(([^()]+)\)/g)) take(inside);
  take(name.replace(/\([^()]*\)/g, " "));
  return out;
}

export class NameSearch {
  /** :param names: Names in full, such as "Privacy Act 1988". */
  constructor(names) {
    this.often = new Map();
    this.entries = names.map((name) => {
      const words = plainWords(name);
      for (const word of new Set(words)) this.often.set(word, (this.often.get(word) || 0) + 1);
      const text = words.filter((word) => word !== "act" && !/^\d{4}$/.test(word)).join(" ");
      return { name, words, year: words.findLast((word) => /^(?:18|19|20)\d\d$/.test(word)) || "", initials: initialsOf(name), side: SIDE.test(text), common: COMMON.includes(text) };
    });
    this.words = [...this.often.keys()];
  }

  /** "trademarks" is "trade marks", and "copy right" is "copyright". */
  respace(typed) {
    const known = (word) => this.often.has(word);
    const out = [];
    for (let i = 0; i < typed.length; i += 1) {
      const word = typed[i];
      if (typed[i + 1] && known(word + typed[i + 1]) && !(known(word) && known(typed[i + 1]))) { out.push(word + typed[i += 1]); continue; }
      let cut = 0;
      if (word.length > 6 && !known(word)) for (let at = 3; at < word.length - 2 && !cut; at += 1) if (known(word.slice(0, at)) && known(word.slice(at))) cut = at;
      if (cut) out.push(word.slice(0, cut), word.slice(cut)); else out.push(word);
    }
    return out;
  }

  weight(word) { return SMALL.has(word) ? 0.15 : Math.log(1 + this.entries.length / (this.often.get(word) || 1)); }

  /**
   * :return: [{name, score}], best first. A score of 1 is the name itself, apart from case,
   *   punctuation and a year that was not typed.
   */
  find(text, limit = 5) {
    const alias = ALIASES[plainWords(text).filter((word) => !/^(?:act|cth|\d+)$/.test(word)).join(" ")];
    // "ITAA97" and "ITAA 1997".
    let typed = plainWords(text);
    const year = typed.findLast((word) => /^(?:(?:18|19|20)\d\d|\d\d)$/.test(word)) || "";
    typed = this.respace(typed.filter((word) => word !== year && word !== "cth"));
    const initials = (typed.at(-1) === "act" ? typed.slice(0, -1) : typed).join("");
    const short = /^[a-z]{2,8}$/.test(initials) && typed.filter((word) => word !== "act").every((word) => word.length < 7) && (/[A-Z]{2}/.test(text) || initials.length < 6);
    const words = typed.filter((word) => !SMALL.has(word));
    if (!words.length && !short) return [];
    // Each typed word is compared once with every word that any name has.
    const fits = words.map((word) => new Map(this.words.map((other) => [other, fit(word, other)]).filter(([, score]) => score > 0)));
    const weights = words.map((word, i) => { const near = [...fits[i]].filter(([, score]) => score > 0.6).sort((a, b) => b[1] - a[1])[0]; return this.weight(near ? near[0] : word) + 0.3; });
    const asked = weights.reduce((sum, one) => sum + one, 0);
    const wantsSide = SIDE.test(typed.join(" "));
    const results = [];
    for (const entry of this.entries) {
      let score = 0;
      if (short && entry.initials.has(initials)) score = 0.93 + (entry.initials.has(`${initials}a`) ? 0.01 : 0);
      if (words.length) {
        const used = new Set();
        let got = 0;
        let order = 0;
        let last = -1;
        words.forEach((_, i) => {
          let best = 0;
          let at = -1;
          entry.words.forEach((other, j) => { const one = used.has(j) ? 0 : fits[i].get(other) || 0; if (one > best) { best = one; at = j; } });
          if (at < 0) return;
          used.add(at);
          got += best * weights[i];
          if (at > last) order += 1;
          last = at;
        });
        if (got > 0) {
          const all = entry.words.reduce((sum, word, j) => sum + (/^\d{4}$/.test(word) || SMALL.has(word) ? 0 : this.weight(word) + 0.3) * (used.has(j) ? 0 : 1), 0);
          // What was typed counts for more than what the name has besides.
          score = Math.max(score, (got / asked) * (0.78 + 0.18 * (asked / (asked + all)) + 0.04 * (order / words.length)));
        }
      }
      if (entry.name === alias) score = 1.05;
      if (score < 0.5) continue;
      if (year) score *= entry.year === year || (year.length === 2 && entry.year.endsWith(year)) ? 1 : 0.9;
      if (entry.side && !wantsSide) score -= 0.05;
      if (entry.common) score += 0.02;
      results.push({ name: entry.name, score: Math.min(score, 1), year: Number(entry.year) });
    }
    results.sort((a, b) => b.score - a.score || a.name.length - b.name.length || b.year - a.year);
    // Far weaker answers only distract.
    return results.filter((one) => one.score > results[0].score - 0.25).slice(0, limit).map(({ name, score }) => ({ name, score }));
  }
}

const yearOf = (name) => name.match(/\b(?:18|19|20)\d\d$/)?.[0] || "";
const nameKey = (text) => plainWords(text).join(" ").replace(/^the /, "");

/**
 * The names of Acts, to recognise one in running text. Each answer is the one Act it can be, or
 * null: a name that fits several Acts, or an Act of another year, is never picked.
 */
export class ActNames {
  constructor(names, search = new NameSearch(names)) {
    this.search = search;
    // Acts in force come first in the list, and keep a name that an older Act had with other punctuation.
    this.byKey = new Map([...names].reverse().flatMap((name) => [[nameKey(name), name], [`=${name.toLowerCase()}`, name]]));
    this.byName = new Map();
    this.byYear = new Map();
    for (const name of names) {
      const year = yearOf(name);
      const add = (map, key, value) => map.set(key, [...(map.get(key) || []), value]);
      add(this.byName, nameKey(name.slice(0, year ? -4 : undefined)), name);
      add(this.byYear, year, { name, words: plainWords(name) });
    }
  }

  /** The same name and year, whatever the capitals and punctuation. */
  exact(name) { return this.byKey.get(`=${name.toLowerCase().replace(/^the /, "")}`) || this.byKey.get(nameKey(name)) || null; }

  /** Acts with this name, of any year. */
  named(name) { return this.byName.get(nameKey(name)) || []; }

  /** One or two letters wrong, in an Act of the same year. */
  nearly(name) {
    const words = plainWords(name);
    const found = (this.byYear.get(yearOf(name)) || []).filter((entry) => entry.words.length === words.length).flatMap((entry) => {
      const edits = words.reduce((sum, word, i) => {
        if (word === entry.words[i]) return sum;
        const most = word.length < 4 || /^\d/.test(word) ? 0 : word.length < 8 ? 1 : 2;
        const wrong = most ? distance(word, entry.words[i], most) : 1;
        // Further off than that, it is another word and not a slip.
        return sum + (wrong > most ? 9 : wrong);
      }, 0);
      return edits > 0 && edits < 3 ? [[entry.name, edits, entry.words.join(" ")]] : [];
    }).sort((a, b) => a[1] - b[1]).filter(([, , key], i, all) => all.findIndex((other) => other[2] === key) === i);
    return found.length && found[0][1] < (found[1]?.[1] ?? 9) ? found[0][0] : null;
  }

  /** "CCA", "PPSA", "ITAA 1997", "FOI Act". */
  short(text) {
    const words = plainWords(text);
    const year = words.find((word) => /^(?:(?:18|19|20)\d\d|\d\d)$/.test(word)) || "";
    const letters = words.filter((word) => word !== year && word !== "act" && word !== "cth").join("");
    const fits = (name) => !year || yearOf(name).endsWith(year);
    const alias = ALIASES[letters];
    if (alias && letters.length < 5) return fits(alias) ? alias : null;
    if (letters.length < 2) return null;
    const all = this.search.entries.filter((entry) => entry.initials.has(letters) && fits(entry.name) && !entry.side);
    const common = all.filter((entry) => entry.common);
    return (all.length === 1 ? all : common.length === 1 ? common : [])[0]?.name || null;
  }
}

/** The one short name or code that a misspelt one is close to, or null when none or several are. */
export function nearestName(typed, names, most = Math.min(3, Math.floor(typed.length / 5) || 1)) {
  const key = (text) => plainWords(text).join(" ");
  const near = names.map((name) => [name, distance(key(typed), key(name), most)]).filter(([, edits]) => edits <= most).sort((a, b) => a[1] - b[1]);
  return near.length && near[0][1] > 0 && near[0][1] < (near[1]?.[1] ?? Infinity) ? near[0][0] : null;
}
