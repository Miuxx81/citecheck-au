// Reads Commonwealth legislation from the Federal Register of Legislation's public API. It is
// free, needs no key and lets other sites' pages read it, so no server sits in between.

import { ActNames, NameSearch } from "./search.js";

export const API = "https://api.prod.legislation.gov.au/v1";
export const SITE = "https://www.legislation.gov.au";
const CONSTITUTION = "C2004Q00685";
const NEWEST = 20;
const SEASON = 92 * 86400000;
const SELECT = "id,name,collection,status,isInForce,nameHistory";

/** The Register did not answer, or answered in a way this page cannot read. */
export class RegisterUnavailable extends Error {}

const quote = (text) => `'${text.replace(/'/g, "''")}'`;
const query = (path, options) => `${API}/${path}?${Object.entries(options).map(([key, value]) => `$${key}=${encodeURIComponent(value)}`).join("&")}`;
const day = (stamp) => (stamp ? String(stamp).slice(0, 10) : null);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** The names the site carries. They are a third of its weight, so they load when first needed. */
const carried = () => (carried.once ||= import("../data/titles.js").then(({ ACTS, BUILT, FORMER, RULES }) => {
  const ids = new Map([...Object.entries(FORMER), ...Object.entries(RULES), ...Object.entries(ACTS)].map(([name, id]) => [name.toLowerCase(), id]));
  const now = new Map(Object.entries(ACTS).map(([name, id]) => [id, name]));
  const all = [...Object.keys(ACTS), ...Object.keys(FORMER), ...Object.keys(RULES)];
  const search = new NameSearch(all);
  return { built: BUILT, search, names: new ActNames(all, search), idOf: (name) => ids.get(name.toLowerCase()), nowOf: (name) => (FORMER[name] ? now.get(FORMER[name]) || null : null) };
}).catch(() => ({ built: "1901-01-01", search: new NameSearch([]), names: new ActNames([]), idOf: () => null, nowOf: () => null })));

/**
 * Ask once more when there is no answer after three seconds, and take the first to come. The same
 * small question takes the Register from one second to fourteen, whatever it is asked.
 */
const patient = (ask) => new Promise((done, fail) => {
  const again = setTimeout(() => ask().then(done, () => {}), 3000);
  ask().then(done, fail).finally(() => clearTimeout(again));
});

export class Register {
  /**
   * :param options: fetcher, today (a function giving the date in Canberra), readEpub, parseAct,
   *   and store: the browser's CacheStorage. It is used only while "keeping" is on.
   */
  constructor({ fetcher = (...args) => fetch(...args), today = () => localDay(new Date()), readEpub, parseAct, timeoutMs = 45000, store = null } = {}) {
    Object.assign(this, { fetcher, today, readEpub, parseAct, timeoutMs, store, keeping: false, memory: new Map() });
  }

