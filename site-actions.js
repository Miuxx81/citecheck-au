// Registers this page's actions with the agent runtime. agent-manifest.json loads this
// module, and only the names in its "actions.agentTools" become tools for the agents.
import { App } from "./js/app.js";
import { deskActions, publicReads } from "./js/agent-tools.js";

export function registerActions(actions) {
  for (const action of publicReads(App.desk.checker)) actions.register(action);
  for (const action of deskActions(() => App.desk, (id) => App.show(id))) actions.register(action);
}
