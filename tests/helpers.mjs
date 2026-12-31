import { readFileSync } from "node:fs";
import { Checker } from "../js/checker.js";
import { Desk } from "../js/desk.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";
import { FakeRegister } from "./fake_register.mjs";

export const TODAY = "2027-01-01";
export const now = () => new Date(`${TODAY}T01:00:00Z`);
export const root = new URL("../", import.meta.url);
export const file = (name) => readFileSync(new URL(name, root), "utf8");

/** A checker wired to the stand-in Register. changes can break it on purpose. */
export function setUp(changes = {}) {
  const fake = new FakeRegister(changes);
  const register = new Register({ fetcher: fake.fetch, readEpub, parseAct, today: () => TODAY });
  const checker = new Checker({ register, now });
  const check = (citation, claim = "", asAt = "") => checker.check({ citation, claim, asAt });
  return { fake, register, checker, check };
}

export function newDesk(options = {}) {
  const parts = setUp(options.changes);
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
  return { ...parts, storage, desk: new Desk({ checker: parts.checker, storage: options.storage ?? storage, now }) };
}

export async function realConstitution() {
  const bytes = readFileSync(new URL("tests/fixtures/constitution.C2013Q00005.epub", root));
  return parseAct(await readEpub(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)));
}