  /**
   * One request. A published text never changes, so it is kept for good. Every other answer is
   * kept for the day.
   */
  async get(url, kind = "json") {
    const name = kind === "json" ? `citecheck-${this.today()}` : "citecheck-texts";
    const shelf = this.keeping ? await this.store?.open(name).catch(() => null) : null;
    let response = await shelf?.match(url).catch(() => null);
    if (!response) {
      try {
        const ask = async () => this.fetcher(url, { credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(this.timeoutMs) });
        response = await (kind === "json" ? patient(ask) : ask());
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

  /** Drop the answers of earlier days, or everything kept. */
  async tidy(all = false) {
    for (const name of (await this.store?.keys()) || []) if (name.startsWith("citecheck-") && (all || (/\d/.test(name) && name !== `citecheck-${this.today()}`))) await this.store.delete(name);
  }

  remember(key, make) {
    if (!this.memory.has(key)) {
      const made = make();
      this.memory.set(key, made);
      made.catch(() => this.memory.delete(key));
    }
    return this.memory.get(key);
  }

  /** Fetch a law's text, to read ahead of a check, or beside the search for its title. */
  async warm(name, constitution, asAt) {
    const id = constitution ? CONSTITUTION : (await carried()).idOf(name) || (await this.findTitle(name)).title?.id;
    const version = id && await this.findVersion(id, asAt);
    return version?.registerId ? this.readAct(id, version) : null;
  }

  /** Find a title by its exact name, or by a name it used to have: {title, renamedFrom, similar}. */
  findTitle(name, constitution = false) {
    return this.remember(`title:${name}`, async () => {
      const known = (title) => title && (constitution || [title, ...(title.nameHistory || [])].some((item) => same(item.name, name)));
      const id = constitution ? CONSTITUTION : (await carried()).idOf(name);
      let title = id && await this.get(`${API}/titles('${id}')`);
      if (!known(title)) title = await this.search(name);
      if (!title && constitution) throw new RegisterUnavailable("The Register did not return the Constitution.");
      if (!title) return { title: null, similar: await this.similar(name) };
      if (constitution || same(title.name, name)) return { title };
      // Each record says when a name began, so a name ended when the next one began.
      const names = [...(title.nameHistory || [])].sort((a, b) => (a.start < b.start ? -1 : 1));
      const at = names.findLastIndex((item) => same(item.name, name));
      return { title, renamedFrom: { name: names[at]?.name || name, until: at < 0 ? null : day(names[at + 1]?.start) } };
    });
  }

  /**
   * Ask the Register for a name, then for one that a law used to have. Its search of old names can
   * take half a minute. The site's list has every name that an Act has had, and has been looked in
   * by now. When the list is over three months old or did not load, ask for the names of all the Acts of
   * that year as well, which takes three to thirteen seconds.
   */
  async search(name) {
    const titles = async (filter, top) => (await this.get(query("titles", { filter, select: SELECT, top })))?.value || [];
    const [best] = (await titles(`name eq ${quote(name)}`, 5)).sort((a, b) => rank(a) - rank(b));
    if (best) return best;
    if (/\bAct\b/.test(name)) {
      const year = Date.parse(this.today()) - Date.parse((await carried()).built) > SEASON && name.match(/\b(?:19|20)\d\d$/)?.[0];
      return year ? (await titles(`collection eq 'Act' and year eq ${year}`, 500)).find((title) => title.nameHistory?.some((past) => same(past.name, name))) : null;
    }
    const old = await this.get(query("versions", { filter: `name eq ${quote(name)}`, orderby: "start desc", select: "titleId", top: 1 }));
    return old?.value?.length ? this.get(`${API}/titles('${old.value[0].titleId}')`) : null;
  }

  /** The names of Acts, to recognise one in running text. */
  async names() { return (await carried()).names; }

  /** Acts whose name is close to this one: [{name, now, exact}]. Only a suggestion. now is the present name of an Act that was renamed. */
  async suggest(text, limit = 5) {
    const { search, idOf, nowOf } = await carried();
    return search.find(text, limit).map(({ name }) => ({ name, now: nowOf(name), exact: Boolean(idOf(text.trim())) && same(name, text.trim()) }));
  }

  async similar(name) { return (await this.suggest(name, 4)).map((one) => one.name); }

  /** The files of a law: of one compilation, or of the newest ones. */
  async files(titleId, registerId) {
    const list = await this.get(query("documents", {
      filter: `titleId eq ${quote(titleId)}${registerId ? ` and registerId eq ${quote(registerId)}` : ""} and format eq 'Epub' and type eq 'Primary'`,
      orderby: "start desc,volumeNumber asc,rectificationVersionNumber desc",
      select: "titleId,registerId,start,retrospectiveStart,rectificationVersionNumber,uniqueTypeNumber,volumeNumber,sizeInBytes",
      ...(!registerId && { top: NEWEST }),
    }));
    return list?.value || [];
  }

  /** Asked for beside the version, which says which of them is in force. That saves waiting twice. */
  newest(titleId) { return this.remember(`files:${titleId}`, () => this.files(titleId)); }

  /** The compilation in force on a date, or the latest published. */
  findVersion(titleId, asAt) {
    if (!asAt) this.newest(titleId).catch(() => {});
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
      const ahead = await this.memory.get(`files:${titleId}`)?.catch(() => []) || [];
      // A list that ends in the middle of this compilation may lack a volume.
      const cut = ahead.length >= NEWEST && ahead.at(-1).registerId === registerId;
      const own = cut ? [] : ahead.filter((item) => item.registerId === registerId);
      const volumes = (own.length ? own : await this.files(titleId, registerId)).filter((item, i, all) => all.findIndex((other) => other.volumeNumber === item.volumeNumber) === i);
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
const rank = ({ collection, isInForce }) => ((["Constitution", "Act", "LegislativeInstrument", "NotifiableInstrument"].indexOf(collection) + 1) || 9) * 2 + (isInForce ? 0 : 1);

/** The Register keeps Canberra time. */
export const localDay = (date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Australia/Sydney" }).format(date);
