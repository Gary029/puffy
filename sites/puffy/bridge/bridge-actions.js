// Shared with other agent sites: only the public repair guide, never this machine's state.
import { lookUpFault } from "../js/fault-facts.js";
export function registerActions(actions) {
  actions.register(lookUpFault({ availability: "bridge", callerOrigins: ["*"] }));
}
