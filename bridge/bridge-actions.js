// What other agent sites may use: two reads of public legislation. They run in a hidden
// frame on this site's origin and cannot see anyone's desk.
import { publicReads } from "../js/agent-tools.js";
import { Checker } from "../js/checker.js";
import { readEpub } from "../js/epub.js";
import { Register } from "../js/frl.js";
import { parseAct } from "../js/statute.js";

export function registerActions(actions) {
  const checker = new Checker({ register: new Register({ readEpub, parseAct }) });
  for (const action of publicReads(checker)) {
    actions.register({ ...action, availability: "bridge", callerOrigins: ["*"] });
  }
}
