// A stand-in for the Federal Register of Legislation, so tests need no network.
// Answers have the shape the live API gave on 1 January 2027.
import { readFileSync } from "node:fs";

const here = new URL("./fixtures/", import.meta.url);
const text = (name) => readFileSync(new URL(name, here), "utf8");

/** Pack files into a ZIP without compression. */
export function zip(files) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const [name, body] of Object.entries(files)) {
    const title = encoder.encode(name);
    const data = encoder.encode(body);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, title.length, true);
    const entry = new DataView(new ArrayBuffer(46));
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint32(20, data.length, true);
    entry.setUint32(24, data.length, true);
    entry.setUint16(28, title.length, true);
    entry.setUint32(42, offset, true);
    chunks.push(new Uint8Array(local.buffer), title, data);
    central.push(new Uint8Array(entry.buffer), title);
    offset += 30 + title.length + data.length;
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, Object.keys(files).length, true);
  end.setUint16(10, Object.keys(files).length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Uint8Array(Buffer.concat([...chunks, ...central, new Uint8Array(end.buffer)]));
}

const TITLES = [
  { id: "C2004A03712", name: "Privacy Act 1988", collection: "Act", status: "InForce", isInForce: true },
  { id: "C2004A00109", name: "Competition and Consumer Act 2010", collection: "Act", status: "InForce", isInForce: true, year: 1974, nameHistory: [{ name: "Trade Practices Act 1974", start: "1974-08-24T00:00:00" }, { name: "Competition and Consumer Act 2010", start: "2011-01-01T00:00:00" }] },
  { id: "C2004A88888", name: "Newly Named Act 2026", collection: "Act", status: "InForce", isInForce: true, year: 1991, nameHistory: [{ name: "Lately Renamed Act 1991", start: "1991-05-01T00:00:00" }, { name: "Newly Named Act 2026", start: "2026-12-30T00:00:00" }] },
  { id: "C2004Q00685", name: "Commonwealth of Australia Constitution Act", collection: "Constitution", status: "InForce", isInForce: true },
  { id: "C2004A99999", name: "Old Example Act 1990", collection: "Act", status: "Repealed", isInForce: false },
];
const VERSIONS = {
  C2004A03712: { name: "Privacy Act 1988", start: "2026-12-10T00:00:00", end: "2027-01-01T00:00:00", registerId: "C2026C00555", compilationNumber: "105" },
  C2004A00109: { name: "Competition and Consumer Act 2010", start: "2026-10-27T00:00:00", end: "2027-01-01T00:00:00", registerId: "C2026C00486", compilationNumber: "168" },
  C2004Q00685: { name: "Commonwealth of Australia Constitution Act", start: "1977-07-29T00:00:00", end: null, registerId: "C2013Q00005", compilationNumber: "6" },
  C2004A99999: { name: "Old Example Act 1990", start: "1990-01-01T00:00:00", end: null, registerId: "C2004C99999", compilationNumber: "1" },
};
const page = (name) => zip({ mimetype: "application/epub+zip", "OEBPS/document_1/document_1.html": text(name) });
export const EPUBS = {
  C2004A03712: () => page("privacy-act-1988.excerpt.html"),
  C2004A00109: () => page("competition-and-consumer-act-2010.excerpt.html"),
  C2004Q00685: () => readFileSync(new URL("constitution.C2013Q00005.epub", here)),
  C2004A99999: () => page("privacy-act-1988.excerpt.html"),
};

export class FakeRegister {
  constructor(changes = {}) {
    this.changes = changes;
    this.log = [];
    this.fetch = this.fetch.bind(this);
  }

  async fetch(url) {
    const address = decodeURIComponent(String(url));
    this.log.push(address);
    if (this.changes.down) throw new TypeError("Failed to fetch");
    if (this.changes.error) return new Response("oops", { status: this.changes.error });
    const json = (body) => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    const none = () => new Response("", { status: 404 });
    let match = address.match(/\/titles\('([^']+)'\)$/);
    if (match) return json(TITLES.find((title) => title.id === match[1]));
    if (/\/titles\?/.test(address)) {
      // The live API answers these with 400 (seen on 1 January 2027).
      if (/startswith\(.*collection eq|isInForce eq/.test(address)) return new Response("Exception has been thrown by the target of an invocation.", { status: 400 });
      if (this.changes.noSuggestions && /contains\(/.test(address)) return new Response("oops", { status: 400 });
      match = address.match(/year eq (\d{4})/);
      if (match) return json({ value: TITLES.filter((title) => title.year === Number(match[1])) });
      match = address.match(/name eq '((?:[^']|'')+)'/);
      if (match) return json({ value: TITLES.filter((title) => title.name.toLowerCase() === match[1].replace(/''/g, "'").toLowerCase()) });
      match = address.match(/(startswith|contains)\(name,'((?:[^']|'')+)'\)/);
      const find = match[2].replace(/''/g, "'").toLowerCase();
      return json({ value: TITLES.filter((title) => title.collection === "Act" && (match[1] === "contains" ? title.name.toLowerCase().includes(find) : title.name.toLowerCase().startsWith(find))) });
    }
    if (/\/versions\?/.test(address)) {
      return json({ value: [] });
    }
    match = address.match(/\/versions\/Find\(titleId='([^']+)',(.+)\)$/);
    if (match) {
      const version = { ...VERSIONS[match[1]], ...(this.changes.versions?.[match[1]] || {}) };
      const asked = match[2].match(/asAt=(\d{4}-\d\d-\d\d)/);
      if (asked && asked[1] < version.start.slice(0, 10)) return none();
      return json({ titleId: match[1], ...version });
    }
    if (/\/documents\?/.test(address)) {
      const id = address.match(/titleId eq '([^']+)'/)[1];
      const { start, registerId } = { ...VERSIONS[id], ...(this.changes.versions?.[id] || {}) };
      return json({ value: [{ titleId: id, registerId, start, retrospectiveStart: start, rectificationVersionNumber: 0, uniqueTypeNumber: 0, volumeNumber: 0, sizeInBytes: 1 }] });
    }
    match = address.match(/\/documents\(titleid='([^']+)'.*?\)(\/.*)?$/);
    if (match && !match[2]) return this.changes.brokenEpub ? new Response(new Uint8Array([1, 2, 3]), { status: 200 }) : new Response(EPUBS[match[1]](), { status: 200 });
    if (match && match[2] === "/getzipitems") return json(["OEBPS/document_1/document_1.html", "mimetype"]);
    if (match) return new Response(text("privacy-act-1988.excerpt.html"), { status: 200 });
    return none();
  }
}
