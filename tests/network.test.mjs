// The published agent network: what each agent can do, and what none of them can.
import assert from "node:assert/strict";
import { test } from "node:test";
import { deskActions, publicReads } from "../js/agent-tools.js";
import { ActionRegistry } from "../runtime/actions.js";
import { file, newDesk, setUp } from "./helpers.mjs";

const manifest = JSON.parse(file("agent-manifest.json"));
const network = JSON.parse(file("citecheck_au.network.json"));
const agents = network.tools.filter((tool) => tool.instructions);
const { desk } = newDesk();
const actions = [...publicReads(desk.checker), ...deskActions(() => desk)];
const run = (name, args = {}) => actions.find((action) => action.name === name).execute(args);

test("the manifest and the page offer the same actions", () => {
  assert.deepEqual(manifest.actions.agentTools, actions.map((action) => action.name));
});

test("no action lets an agent decide, delete or clear", () => {
  const code = file("js/agent-tools.js");
  assert.ok(!/\.(decide|undecide|remove|clear)\(/.test(code));
  assert.ok(!actions.some((action) => action.effect === "irreversible"));
});

test("the front agent cannot record a reading", () => {
  const front = agents.find((agent) => agent.name === manifest.networks[0].front_man);
  assert.ok(!front.tools.includes("website_add_reading"));
});

test("other sites get the three public reads and nothing from the desk", async () => {
  const { registerActions } = await import("../bridge/bridge-actions.js");
  const shared = [];
  registerActions({ register: (action) => shared.push(action) });
  assert.deepEqual(shared.map((action) => action.name), ["check_citation", "check_text", "read_provision"]);
  assert.ok(shared.every((action) => action.effect === "read" && action.availability === "bridge"));
});

test("the runtime accepts every action's definition", () => {
  assert.equal(typeof ActionRegistry, "function");
  const registry = new ActionRegistry();
  for (const action of actions) registry.register({ base: "http://localhost/", network: "citecheck_au" }, action);
});

test("a reader is not told what the check found", async () => {
  const { id } = await run("add_check", { citation: "Privacy Act 1988 (Cth) s 26WK(2)", claim: "An entity must notify the Commissioner within 72 hours." });
  const seen = JSON.stringify(run("get_check_text", { check_id: id }));
  assert.ok(seen.includes("give a copy of the statement"));
  assert.ok(!/no_basis|No basis|verdict/.test(seen));
});

test("check_citation leaves the desk as it was", async () => {
  const before = desk.items.length;
  const result = await run("check_citation", { citation: "Constitution s 92" });
  assert.equal(result.verdict, "exists");
  assert.equal(desk.items.length, before);
});

test("read_provision gives a reason instead of text it does not have", async () => {
  const result = await run("read_provision", { citation: "Mabo v Queensland (No 2) (1992) 175 CLR 1" });
  assert.equal(result.ok, false);
  assert.ok(!("provision" in result));
});

test("a long provision is cut openly and fits one tool result", async () => {
  const { checker } = setUp();
  const [check] = publicReads(checker);
  const result = await check.execute({ citation: "Privacy Act 1988 (Cth) s 6", claim: "An agency includes a Minister." });
  assert.ok(JSON.stringify(result).length < 60000);
  assert.match(result.provision.cut, /Only the first/);
});
