import { Store } from "../js/store.js";
import { SITE } from "../js/data.js";
import { partInput } from "../js/find-part.js";
import { CALLERS, SITES } from "../js/config.js";
import { button, Clicks, el, windowTitle } from "../js/dom.js";
import { requestForm } from "../js/request-form.js";

const SENT = "request-sent"; // kept until this window closes, so a reload can say what happened
const sent = { get: () => { try { return sessionStorage.getItem(SENT); } catch { return null; } }, set: (v) => { try { sessionStorage.setItem(SENT, v); } catch { /* storage is off */ } } };
const box = el("main", { className: "window" });
const say = (title, text, ...more) => { box.replaceChildren(windowTitle(title, "h1"), el("p", { textContent: text }), ...more); box.firstChild.focus(); };

/** A request the visitor checks and confirms in this site's own window. */
export const requestPart = () => ({
  name: "request_part", effect: "irreversible", availability: "bridge", callerOrigins: CALLERS, confirmsInWindow: true, inputSchema: partInput,
  description: "Request a part, only once the technician agrees. Call website_find_part first. A window opens on this site, where the technician types their own details and confirms, so never ask for them. Returns the reference, or ok false with the reason, such as the technician cancelling.",
  execute: (args, context) => new Promise((resolve) => show(Store.find(args.partId, args.quantity), context?.callerOrigin, resolve)),
});

/** What the window shows before the other site has asked for something, or after a reload. Then the other site cannot reach it any more. */
export function prepareWindow() {
  if (!window.opener || window.top !== window) return; // the hidden frame shows nothing
  document.title = `Request a part, ${SITE.name}`; document.documentElement.lang = "en";
  document.head.append(el("meta", { name: "viewport", content: "width=device-width, initial-scale=1" }), el("link", { rel: "stylesheet", href: new URL("../styles.css", import.meta.url).href }), el("link", { rel: "icon", href: new URL("../favicon.svg", import.meta.url).href }));
  document.body.append(el("header", { className: "top" }, el("span", { className: "brand", textContent: SITE.name })), box);
  const close = el("div", { className: "row" }, button("Close this window", "main", () => window.close()));
  if (performance.getEntriesByType("navigation")[0]?.type !== "reload") say("One moment", "The request is loading.");
  else if (sent.get()) say("Request sent", `Your reference is ${sent.get()}. You can close this window.`, close);
  else say("This request was not finished", "The page was loaded again, so nothing was requested. Close this window, go back to the site that asked, and ask again.", close);
}

function show(offer, caller, resolve) {
  const from = SITES.find((s) => s.origin === caller)?.name ?? "Another site";
  // Say why before the window goes away.
  const refuse = (refusal) => say("We cannot supply this now", `${refusal.reason} Nothing was requested.`, el("div", { className: "row" }, button("Go back", "main", () => resolve(refusal))));
  if (!offer.ok) { refuse(offer); return; }
  box.replaceChildren(...requestForm(offer, {
    tag: "h1", note: `${from} asked us for this. Your details stay on ${SITE.name}'s site. Only the reference goes back.`,
    end(receipt) {
      if (!receipt.ok) { refuse(receipt); return; }
      sent.set(receipt.reference); say("Request sent", `Your reference is ${receipt.reference}. This window closes now.`); resolve(receipt);
    },
    cancel() { say("Cancelled", "Nothing was requested. This window closes now."); resolve({ ok: false, reason: `The request to ${SITE.name} was cancelled. Nothing was requested.` }); },
  }));
  Clicks.moved(); box.querySelector("input").focus();
}
