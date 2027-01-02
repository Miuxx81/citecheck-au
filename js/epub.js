// Opens the EPUB files the Federal Register of Legislation publishes, in the browser,
// with no library: an EPUB is a ZIP, and browsers can inflate one natively.

const LOCAL = 0x04034b50;
const CENTRAL = 0x02014b50;
const END = 0x06054b50;

/**
 * Return the EPUB's text documents in reading order.
 *
 * :param buffer: The EPUB's bytes, as an ArrayBuffer.
 * :return: A promise of [{path, html}], volume 1 first.
 * :raises Error: When the bytes are not a readable ZIP or hold no document.
 */
export async function readEpub(buffer) {
  const view = new DataView(buffer);
  const files = listFiles(view).filter((file) => /\.x?html?$/i.test(file.name));
  if (!files.length) throw new Error("The Register's file holds no text document.");
  files.sort((a, b) => documentNumber(a.name) - documentNumber(b.name));
  const documents = [];
  for (const file of files) {
    documents.push({ path: file.name, html: await inflate(view, file) });
  }
  return documents;
}

/** OEBPS/document_2/document_2.html is the second document. */
export function documentNumber(path) {
  const match = path.match(/document_(\d+)\.x?html?$/i);
  return match ? Number(match[1]) : 1e6;
}

export function listFiles(view) {
  let end = -1;
  for (let at = view.byteLength - 22; at >= Math.max(0, view.byteLength - 65557); at--) {
    if (view.getUint32(at, true) === END) { end = at; break; }
  }
  if (end < 0) throw new Error("The Register's file is not a readable EPUB.");
  const count = view.getUint16(end + 10, true);
  let at = view.getUint32(end + 16, true);
  const names = new TextDecoder();
  const files = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== CENTRAL) throw new Error("The Register's file is damaged.");
    const nameLength = view.getUint16(at + 28, true);
    files.push({
      method: view.getUint16(at + 10, true),
      size: view.getUint32(at + 20, true),
      offset: view.getUint32(at + 42, true),
      name: names.decode(new Uint8Array(view.buffer, view.byteOffset + at + 46, nameLength)),
    });
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return files;
}

export async function inflate(view, file) {
  if (view.getUint32(file.offset, true) !== LOCAL) throw new Error("The Register's file is damaged.");
  const start = file.offset + 30 + view.getUint16(file.offset + 26, true) + view.getUint16(file.offset + 28, true);
  const bytes = new Uint8Array(view.buffer, view.byteOffset + start, file.size);
  if (file.method === 0) return new TextDecoder().decode(bytes);
  if (file.method !== 8) throw new Error("The Register's file uses a compression this page cannot read.");
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Response(stream).text();
}
