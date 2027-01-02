// Finds the citations in running text, and the proposition each one stands for. A law's name is
// cut by comparing it with the real names of Acts, so the words before it do not run into it.
// Nothing is looked up here, and an Act is only recognised when it can be no other.
import { CASE_AT, JURISDICTION_AT, parseCitation, readPinpoint, splitCitations } from "./citation.js";
import { PUBLISHER } from "./classify.js";

const YEAR = "(?:18|19|20)\\d\\d";
/** Full-width characters, book-title marks and missing spaces, as they come from other keyboards and from PDFs. */
export const withoutBold = (text) => text.replace(/\*\*\*(.+?)\*\*\*/g, "*$1*").replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1").replace(/`/g, "");
export const tidyInput = (text) => withoutBold(String(text ?? "")).replace(/[\uff01-\uff5e]/g, (sign) => String.fromCharCode(sign.charCodeAt(0) - 0xfee0)).replace(/[\u3000\u00a0\u202f\u2009]/g, " ").replace(/[\u200b\u00ad\ufeff]/g, "").replace(/[《》〈〉【]/g, "").replace(/】/g, " ").replace(/第\s*(\d+[A-Z]*(?:\([\dA-Za-z]+\))*)\s*条/g, " s $1 ").replace(/\)(?=[A-Za-z])/g, ") ").replace(/([\u4e00-\u9fff])(?=[A-Za-z(])/g, "$1 ").replace(/([A-Za-z\d)])(?=[\u4e00-\u9fff])/g, "$1 ").replace(/([\u4e00-\u9fff][,:;])(?=[A-Za-z\d(])/g, "$1 ").replace(/([\u4e00-\u9fff])[—–-]+(?=[A-Za-z])/g, "$1 — ").replace(/、/g, ", ").replace(/。/g, ". ").replace(/(?<=[a-z]{3}[.;][”’"]?)(?=[A-Z][a-z]+ )/g, " ")
  .replace(/\b(Act|Regulations?|Rules|Code)(?=(?:18|19|20)\d\d)/gi, "$1 ").replace(/((?:18|19|20)\d\d)\((?=[A-Za-z])/g, "$1 (").replace(/(\((?:Cth|NSW|Vic|Qld|SA|WA|Tas|ACT|NT)\.?\))(?=[a-z])/gi, "$1 ").replace(new RegExp(`\\b(Act|Regulations?|Rules|Code)\\s*\\((Cth|Commonwealth|NSW|Vic|Qld|SA|WA|Tas|ACT|NT)\\)\\s*(${YEAR})\\b`, "gi"), "$1 $3 ($2)").replace(/[ \t]+/g, " ").trim();

// "Regulatiosn", "Regultions", "Reggulations": one slip in the word still says where the name ends.
const SLIPS = ["Regulation", "Regulations"].flatMap((word) => Array.from(word.slice(1), (letter, i) => { const [before, after] = [word.slice(0, i + 1), word.slice(i + 2)]; return [before + after, before + letter + letter + after, before + after.slice(0, 1) + letter + after.slice(1)]; }).flat()).filter((word) => !/^Regulations?$/.test(word)).join("|");
const KIND = `Acts?|Regulations?|Rules|Code|Ordinance|Determination|Bill|Standards?|Instrument|Principles|${SLIPS}`;
// "Act (No 2) 1990", and "Rules (Bankruptcy) 2016".
const NUMBER_TITLE = "(?:\\s*\\(\\s*No\\.?\\s*\\d+\\s*\\)|(?<=Rules|Regulations)(?:\\s*\\([A-Z][^()]{1,60}\\))+)?";
const LAW = new RegExp(`\\b((?:${KIND})\\b${NUMBER_TITLE})\\*?,?\\s*[([]?\\s*(${YEAR})\\b[)\\]]?\\*?`, "gi");
const LAW_NO_YEAR = /\b((?:Act|Regulations?|Rules|Code)\b(?:\s*\(\s*No\.?\s*\d+\s*\)|(?<=Rules)\s*\((?!Cth\b)[A-Z][^()]{3,60}\)(?=[\s*]*(?:\(Cth\)|Cth\b|,|s)))?)\*?(?!\s*[([]?\s*(?:(?:18|19|20)\d\d|No\b)|(?:\s*\([A-Z][^()]{1,60}\))+,?\s*(?:18|19|20)\d\d)/gi;
const NAMED = /\b(?:the )?(Commonwealth of Australia Constitution Act(?! (?:18|19|20)\d\d)|(?:Australian |Commonwealth )?Constitution(?: of (?:Australia|the Commonwealth(?: of Australia)?))?)\b(?! Act\b)|\b(Aust(?:ralian|\.)? Consumer Law|ACL|Criminal Code(?=\s*\(Cth\)))\b/gi;
// "the Australian Consumer Law (Schedule 2 to the Competition and Consumer Act 2010 (Cth))", and the other way round.
const ACL_NAME = "(?:Australian Consumer Law|ACL)";
const CCA_NAME = "Competition and Consumer Act 2010(?:\\s*\\(Cth\\))?";
const ACL_IN_FULL = new RegExp(`\\b${ACL_NAME}\\s*[(,]\\s*(?:(?:being|as)\\s+)?(?:sch(?:edule)?\\.?\\s*2\\s*(?:to|of|in)\\s*(?:the\\s+)?)?${CCA_NAME}(?:,?\\s*sch(?:edule)?\\.?\\s*2)?\\s*\\)?|\\b${CCA_NAME},?\\s*sch(?:edule)?\\.?\\s*2\\s*\\(\\s*(?:the\\s+)?[‘'“"]?${ACL_NAME}[’'”"]?\\s*\\)(?=\\s*,?\\s*s)`, "gi");
const SHORT = /\b([A-Z]{2,}[A-Za-z]*(?:\/[A-Z]+)?\d{0,4}(?: Act)?)\b(?:\s*\(?((?:18|19|20)\d\d)\)?)?/g;
const UNIT = "(?:ss?|sections?|secs?|sub-?s(?:ection)?s?|pts?|parts?|divs?|divisions?|schs?|schedules?|cls?|clauses?|regs?|regulations?|rr?|rules?|arts?|articles?|chs?|chapters?|items?)";
const PIN_AHEAD = new RegExp(`^[\\s,:–—-]*(?:63 (?:&|and) 64 Vict,? c 12,?\\s*)?\\(?(?:at\\s+|covering\\s+(?=cl))?(?=${UNIT}\\.?\\s*[(\\dIVX])`, "i");
const PIN_BEHIND = new RegExp(`(?<![\\w-])${UNIT}\\.?\\s*[\\dIVX]`, "gi");
const LINK = /[\s,]*(?:\b(?:of|in|under|to|from)\b)?[\s,]*(?:\bthe\b)?[\s*]*$/i;
const JOINING = new Set(["of", "and", "or", "the", "for", "to", "in", "on", "at", "with", "by", "from", "&", "a", "an"]);
const CASE_JOINING = new Set(["of", "and", "the", "for", "&", "ex", "parte", "rel", "de", "van", "von", "der", "la"]);
// Words that open a sentence or introduce a source, and belong to neither its name nor the parties'.
const OPENING = /^(?:under|in|see|by|per|pursuant|section|sections|as|and|but|while|when|where|if|although|since|because|an?|the(?! (?:queen|king)\b)|cf|also|eg|contra|compare|following|applying|citing|however|thus|here|this|that|these|both|or|so|for|from|to|of|with|on|at|accordingly|similarly|whether|unless|until|once|after|before|how|why|what|which|who|not|only|even|then|yet|still|indeed|moreover|further|therefore|hence|compare|does|do|did|is|are|was|were|e\.?g\.?,?)[,:]?$/i;

// Capital words that can close a clause. After any other, the name of an Act has gone on from there.
const CLOSING = /^(?:Commissioner|Minister|Courts?|Parliament|Tribunal|Secretary|Commonwealth|Australia|States?|Territory|Constitution|Director|General|Attorney-General|Governor-General|Commission|Department|Board|Authority|Council|Registrar|Government|Crown|Queen|King|President|Ombudsman|Regulator|Committee|Agency|Corporation|Bank|Police|Judge|Justice|JJ?|CJ|JA|P|Acts?|Code|Ltd|Pty|Inc|[A-Z]{2,6})$/;
/** "Digital Privacy Act 1988" is not the Privacy Act 1988: a capital word joined to the front makes another name. */
function goesOn(text, from, start, name) {
  const before = text.slice(from, start).match(/(?:^|[\s(])([A-Z][\w’'-]*) $/)?.[1];
  return Boolean(before) && !/^the\s/i.test(name) && name !== name.toUpperCase() && !CLOSING.test(before) && !OPENING.test(before);
}

/** Walk back over the words of a name. :return: Where the name starts. */
function nameStart(text, from, end, joining) {
  // "(Interstate)" is one word of a name. Brackets that hold a citation are not.
  const words = [...text.slice(from, end).matchAll(/\((?:(?!\bActs?\b|\sv\s|\bs\s?\d)(?:[^()]|\((?:(?!\bActs?\b|\sv\s)[^()])*\)))*\)[^\s(]*|\S+/g)].map((match) => ({ at: from + match.index, word: match[0] }));
  let first = words.length;
  while (first > 0) {
    const { word, at } = words[first - 1];
    // "(1997 Act) Regulations 2021": the bracket is in the middle of the name, and goes back to where it opens.
    if (/^[^(]*\)$/.test(word)) {
      let open = at + word.length - 2;
      for (let depth = 1; depth && open >= from; open -= 1) depth += text[open] === ")" ? 1 : text[open] === "(" ? -1 : 0;
      const back = words.findLastIndex((one) => one.at <= open + 1);
      if (open >= from && back >= 0 && back < first - 1) { first = back; continue; }
    }
    // "(see Smith v Jones": the bracket opens around the citation and is not part of the name.
    if (/^[([]/.test(word) && word.split(/[([]/).length > word.split(/[)\]]/).length) { if (/^[([][*‘“"]?[A-Z]/.test(word)) { first -= 1; words[first] = { word: word.slice(1), at: at + 1 }; } break; }
    const bare = word.replace(/^[*‘’'“"([]+/, "");
    const stops = first < words.length && /[.;:!?]["”’)]*$/.test(word) && !/^(?:No|Pty|Ltd|Inc|Co|Dr|Mr|Mrs|St|v|(?:[A-Z]\.)*[A-Z])\.$/.test(bare);
    if (stops || !(/^\(/.test(word) || /^[A-Z\d]/.test(bare) || joining.has(word.toLowerCase()))) break;
    first -= 1;
    if (/^[*‘“"([]/.test(word) && !/^\(/.test(word)) break;
  }
  // "In Victoria the Wrongs Act": the name starts at "the".
  if (/^in$/i.test(words[first]?.word)) { const at = words.findIndex(({ word }, i) => i > first + 1 && i < first + 6 && word === "the"); if (at > 0) first = at; }
  while (first < words.length - 1 && OPENING.test(words[first].word)) first += 1;
  return words[first]?.at ?? end;
}

/** "section is" reads like a Roman number. A real one is a figure or in capitals. */
const numbered = (chunk) => /^(?:\d|\(|[IVXLC]+[A-Z]*\b)/.test(chunk.replace(new RegExp(`^${UNIT}(?![a-z])\\.?\\s*`, "i"), ""));

/** The pinpoint straight after a name, or straight before it ("s 18 of the …"). */
function pinAfter(text, from) {
  const lead = text.slice(from).match(PIN_AHEAD);
  if (!lead) return null;
  let depth = 0;
  let end = from + lead[0].length;
  for (; end < text.length; end += 1) {
    if (text[end] === "(") depth += 1;
    else if (text[end] === ")" && (depth -= 1) < 0) break;
    else if (/[;:]/.test(text[end]) || (/[.!?]/.test(text[end]) && /^.(?:\s+[A-Z‘“"(]|["”’)\]]*\s*$)/s.test(text.slice(end)) && !new RegExp(`\\b${UNIT}$`, "i").test(text.slice(from, end)))) break;
  }
  const chunk = text.slice(from + lead[0].length, end);
  const read = readPinpoint(chunk);
  if (!read.pins.length || !numbered(chunk)) return null;
  const used = chunk.slice(0, read.pinLeftover ? chunk.lastIndexOf(read.pinLeftover) : undefined).replace(/[\s,]+(?:and|or)?\s*$/i, "");
  const close = lead[0].includes("(") && text[from + lead[0].length + used.length] === ")" ? 1 : 0;
  return { end: from + lead[0].length + used.length + close, text: used };
}
function pinBefore(text, from, start) {
  const behind = text.slice(Math.max(from, start - 90), start);
  const body = behind.replace(LINK, "");
  for (const match of body.matchAll(PIN_BEHIND)) {
    // "section 18 of Schedule 2 to the Act" is "sch 2 s 18".
    const chunk = body.slice(match.index).replace(/^(.+?)\s+(?:of|in)\s+((?:sch(?:edule)?|pt|part|div(?:ision)?|ch(?:apter)?)\.?\s*[\dIVX]+[A-Z]*)$/i, "$2 $1");
    const read = readPinpoint(chunk);
    if (read.pins.length && !read.pinLeftover && numbered(chunk)) return { start: start - behind.length + match.index, text: chunk };
  }
  return null;
}

/** Laws: cut each name by the real names of Acts, and by its capitals only when no Act has the name. */
function laws(text, names, taken) {
  const found = [];
  const free = (start, end) => ![...taken, ...found].some((one) => start < one.end && end > one.start);
  const floor = (at) => Math.max(0, ...[...taken, ...found].filter((one) => one.end <= at).map((one) => one.end));
  const put = (start, end, name, { jurisdiction = "Cth", match = null, known = false, inside = "" } = {}) => {
    start += text.slice(start).match(/^(?:[\u3000-\u9fff]+\s*)?[([“"]*(?:the\s+)?/i)[0].length;
    if (text[end] === "*") end += 1;
    const place = text.slice(end).match(JURISDICTION_AT);
    if (place) end += place[0].length;
    // "公司法 (Corporations Act 2001 (Cth)) s 180": the English name is a gloss in brackets, and the pinpoint follows them.
    const gloss = text[end] === ")" && text.slice(0, start).match(/[\u4e00-\u9fff\d\s]*(?:法|法案|法典|条例|规例|规则|宪法)\s*\($/)?.[0].replace(/^.*[于据照按见在由]/, "");
    if (gloss) { start -= gloss.length; end += 1; }
    const after = pinAfter(text, end);
    const before = after ? null : pinBefore(text, floor(start), start);
    const from = before?.start ?? start;
    const to = after?.end ?? end;
    if (!free(from, to)) return;
    let pin = (after || before)?.text || "";
    // In capitals throughout, "(A)" is paragraph (a).
    if (text.slice(start, end) === text.slice(start, end).toUpperCase()) pin = pin.replace(/\([A-Z]+\)/g, (sub) => sub.toLowerCase());
    found.push({ start: from, end: to, citation: known ? `${name}${jurisdiction ? ` (${jurisdiction})` : ""}${inside}${pin ? ` ${pin}` : ""}` : null, match, name, bare: known && !pin });
  };
  // "AFP Act 1979".
  const initials = (head) => { const word = text.slice(0, head.index).match(/(?<![\w’'-])[A-Z]{2,}[A-Za-z/]*\s$/)?.[0]; return word && names.short(`${word}${head[2]}`) ? word : ""; };
  for (const head of text.matchAll(ACL_IN_FULL)) put(head.index, head.index + head[0].length, "Competition and Consumer Act 2010", { known: true, match: "code", inside: " sch 2" });
  for (const head of text.matchAll(LAW)) {
    const end = head.index + head[0].length;
    const from = Math.max(floor(head.index), head.index - 300);
    const words = [...text.slice(from, head.index + head[1].length).matchAll(/\S+/g)].filter(([word]) => /^[^\u4e00-\u9fff]*[A-Za-z\d]/.test(word)).map((one) => from + one.index).slice(-28);
    const place = text.slice(end).match(JURISDICTION_AT)?.[1];
    const ours = !place || /^c/i.test(place);
    const at = (start) => `${text.slice(start, head.index + head[1].length)} ${head[2]}`;
    // The longest run of words that is an Act's name. Then the longest with a letter or two wrong.
    const exact = ours && words.find((start) => names.exact(at(start)));
    // A longer name with a letter wrong beats a shorter one without: "haelth insurance act 1973"
    // is not the Insurance Act 1973.
    const near = ours ? words.find((start) => (exact === undefined || start < exact) && names.nearly(at(start))) : undefined;
    if (near !== undefined) put(near, end, names.nearly(at(near)), { known: true, match: "spelling" });
    else if (ours && exact !== undefined && !goesOn(text, from, exact, at(exact))) put(exact, end, names.exact(at(exact)), { known: true });
    else if (ours && initials(head)) put(head.index - initials(head).length, end, names.short(`${initials(head)}${head[2]}`), { known: true, match: "short name" });
    else {
      const capitals = nameStart(text, from, head.index + head[1].length, JOINING);
      const lower = text.slice(from, head.index + head[1].length).match(/^.*\b(?:under|see|in|by|per|the|to|of the|that|and the)\s+(?=\S)/is);
      const start = /[A-Z]/.test(head[1][0]) ? capitals : from + (lower?.[0].length || 0);
      put(start, end, at(start));
    }
  }
  for (const head of text.matchAll(NAMED)) {
    const start = head.index + (head[1] ? head[0].length - head[1].length : 0);
    const end = head.index + head[0].length;
    const place = text.slice(end).match(JURISDICTION_AT);
    if (!free(start, end) || (place && !/^(?:c|imp)/i.test(place[1] || place[2])) || !(pinAfter(text, end + (place?.[0].length || 0)) || pinBefore(text, floor(start), start))) continue;
    if (head[1]) put(start, end, / of /.test(head[1]) ? "Australian Constitution" : head[1], { known: true, jurisdiction: "", match: / of /.test(head[1]) ? "constitution" : null });
    else if (/^Criminal/i.test(head[2])) put(start, end, "Criminal Code Act 1995", { known: true, match: "code", inside: " sch 1" });
    else put(start, end, "Competition and Consumer Act 2010", { known: true, match: "code", inside: " sch 2" });
  }
  // An Act named without its year counts as a citation only with a pinpoint beside it.
  for (const head of text.matchAll(LAW_NO_YEAR)) {
    const end = head.index + head[1].length;
    const from = Math.max(floor(head.index), head.index - 300);
    const words = [...text.slice(from, end).matchAll(/\S+/g)].filter(([word]) => /^[^\u4e00-\u9fff]*[A-Za-z\d]/.test(word)).map((one) => from + one.index).slice(-28);
    const place = text.slice(end).replace(/^\*/, "").match(JURISDICTION_AT)?.[1];
    if (place && !/^c/i.test(place)) continue;
    const start = words.find((one) => names.named(text.slice(one, end)).length);
    if (start === undefined || !free(start, end) || !(pinAfter(text, end + (text.slice(end).match(/^\*/)?.[0].length || 0) + (text.slice(end).replace(/^\*/, "").match(JURISDICTION_AT)?.[0].length || 0)) || pinBefore(text, floor(start), start))) continue;
    const all = names.named(text.slice(start, end));
    put(start, end, all.length === 1 ? all[0] : text.slice(start, end), all.length === 1 ? { known: true, match: "no year" } : {});
  }
  for (const head of text.matchAll(SHORT)) {
    const start = head.index;
    const end = start + head[0].length;
    const place = text.slice(end).match(JURISDICTION_AT);
    if (!free(start, end) || (place && !/^c/i.test(place[1] || place[2])) || !(pinAfter(text, end + (place?.[0].length || 0)) || pinBefore(text, floor(start), start))) continue;
    const name = names.short(`${head[1]} ${head[2] || ""}`);
    if (name) put(start, end, name, { known: true, match: "short name" });
  }
  return found;
}

const TAIL = /^(?:,\s*(?:at\s+)?|\s+at\s+|\s+(?=\[))(?:(?:pp?\.?|paras?\.?)\s*)?(?:\d+(?:\s*[–-]\s*\d+)?(?:\s*\[\d+\](?:\s*[–-]\s*\[\d+\])?)?|\[\d+\](?:\s*[–-]\s*\[\d+\])?)(?:,\s*(?:\d+(?:[–-]\d+)?|\[\d+\](?:[–-]\[\d+\])?)(?=[,.;)\s]|$))*(?![\w/])/;
const JUDGE = /^\s*\((?:per\s+)?[A-Z][^()\d]*\b(?:CJ|ACJ|JJ?|JA|JJA|P|AJA?|LJ|LJJ)\b[^()\d]*\)/;
const SHORT_TITLE = /^\s*\([‘'“"]\*?[^()]{2,60}?\*?[’'”"]\)/;

function cases(text, taken) {
  const found = [];
  for (const at of text.matchAll(CASE_AT)) {
    // The second half of "(2012) 248 CLR 42; [2012] HCA 16" belongs to the first.
    if ([...taken, ...found].some((one) => at.index >= one.start && at.index < one.end)) continue;
    const from = Math.max(0, ...[...taken, ...found].filter((one) => one.end <= at.index).map((one) => one.end), at.index - 260);
    const before = text.slice(from, at.index);
    const marked = before.match(/\*([^*]+)\*[,\s]*$/);
    const versus = [...before.matchAll(/\sv\.?s?\.?\s/gi)].at(-1);
    const re = [...before.matchAll(/\b(?:Re|In re|Ex parte|In the matter of)\s(?=[A-Z])/g)][0];
    let start;
    if (marked) start = from + marked.index;
    else if (versus && !/[.;!?]\s+[A-Z]/.test(before.slice(versus.index + 3).replace(/\b(?:No|Pty|Ltd|Inc|Co|Dr|Mr|St|[A-Z])\./g, ""))) start = nameStart(text, from, from + versus.index, CASE_JOINING);
    else if (re) start = from + re.index;
    else continue;
    let end = at.index + at[0].length;
    for (const more of [TAIL, /^\s*[;,=]\s*[([](?:18|19|20)\d\d[)\]]\s*(?:\d{1,3}\s+)?[A-Z][A-Za-z]*(?:\s[A-Z]\w*)?\s+\d+/, TAIL, JUDGE, SHORT_TITLE]) end += text.slice(end).match(more)?.[0].length || 0;
    found.push({ start, end });
  }
  return found;
}

const QUOTE = `(?:‘[^‘’]*(?:’\\w[^‘’]*)*’|“[^“”]*”|"[^"]*"|'[^']*(?:'\\w[^']*)*')`;
const ARTICLE = new RegExp(`${QUOTE},?\\s*[([]${YEAR}[)\\]]\\s*\\d*\\s*(?:\\(\\d+(?:[–-]\\d+)?\\))?\\s*\\*?[A-Z][\\w’'&.\\s-]*?\\*?\\s\\d+(?:,\\s*\\d+(?:\\s*[–-]\\s*\\d+)?)*`, "g");
const BOOK = new RegExp(`\\(([^()]*(?:${PUBLISHER.source.replace(/^\\b\(|\)\\b$/g, "")})[^()]*,\\s*${YEAR})\\)(?:\\s*\\d+(?:\\s*[–-]\\s*\\d+)?(?:\\s*\\[\\d+\\])?)?`, "g");
const AUTHORS = new Set(["and", "&", "et", "al", "de", "van", "von"]);

function writings(text) {
  const found = [];
  for (const one of text.matchAll(ARTICLE)) found.push({ start: /,\s*$/.test(text.slice(0, one.index)) ? nameStart(text, 0, one.index, AUTHORS) : one.index, end: one.index + one[0].length });
  for (const one of text.matchAll(BOOK)) if (!found.some((other) => one.index < other.end && one.index > other.start)) found.push({ start: nameStart(text, Math.max(0, ...found.map((other) => other.end)), one.index, new Set([...JOINING, "et", "al"])), end: one.index + one[0].length });
  return found;
}

const AFTERWORD = /^(?:\s*\((?:(?:here(?:in)?after|referred to as)[^()]*|[‘'“"]\*?[^()]{2,60}?\*?[’'”"]|(?:my |own )?emphasis[^()]*|(?:citations?|footnotes?) omitted|(?:first|second|third|last|opening|closing) (?:sentence|words|limb))\))+/i;

const STRAY = /\b(?:[Ii]bid,?\s+(?:at\s+)?)?(?:ss?|[Ss]ections?|[Cc]overing cl(?:ause)?)\s\d+[A-Z]*(?:[.-]\d+[A-Z]*)?(?:\([\dA-Za-z]+\))*(?:\s+of\s+(?:the|that|this)\s+(?:same\s+|said\s+)?(?:Act|Code|Regulations?))?/g;
/** :return: A function giving the full citations in the same sentence as a place in the text. */
function besides(text, found) {
  const ends = sentenceEnds(hide(text, found));
  const sentence = (at) => ends.filter((end) => end <= at).length;
  return (at) => found.filter((other) => sentence(other.start) === sentence(at));
}

/**
 * "s 181" with no law beside it, when the text leaves no doubt which law it means: the one Act
 * in its sentence, "the same Act", or the law in context.
 */
function underContext(text, context, found) {
  const beside = besides(text, found);
  return [...text.matchAll(STRAY)].flatMap((one) => {
    const ibid = one[0].match(/^ibid,?\s+(?:at\s+)?/i)?.[0].length || 0;
    const pin = pinAfter(text, one.index + ibid);
    const part = pin && text.slice(pin.end).match(/^\s+(?:of|in|to)\s+(?:the\s+)?sch(?:edule)?\.?\s*(\d+[A-Z]*)\b/i);
    const end = Math.max((pin?.end || 0) + (part?.[0].length || 0), one.index + one[0].length);
    const elsewhere = /^\s+(?:of|in|to)\s+(?:the|this|that|an?|my|our|its|his|her|their|[A-Z])/.test(text.slice(end)) || /^\s+(?:above|below)\b/.test(text.slice(end));
    if (!pin || elsewhere || found.some((other) => one.index < other.end && end > other.start)) return [];
    const near = beside(one.index);
    // "The Modern Slavery Act 2018 (Cth) applies to large entities (s 5(1))."
    const host = near.length === 1 && near[0].bare && near[0].end <= one.index ? near[0] : null;
    const same = (ibid || /\b(?:same|said)\s+Act$/.test(one[0])) && found.filter((other) => other.end <= one.index && other.citation && other.name).at(-1);
    // "(… Act 2001 (Cth) s 180), good faith (s 181)": in brackets of its own it is a citation.
    // So is the second in "a penalty under … Act 2001 (Cth) s 1317E, and compensation under s 1317HA".
    const lead = text.slice(0, one.index);
    const own = ((/\(\s*(?:see\s+)?$/i.test(lead) && /^\s*\)/.test(text.slice(end))) || (/\b(?:under|by|see|per|pursuant to)\s+$/i.test(lead) && near.every((other) => other.end <= one.index))) && near.length && near.every((other) => other.citation && other.name === near[0].name);
    // Inside the proposition of another citation, it is part of that proposition.
    const from = host || (own && near[0]) || same;
    const law = from?.name || (!near.length || /\bAct$/.test(one[0]) ? context?.law : null);
    if (!law) return [];
    // A law cited by its schedule, as the Australian Consumer Law is, is meant by its schedule again.
    const inside = part ? ` sch ${part[1]}` : from ? from.citation.match(/ sch \d+[A-Z]*(?= )/)?.[0] || "" : context.inside || "";
    if (host) host.served = true;
    return [{ start: one.index, end, citation: `${law}${/Constitution$/.test(law) ? "" : " (Cth)"}${/^sch/i.test(pin.text) ? "" : inside} ${pin.text}`, match: "context", name: law }];
  });
}

/** :return: [{start, end, citation, match}] in order. citation is the clean form, when the Act is known. */
export function findCitations(text, names, context = null) {
  const works = writings(text);
  const judged = cases(text, works);
  const named = [...works, ...judged, ...laws(text, names, [...works, ...judged])];
  const found = [...named, ...underContext(text, context, named)].sort((a, b) => a.start - b.start);
  // A short title or "(emphasis added)" belongs to the citation before it.
  return found.map((one) => { const tail = text.slice(one.end).match(AFTERWORD)?.[0] || ""; return { ...one, end: one.end + tail.length, citation: one.citation && one.citation + tail }; });
}

const LEAD_OUT = /(?:参见|见|根据|依据|依照|按照)\s*$|[\s,:;(–—-]*(?:\b(?:under|in|see|see also|by|per|pursuant to|according to|as in|of|and|but|whereas|while|(?<!\b(?:dealt|deals?) )with|compare|Compare|cf|eg|at|to|from|the|The|covering|Covering)\b[\s,]*)*[\s,:;(–—-]*$/i;
const LEAD_IN = /^[\s,:;)\].–—-]*(?:(?:[QA]|Answer|Question)\s?[:.]\s+)?(?:(?:根据|依据|依照|按照|参见|见|规定|要求|明确|指出)[\s,，:：]*|(?:[Pp]rovides?|[Ss]tates?|[Ss]ays?|[Rr]equires?|[Dd]eclares?|[Hh]olds?|held|[Cc]onfirms?)\s+that\s+|(?:[Aa]nd|[Bb]ut|or|where|which)\s+(?=\S))?/;
const count = (text) => (text.match(/[A-Za-z]{2,}/g) || []).length + (text.match(/[\u4e00-\u9fff]{2}/g) || []).length;
const sentenceEnds = (text) => [...text.matchAll(/[.!?]["”’)]*(?=\s+(?:[A-Z‘“"([\d\u0001\u4e00-\u9fff]|ss?\s\d)|\s*$)/g)].filter(({ index }) => !/\b(?:No|Pty|Ltd|Inc|Co|Dr|Mr|Mrs|St|v|s|ss|cl|reg|para|eg|ie|[A-Z])$/.test(text.slice(0, index))).map((match) => match.index + match[0].length);

const hide = (text, found) => found.reduce((hidden, { start, end }) => hidden.slice(0, start) + "\u0001".repeat(end - start) + hidden.slice(end), text);

/** The words each citation stands for: the clause it closes, or the sentence it opens or sits in. */
export function propositions(text, found) {
  // Hide the citations first, so that their full stops end no sentence.
  const hidden = hide(text, found);
  const ends = [...sentenceEnds(hidden), text.length];
  const tidy = (part) => part.replace(/\u0001+/g, " ").replace(/\(\s*(?:see|see also|cf)?\s*\)/gi, " ").replace(/\s+([,.;:)])/g, "$1").replace(/\s+/g, " ").replace(LEAD_OUT, "").replace(LEAD_IN, "").replace(/[\s.,;:]+$/, "").trim().replace(/^\(([^()]*)\)?$/, "$1");
  const tidyEnd = (part) => part.replace(/\u0001+/g, " ").replace(/\s+/g, " ").replace(/^[\s,:;)\].–—-]+|[\s.,;:]+$/g, "");
  const claims = [];
  found.forEach((one, i) => claims.push(claimOf(one, i)));
  return claims;

  function claimOf(one, i) {
    const first = Math.max(0, ...ends.filter((end) => end <= one.start));
    const last = ends.find((end) => end >= one.end) ?? text.length;
    const between = tidy(hidden.slice(Math.max(first, found[i - 1]?.end ?? 0), one.start)).replace(/^(?:(?:by|in) (?:contrast|comparison|addition)|however|for example|for instance|similarly|conversely|on the other hand)$/i, "");
    // "One Act defines murder, whereas another does so differently": the first has taken those words.
    const before = i && found[i - 1].end > first && claims[i - 1] === between && count(tidy(hidden.slice(one.end, last))) > 1 ? "" : between;
    const next = found[i + 1] && found[i + 1].start < last ? found[i + 1].start : last;
    const alone = !(found[i + 1]?.start < last) && !(found[i - 1]?.end > first);
    const after = tidy(hidden.slice(one.end, next));
    // "Duty of care (s 180): directors must act with care." What follows the colon is the proposition.
    if (/^\s*\)*\s*:/.test(hidden.slice(one.end)) && count(after) > 2) return after;
    // In brackets, a citation stands for the words before it.
    if (/\(\s*(?:see|see also|cf)?\s*$/i.test(hidden.slice(0, one.start)) && count(before) > (found[i - 1]?.end > first ? 0 : 2)) return before;
    // "As Kirby J noted in Coleman v Power, words matter."
    if (alone && /^(?:as|in|following|while|although)\b/i.test(before) && hidden[one.end] === "," && count(after) > 1) return after;
    if (alone && count(before) && count(after)) return `${before} ${tidyEnd(hidden.slice(one.end, next))}`;
    const opens = /^(?:by|in|under|on|for|with|as|from)\b/i.test(before) && count(before) < 4;
    if (count(before) && !opens && !(count(before) < 3 && count(after) >= 3)) return before;
    if (after && count(after) > 1) return after;
    // A citation that is a sentence of its own follows the sentence it supports.
    const sentence = Math.max(0, ...ends.filter((end) => end < first));
    if (first && !before && !(found[i - 1]?.end > sentence)) return tidy(hidden.slice(sentence, first));
    // "s 5 of one Act and s 39B of another": both stand for the same words.
    if (!before && !after && found[i - 1]?.end > first) return claims[i - 1];
    return opens ? "" : before || after;
  }
}

const VERB = /\b(?:is|are|was|were|be|been|has|have|had|must|may|might|can|cannot|could|shall|should|will|would|does|do|did|not)\b/i;
const tidyClaim = (part) => part.replace(LEAD_OUT, "").replace(LEAD_IN, "").replace(/[\s.,;:]+$/, "").trim();
const QUIET = new Set([...JOINING, "see", "also", "eg", "cf", "but", "generally", "especially", "at", "is", "as", "or", "no", "v", "vs", "per", "accessed", "viewed"]);
const loud = (text) => (text.match(/[A-Za-z][\w’'-]*/g) || []).filter((word) => /^[a-z]{2}/.test(word) && !QUIET.has(word));
const SOURCES = new Set(["report", "paper", "thesis", "speech", "release", "hansard", "submission", "reference", "newspaper", "private", "media", "web", "social", "treaty", "un", "icj", "tribunal", "explanatory", "instrument", "transcript", "chapter", "bill", "journal", "book"]);

const openWords = (text) => text.replace(/‘[^‘’]*(?:’\w[^‘’]*)*’|“[^”]*”|<[^>]*>|\*[^*]+\*/g, " ");
/** True when no source can be read in the text. "The hearsay rule does not apply" names no Rules. */
export function namesNothing(text) {
  const { type, title, yearMissing, constitution, pins } = parseCitation(text);
  if (type === "unknown" || (type === "legislation" && yearMissing && !pins.length && !/\s/.test(title))) return true;
  const open = openWords(text);
  if (type === "legislation") return (yearMissing || constitution) && !pins.length && (VERB.test(open) || loud(open).length > 8);
  return type === "other" && VERB.test(open) && loud(open).length > (sentenceEnds(open).length > 1 ? 3 : 8);
}

/** Words cut off by a semicolon that are text and not a source: a clause, a paragraph of a quoted section, or Chinese. */
function isProse(part) {
  const open = openWords(part);
  if ((open.match(/[\u4e00-\u9fff]/g) || []).length > 3 || /^(?:(?:or|and|but|nor)\b|\([a-z]{1,5}\)\s)/.test(part)) return true;
  return VERB.test(open) && count(open) > 3 && (namesNothing(part) || /^[a-z]/.test(part));
}

/** Pinpoints in running text with no law beside them: "s 181 of the same Act". */
function strays(text, found) {
  // "Section 51 lists them (Constitution s 51)" cites s 51 once.
  const beside = besides(text, found);
  const cited = ({ 0: pin, index }) => beside(index).some((other) => new RegExp(`(?<![\\w.-])${pin.match(/\d+[A-Z]*/)[0]}(?![\\w.-])`).test(text.slice(other.start, other.end)));
  return [...hide(text, found).matchAll(STRAY)].filter((one) => !cited(one)).map((match) => match[0]);
}

/**
 * Split one footnote or paragraph into its sources.
 * :return: {parts: [{raw, clean, claim, match}], text}. raw is as typed. clean is what to read.
 *   text is true for running text, whose words are propositions and not sources. strays are
 *   pinpoints in it that name no law. context is {law}: the law that those stand under, if known.
 */
export function separate(raw, names, context = null) {
  const whole = tidyInput(raw);
  let running = false;
  const lost = [];
  let waiting = "";
  let latest = "";
  const pieces = splitCitations(whole);
  const parts = pieces.flatMap((piece) => {
    // "(see A; see also B)" leaves a bracket behind when it is split.
    const part = (piece.match(/\)/g) || []).length > (piece.match(/\(/g) || []).length ? piece.replace(/\)(?=[\s.,;]*$)/, "") : piece;
    const found = findCitations(part, names, context);
    const as = (one) => {
      const typed = part.slice(one.start, one.end).replace(/\s+[–—-]\s*$/, "");
      // known: the clean form is written from the Act's own name, so its words need no reading.
      const known = Boolean(one.citation) && (Boolean(one.match) || !readsAs(typed, one));
      return { raw: typed, clean: known ? one.citation : typed, match: one.match || null, name: one.citation ? one.name : null, known };
    };
    if (!found.length) {
      // Words that a semicolon or "See" cuts off from their citation are still its proposition.
      if (pieces.length > 1 && isProse(part)) { running = true; waiting = [waiting, tidyClaim(part)].filter(Boolean).join("; "); return []; }
      if (pieces.length === 1 && namesNothing(part)) lost.push(...strays(part, []));
      return [{ raw: part, clean: part, claim: "", match: null }];
    }
    let rest = "";
    let at = 0;
    for (const one of found) { rest += `${part.slice(at, one.start)} `; at = one.end; }
    rest += part.slice(at);
    // A report or a web page can have an Act's name in its title. It opens with its author or title.
    const head = part.split(/[,(‘“"]/)[0];
    // Running text can name a court or a report too, but it has more than one sentence.
    const long = sentenceEnds(hide(part, found)).some((end) => end < part.length - 1);
    if (!long && loud(part.slice(found.at(-1).end)).length < 2 && SOURCES.has(parseCitation(part).category) && !loud(head).length && !/[\u4e00-\u9fff]{2}/.test(part) && !(found[0].start === 0 && !found[0].citation && found.length > 1)) return [{ raw: part, clean: part, claim: "", match: null }];
    if (loud(rest).length < 2 && count(rest) < 4 && !/[\u4e00-\u9fff]{2}.*[\u4e00-\u9fff]{2}/.test(rest)) {
      // A citation with its signal and nothing else around it.
      if (found.length === 1) { const one = as(found[0]); const claim = waiting || (running ? latest : ""); waiting = ""; latest = claim; return [{ ...one, raw: part, clean: `${SIGNAL_FIRST.test(part.slice(0, found[0].start)) ? part.slice(0, found[0].start) : ""}${one.clean}${part.slice(found[0].end)}`, claim }]; }
      return found.map((one) => ({ ...as(one), claim: "" }));
    }
    running = true;
    lost.push(...strays(part, found));
    const claims = propositions(part, found);
    if (waiting) claims[0] = [waiting, claims[0]].filter(Boolean).join("; ");
    // "… (s 5). The first rule is strict; the second is not (s 6)": words after the last citation wait for the next.
    const hidden = hide(part, found);
    const stop = sentenceEnds(hidden).filter((end) => end >= found.at(-1).end && end < part.length).at(-1);
    waiting = stop && count(part.slice(stop)) > 2 ? tidyClaim(part.slice(stop)) : "";
    latest = claims.at(-1);
    // The Act at the head of a sentence is cited through the pinpoint that follows in it.
    return found.flatMap((one, i) => (one.served ? [] : [{ ...as(one), claim: claims[i] }]));
  });
  return { parts, text: running, strays: lost };
}
const SIGNAL_FIRST = /^[\s*]*(?:see|cf|but see|but|contra|compare|accord|e\.?g)\b[\w\s,.]*$/i;
/** True when the citation as typed is read whole: the same Act, with its jurisdiction and pinpoint. */
function readsAs(typed, { name, citation }) {
  const cite = parseCitation(typed);
  const clean = parseCitation(citation);
  const key = (text) => String(text).toLowerCase().replace(/&/g, "and").replace(/[^a-z\d]+/g, " ").replace(/^the /, "").trim();
  return cite.type === "legislation" && !/[\u4e00-\u9fff]/.test(typed) && (cite.constitution || (key(`${cite.title} ${cite.year}`) === key(name) && Boolean(cite.jurisdiction))) && !cite.pinLeftover && JSON.stringify(cite.pins) === JSON.stringify(clean.pins);
}
