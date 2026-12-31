// Reads Commonwealth legislation from the Federal Register of Legislation's public API.
// Free, no key, and it lets other sites' pages read it, so no server sits in between.

export const API = "https://api.prod.legislation.gov.au/v1";
export const SITE = "https://www.legislation.gov.au";
const CONSTITUTION_ID = "C2004Q00685";

/** The Register did not answer, or answered in a way this page cannot read. */
export class RegisterUnavailable extends Error {}

const quote = (text) => `'${text.replace(/'/g, "''")}'`;
const query = (path, options) => `${API}/${path}?${Object.entries(options).map(([key, value]) => `$${key}=${encodeURIComponent(value)}`).join("&")}`;
const day = (stamp) => (stamp ? String(stamp).slice(0, 10) : null);

export class Register {
  /**
   * :param options: fetch to use, a function giving today's date, and the EPUB and Act readers.
   */
  constructor({ fetcher = (...args) => fetch(...args), today = () => localDay(new Date()), readEpub, parseAct, timeoutMs = 45000 } = {}) {
    this.fetcher = fetcher;
    this.today = today;
    this.readEpub = readEpub;
    this.parseAct = parseAct;
    this.timeoutMs = timeoutMs;
    this.memory = new Map();
    this.requests = 0;
  }

  async get(url, kind = "json") {
    this.requests += 1;
    let response;
    try {
      response = await this.fetcher(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(this.timeoutMs) : undefined });
    } catch (error) {
      throw new RegisterUnavailable(error?.name === "TimeoutError" ? "The Federal Register of Legislation took too long to answer." : "The Federal Register of Legislation could not be reached.");
    }
    if (response.status === 404 || response.status === 204) return null;
    if (!response.ok) throw new RegisterUnavailable(`The Federal Register of Legislation answered with error ${response.status}.`);
    try {
      return kind === "json" ? await response.json() : kind === "bytes" ? await response.arrayBuffer() : await response.text();
    } catch {
      throw new RegisterUnavailable("The Federal Register of Legislation sent an answer this page cannot read.");
    }
  }

  remember(key, make) {
    if (!this.memory.has(key)) {
      const made = make();
      this.memory.set(key, made);
      made.catch(() => this.memory.delete(key));
    }
    return this.memory.get(key);
  }

  /**
   * Find a title by its exact name, then by a name it used to have.
   *
   * :return: {title, renamedFrom} or {title: null, similar} when the Register has no such title.
   */
  findTitle(name, { constitution = false } = {}) {
    return this.remember(`title:${name}:${constitution}`, async () => {
      const select = "id,name,collection,status,isInForce,nameHistory";
      if (constitution) {
        const title = await this.get(`${API}/titles('${CONSTITUTION_ID}')`);
        if (!title) throw new RegisterUnavailable("The Register did not return the Constitution.");
        return { title, renamedFrom: null };
      }
      const exact = await this.get(query("titles", { filter: `name eq ${quote(name)}`, select, top: 5 }));
      const best = pick(exact?.value);
      if (best) return { title: best, renamedFrom: null };
      // Ask for both at once. Every Act's identifier starts with C, and saying so cuts the
      // search for an old name from as long as 30 seconds to about 3.
      const similar = this.similar(name);
      const old = await this.get(query("versions", { filter: `${/\bAct\b/.test(name) ? "startswith(titleId,'C') and " : ""}name eq ${quote(name)}`, orderby: "start desc", select: "titleId,name,start,end", top: 1 }));
      if (old?.value?.length) {
        const title = await this.get(`${API}/titles('${old.value[0].titleId}')`);
        if (title) return { title, renamedFrom: { name: old.value[0].name, until: day(old.value[0].end) } };
      }
      return { title: null, similar: await similar };
    });
  }

  /**
   * Acts with a similar name, to help someone who has the title or year wrong. This is only
   * a suggestion, so a failure here never changes what the check found.
   */
  async similar(name) {
    const bare = name.replace(/\s+(18|19|20)\d\d$/, "").trim();
    const common = /^(Act|Acts|Amendment|Regulations?|Rules?|Australian?|Commonwealth|National|Protection|General|Other|with|from|and|the)$/i;
    const words = bare.split(/[\s(),]+/).filter((word) => word.length > 3 && !common.test(word)).sort((a, b) => b.length - a.length);
    // The live API refuses startswith() and isInForce together with a collection, so ask
    // for contains() and sort out the rest here. Each answer takes seconds, so ask at once.
    const ask = async (phrase) => {
      if (!phrase) return [];
      try {
        return (await this.get(query("titles", { filter: `contains(name,${quote(phrase)}) and collection eq 'Act'`, select: "id,name,collection,isInForce", top: 50 })))?.value || [];
      } catch (error) {
        if (!(error instanceof RegisterUnavailable)) throw error;
        return [];
      }
    };
    const [whole, longest] = await Promise.all([ask(bare), ask(words[0] === bare ? "" : words[0])]);
    const found = new Map((whole.length ? whole : longest).map((title) => [title.id, title]));
    const rank = (title) => (title.isInForce ? 0 : 2) + (/\bAmendment\b|Repeal|Consequential/i.test(title.name) ? 4 : 0) + title.name.length / 200;
    return [...found.values()].sort((a, b) => rank(a) - rank(b)).slice(0, 4).map((title) => ({ id: title.id, name: title.name, inForce: title.isInForce }));
  }

  /**
   * Choose the compilation to read: the one in force on a date, or the latest published.
   */
  findVersion(titleId, asAt) {
    return this.remember(`version:${titleId}:${asAt || "latest"}`, async () => {
      const point = asAt ? `asAt=${asAt}` : "asAtSpecification='Latest'";
      let version = await this.get(`${API}/versions/Find(titleId='${titleId}',${point})`);
      const today = this.today();
      if (version && !asAt && day(version.start) > today) {
        // The newest compilation can start in the future. Read today's law instead.
        version = await this.get(`${API}/versions/Find(titleId='${titleId}',asAt=${today})`) || version;
      }
      if (!version) return null;
      return {
        titleId, name: version.name, start: day(version.start), end: day(version.end), registerId: version.registerId || null,
        compilation: version.compilationNumber || null, unincorporated: Boolean(version.hasUnincorporatedAmendments),
      };
    });
  }

  /** Download and parse a compilation. Falls back to its web page when the EPUB will not open. */
  readAct(titleId, version) {
    return this.remember(`act:${titleId}:${version.registerId}`, async () => {
      const list = await this.get(query("documents", {
        filter: `titleId eq ${quote(titleId)} and registerId eq ${quote(version.registerId)} and format eq 'Epub' and type eq 'Primary'`,
        orderby: "volumeNumber asc,rectificationVersionNumber desc",
        select: "titleId,start,retrospectiveStart,rectificationVersionNumber,uniqueTypeNumber,volumeNumber,sizeInBytes",
      }));
      const volumes = new Map();
      for (const item of list?.value || []) if (!volumes.has(item.volumeNumber)) volumes.set(item.volumeNumber, item);
      if (!volumes.size) return null;
      const documents = [];
      for (const item of volumes.values()) {
        const key = documentKey(item);
        const read = await this.readVolume(key);
        documents.push(...read.map((document) => ({ ...document, path: `${key}/${document.path}` })));
      }
      return this.parseAct(documents);
    });
  }

  async readVolume(key) {
    try {
      const bytes = await this.get(key, "bytes");
      if (bytes) return await this.readEpub(bytes);
    } catch (error) {
      if (error instanceof RegisterUnavailable) throw error;
    }
    const items = await this.get(`${key}/getzipitems`);
    const pages = (items || []).filter((path) => /\.x?html?$/i.test(path)).sort((a, b) => number(a) - number(b));
    const documents = [];
    for (const path of pages) documents.push({ path, html: await this.get(`${key}/${path}`, "text") });
    if (!documents.length) throw new RegisterUnavailable("The Register's copy of this law could not be opened.");
    return documents;
  }
}

const number = (path) => Number((path.match(/(\d+)\.x?html?$/i) || [])[1] || 1e6);

/** The address of one published file, with every part of its key, so it never drifts to another version. */
export function documentKey(item) {
  return `${API}/documents(titleid='${item.titleId}',start=${item.start},retrospectivestart=${item.retrospectiveStart},rectificationversionnumber=${item.rectificationVersionNumber},type='Primary',uniqueTypeNumber=${item.uniqueTypeNumber},volumeNumber=${item.volumeNumber},format='Epub')`;
}

/** An Act wins over an instrument of the same name, and one in force over one that is not. */
function pick(titles) {
  const order = ["Constitution", "Act", "LegislativeInstrument", "NotifiableInstrument"];
  const rank = (title) => (order.includes(title.collection) ? order.indexOf(title.collection) : 9) * 2 + (title.isInForce ? 0 : 1);
  return [...(titles || [])].sort((a, b) => rank(a) - rank(b))[0] || null;
}

export function localDay(date) {
  // The Register keeps Canberra time.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}
