// Shared with other agent sites: a public stock read for anyone, and a part request that
// only Puffy may start and only the visitor can finish, in this site's own window.
import { findPart } from "../js/find-part.js";
import { requestPart } from "./request-window.js";
export function registerActions(actions) {
  actions.register(findPart({ availability: "bridge", callerOrigins: ["*"] }));
  actions.register(requestPart());
}
