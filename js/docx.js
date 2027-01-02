// Reads the footnotes of a Word file, with their numbers and italics, in the browser. The file
// is not sent anywhere. A .docx is a ZIP of XML, so the reader for the Register's files opens it.
import { inflate, listFiles } from "./epub.js";

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const decode = (text) => text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (all, hex, number, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : number ? String.fromCodePoint(Number(number)) : ENTITIES[name] ?? all));

/** One note's text, italics between asterisks. */
function noteText(xml) {
  let out = "";
  let italic = false;
  const turn = (on) => { if (on !== italic) { out += "*"; italic = on; } };
  for (const [all, run] of xml.matchAll(/<w:r[ >]([\s\S]*?)<\/w:r>|<\/w:p>/g)) {
    if (!run) { turn(false); out += " "; continue; }
    const style = run.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0] || "";
    const text = [...run.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:(tab|br|noBreakHyphen)\b/g)].map(([, words, mark]) => (mark ? (mark === "noBreakHyphen" ? "-" : " ") : decode(words))).join("");
    if (!text || all.includes("<w:vanish")) continue;
    if (text.trim()) turn(/<w:i(?:\s*\/|\s+w:val="(?:1|true|on)"\s*\/)>/.test(style));
    out += text;
  }
  turn(false);
  // "*Mabo *v*" and "* *" come from how Word splits its runs.
  return out.replace(/\*(\s*)\*/g, "$1").replace(/\*(\s+)/g, (all, space, at, whole) => ((whole.slice(0, at).split("*").length - 1) % 2 ? all : `${space}*`)).replace(/(\s+)\*(?=[\s.,;)]|$)/g, "*$1").replace(/\s+/g, " ").trim();
}

/**
 * :param buffer: The file's bytes, as an ArrayBuffer.
 * :return: A promise of the footnotes as lines of text: "1 *Privacy Act 1988* (Cth) s 6."
 * :raises Error: When the file is not a .docx or has no footnotes.
 */
export async function readWordFootnotes(buffer) {
  const view = new DataView(buffer);
  let files;
  try { files = listFiles(view); } catch { throw new Error("This is not a Word .docx file."); }
  const part = async (name) => { const file = files.find((one) => one.name === name); return file ? inflate(view, file) : ""; };
  const body = await part("word/document.xml");
  if (!body) throw new Error("This is not a Word .docx file.");
  for (const kind of ["footnote", "endnote"]) {
    const xml = await part(`word/${kind}s.xml`);
    const notes = new Map([...xml.matchAll(new RegExp(`<w:${kind} ([^>]*)>([\\s\\S]*?)</w:${kind}>`, "g"))].filter(([, attributes]) => !/w:type=/.test(attributes)).map(([, attributes, inside]) => [attributes.match(/w:id="(-?\d+)"/)?.[1], noteText(inside)]));
    // Word numbers notes by where they stand in the text.
    const order = [...body.matchAll(new RegExp(`<w:${kind}Reference [^>]*w:id="(-?\\d+)"`, "g"))].map(([, id]) => id).filter((id) => notes.has(id));
    if (order.length) return order.map((id, i) => `${i + 1} ${notes.get(id)}`).join("\n");
  }
  throw new Error("This file has no footnotes.");
}
