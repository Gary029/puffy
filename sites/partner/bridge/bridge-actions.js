// Shared with other agent sites: a public stock read for anyone, and a part request that
// only the sites of this demo may start and only the visitor can finish, in this site's own window.
import { findPart } from "../js/find-part.js";
import { prepareWindow, requestPart } from "./request-window.js";
export function registerActions(actions) {
  prepareWindow();
  actions.register(findPart({ availability: "bridge", callerOrigins: ["*"] }));
  actions.register(requestPart());
}
