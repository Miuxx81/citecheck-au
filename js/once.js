/**
 * Keep what a function gave for each text. The same lines of an Act are read for every citation
 * of it, and an essay cites an Act many times. What is kept must not be changed by its readers.
 */
export function once(read, most = 20000) {
  const kept = new Map();
  return (text) => {
    const key = String(text);
    if (!kept.has(key)) { if (kept.size >= most) kept.clear(); kept.set(key, read(key)); }
    return kept.get(key);
  };
}
