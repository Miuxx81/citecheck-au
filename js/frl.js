// Reads Commonwealth legislation from the Federal Register of Legislation's public API. It is
// free, needs no key and lets other sites' pages read it, so no server sits in between.
import { FORMER_NAMES } from "../data/former-names.js";

export const API = "https://api.prod.legislation.gov.au/v1";
export const SITE = "https://www.legislation.gov.au";
const SELECT = "id,name,collection,status,isInForce,nameHistory";

/** The Register did not answer, or answered in a way this page cannot read. */
export class RegisterUnavailable extends Error {}

const quote = (text) => `'${text.replace(/'/g, "''")}'`;
const query = (path, options) => `${API}/${path}?${Object.entries(options).map(([key, value]) => `$${key}=${encodeURIComponent(value)}`).join("&")}`;
const day = (stamp) => (stamp ? String(stamp).slice(0, 10) : null);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export class Register {
  /**
   * :param options: fetcher, today (a function giving the date in Canberra), readEpub, parseAct,
   *   and store: the browser's CacheStorage, to keep what was read for the next visit.
   */
  constructor({ fetcher = (...args) => fetch(...args), today = () => localDay(new Date()), readEpub, parseAct, timeoutMs = 45000, store = null } = {}) {
    Object.assign(this, { fetcher, today, readEpub, parseAct, timeoutMs, store, memory: new Map() });
  }

  /**
   * One request. A published text never changes, so it is kept for good. Every other answer is
   * kept for the day.
   */
  async get(url, kind = "json") {
    const name = kind === "json" ? `citecheck-${this.today()}` : "citecheck-texts";
    const shelf = await this.store?.open(name).catch(() => null);
    let response = await shelf?.match(url).catch(() => null);
    if (!response) {
      try {
        response = await this.fetcher(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(this.timeoutMs) });
      } catch (error) {
        throw new RegisterUnavailable(error?.name === "TimeoutError" ? "The Federal Register of Legislation took too long to answer." : "The Federal Register of Legislation could not be reached.");
      }
      if (response.status === 404 || response.status === 204) return null;
      if (!response.ok) throw new RegisterUnavailable(`The Federal Register of Legislation answered with error ${response.status}.`);
      // A full or blocked store only means asking again next time.
      await shelf?.put(url, response.clone()).catch(() => {});
    }
    try {
      return await response[{ json: "json", bytes: "arrayBuffer", text: "text" }[kind]]();
    } catch {
      await shelf?.delete(url).catch(() => {});
      throw new RegisterUnavailable("The Federal Register of Legislation sent an answer this page cannot read.");
    }
  }

  /** Drop the answers of earlier days. */
  async tidy() {
    for (const name of (await this.store?.keys()) || []) if (/^citecheck-\d/.test(name) && name !== `citecheck-${this.today()}`) await this.store.delete(name);
  }

  remember(key, make) {
    if (!this.memory.has(key)) {
      const made = make();
      this.memory.set(key, made);
      made.catch(() => this.memory.delete(key));
    }
    return this.memory.get(key);
  }

  /** Read a law before it is asked for, so the check itself has nothing to wait for. */
  async warm(name, constitution, asAt) {
    const { title } = await this.findTitle(name, constitution);
    const version = title && await this.findVersion(title.id, asAt);
    return version?.registerId ? this.readAct(title.id, version) : null;
  }

  /** Find a title by its exact name, then by a name it used to have: {title, renamedFrom, similar}. */
  findTitle(name, constitution = false) {
    return this.remember(`title:${name}`, async () => {
      if (constitution) {
        const title = await this.get(`${API}/titles('C2004Q00685')`);
        if (!title) throw new RegisterUnavailable("The Register did not return the Constitution.");
        return { title };
      }
      const exact = await this.get(query("titles", { filter: `name eq ${quote(name)}`, select: SELECT, top: 5 }));
      const best = pick(exact?.value || []);
      if (best) return { title: best };
      const similar = this.similar(name);
      const title = await this.renamed(name);
      if (!title) return { title: null, similar: await similar };
      // Each record says when a name began, so a name ended when the next one began.
      const names = [...(title.nameHistory || [])].sort((a, b) => (a.start < b.start ? -1 : 1));
      const at = names.findLastIndex((item) => same(item.name, name));
      return { title, renamedFrom: { name: names[at]?.name || name, until: at < 0 ? null : day(names[at + 1]?.start) } };
    });
  }

  /**
   * The law that once had this name, or null. The Register can take half a minute to search old
   * names, so an Act is looked up in the list the site carries, then among the Acts of its year.
   */
  async renamed(name) {
    if (!/\bAct\b/.test(name)) {
      const old = await this.get(query("versions", { filter: `name eq ${quote(name)}`, orderby: "start desc", select: "titleId", top: 1 }));
      return old?.value?.length ? this.get(`${API}/titles('${old.value[0].titleId}')`) : null;
    }
    const known = Object.keys(FORMER_NAMES).find((past) => same(past, name));
    if (known) return this.get(`${API}/titles('${FORMER_NAMES[known]}')`);
    const year = name.match(/\b(?:19|20)\d\d$/)?.[0];
    const acts = year && await this.get(query("titles", { filter: `collection eq 'Act' and year eq ${year}`, select: SELECT, top: 500 }));
    return acts?.value?.find((title) => title.nameHistory?.some((past) => same(past.name, name))) || null;
  }

  /** Acts with a similar name. Only a suggestion, so a failure here never changes the finding. */
  async similar(name) {
    const bare = name.replace(/\s+(18|19|20)\d\d$/, "").trim();
    const common = /^(Act|Acts|Amendment|Regulations?|Rules?|Australian?|Commonwealth|National|Protection|General|Other|with|from|and|the)$/i;
    const [longest] = bare.split(/[\s(),]+/).filter((word) => word.length > 3 && !common.test(word)).sort((a, b) => b.length - a.length);
    // The live API refuses startswith() and isInForce together with a collection, so sort here.
    const ask = async (phrase) => (phrase ? (await this.get(query("titles", { filter: `contains(name,${quote(phrase)}) and collection eq 'Act'`, select: "id,name,collection,isInForce", top: 50 })).catch(() => null))?.value || [] : []);
    const [whole, part] = await Promise.all([ask(bare), ask(longest === bare ? "" : longest)]);
    const rank = (title) => (title.isInForce ? 0 : 2) + (/\bAmendment\b|Repeal|Consequential/i.test(title.name) ? 4 : 0) + title.name.length / 200;
    return (whole.length ? whole : part).sort((a, b) => rank(a) - rank(b)).slice(0, 4).map(({ id, name: title }) => ({ id, name: title }));
  }

  /** The compilation in force on a date, or the latest published. */
  findVersion(titleId, asAt) {
    return this.remember(`version:${titleId}:${asAt || ""}`, async () => {
      const find = (point) => this.get(`${API}/versions/Find(titleId='${titleId}',${point})`);
      let version = await find(asAt ? `asAt=${asAt}` : "asAtSpecification='Latest'");
      // The newest compilation can start in the future. Read today's law instead.
      if (version && !asAt && day(version.start) > this.today()) version = await find(`asAt=${this.today()}`) || version;
      return version && { name: version.name, start: day(version.start), end: day(version.end), registerId: version.registerId, compilation: version.compilationNumber, unincorporated: Boolean(version.hasUnincorporatedAmendments) };
    });
  }

  /** Download and parse a compilation. */
  readAct(titleId, { registerId }) {
    return this.remember(`act:${registerId}`, async () => {
      const list = await this.get(query("documents", {
        filter: `titleId eq ${quote(titleId)} and registerId eq ${quote(registerId)} and format eq 'Epub' and type eq 'Primary'`,
        orderby: "volumeNumber asc,rectificationVersionNumber desc",
        select: "titleId,start,retrospectiveStart,rectificationVersionNumber,uniqueTypeNumber,volumeNumber,sizeInBytes",
      }));
      const volumes = (list?.value || []).filter((item, i, all) => all.findIndex((other) => other.volumeNumber === item.volumeNumber) === i);
      if (!volumes.length) return null;
      const read = await Promise.all(volumes.map(async (item) => {
        // The whole key, so the address never drifts to another version.
        const key = `${API}/documents(titleid='${item.titleId}',start=${item.start},retrospectivestart=${item.retrospectiveStart},rectificationversionnumber=${item.rectificationVersionNumber},type='Primary',uniqueTypeNumber=${item.uniqueTypeNumber},volumeNumber=${item.volumeNumber},format='Epub')`;
        return (await this.readVolume(key)).map((document) => ({ ...document, path: `${key}/${document.path}` }));
      }));
      return this.parseAct(read.flat());
    });
  }

  /** The EPUB, or its separate web pages when the EPUB will not open. */
  async readVolume(key) {
    const bytes = await this.get(key, "bytes");
    const opened = bytes && await this.readEpub(bytes).catch(() => null);
    if (opened) return opened;
    const number = (path) => Number((path.match(/(\d+)\.x?html?$/i) || [])[1] || 1e6);
    const pages = ((await this.get(`${key}/getzipitems`)) || []).filter((path) => /\.x?html?$/i.test(path)).sort((a, b) => number(a) - number(b));
    if (!pages.length) throw new RegisterUnavailable("The Register's copy of this law could not be opened.");
    return Promise.all(pages.map(async (path) => ({ path, html: await this.get(`${key}/${path}`, "text") })));
  }
}

/** An Act wins over an instrument of the same name, and one in force over one that is not. */
function pick(titles) {
  const order = ["Constitution", "Act", "LegislativeInstrument", "NotifiableInstrument"];
  const rank = (title) => ((order.indexOf(title.collection) + 1) || 9) * 2 + (title.isInForce ? 0 : 1);
  return titles.sort((a, b) => rank(a) - rank(b))[0];
}

/** The Register keeps Canberra time. */
export const localDay = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(date);
