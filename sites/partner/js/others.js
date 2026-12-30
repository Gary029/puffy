import { ActionBridgeClient, setActionWindowPrompt } from "../runtime/action-transport.js";
import { HERE, SITES } from "./config.js";
import { PARTS } from "./parts.js";
import { rupiah, wait } from "./store.js";

const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const words = (s, max) => typeof s === "string" && s.trim() && s.length <= max;
const late = (ms) => new Promise((_, reject) => setTimeout(() => reject(new Error("No answer in time.")), ms));

/**
 * Asks the other sites through their action bridges, without an AI model.
 * Nothing here runs until the visitor says yes in this page's own window. Another site wrote each answer, so nothing in it is trusted.
 */
export class Others {
  static byId = new Map(SITES.filter((s) => s.id !== HERE).map((s) => [s.id, s]));
  static used = new Set(); // references already given. Each counts once
  static direct = null; // set while the visitor's own click is opening a window
  static askToOpen = null; // the page's question before a window the AI wants, set by site.js

  /** A click on this page opens the other site's window at once. One the AI asks for needs a click first, or the browser would block it. */
  static installPrompt() {
    setActionWindowPrompt(async ({ url, origin, brand }) => {
      const open = () => window.open(url, "_blank", "popup,width=700,height=720");
      const name = [...Others.byId.values()].find((s) => s.origin === origin)?.name || brand; const { direct } = Others;
      const opened = direct ? open() : await Others.askToOpen?.(name, open);
      if (!opened) throw new Error("The window did not open, so nothing was requested.");
      direct?.(opened); return opened;
    });
  }

  static async call(site, name, args, popup) {
    const client = new ActionBridgeClient(`${site.origin}/bridge/action-bridge.html`, site.name);
    try {
      await client.connect(popup);
      const answer = client.request("execute", { name, args, requestId: crypto.randomUUID() });
      return await (popup ? answer : Promise.race([answer, late(10000)]));
    } finally { client.dispose(); }
  }

  /** What a site says about a part, checked. Null when it did not answer. */
  static async find(site, partId) {
    try { return Others.vet(site, partId, await Others.call(site, "find_part", { partId, quantity: 1 }, false)); } catch { return null; }
  }

  /** Keep an offer only if it is complete, possible and allowed. What comes out is in our words. Only the terms are the other site's. */
  static vet(site, partId, a, quantity = 1) {
    const part = PARTS[partId]; const banned = part.airPath && site.kind === "workshop";
    const said = [a?.ready && `Ready ${a.ready}`, a?.total, a?.terms].filter((w) => typeof w === "string").join(". ").slice(0, 160);
    const refuse = (reason) => ({ ok: false, refused: true, said, reason: `We refused this answer. ${reason}` });
    if (!a || typeof a !== "object") return refuse("We cannot read it.");
    if (a.ok === false) return { ok: false, reason: banned ? `They do not make this part, because it touches ${part.touches}.` : "They cannot supply this part now." };
    if (banned) return refuse(`A workshop may not make a part that touches ${part.touches}.`);
    if (a.ok !== true || a.partId !== partId || a.quantity !== quantity || !count(a.days, 365) || !count(a.priceEach, 1e9) || !words(a.terms, 160)) return refuse("Its details do not add up.");
    return { ok: true, days: a.days, ready: wait(a.days), total: rupiah(a.priceEach * quantity), terms: a.terms.trim() };
  }

  /** Open the other site's own window, where the visitor confirms. `opened` gets that window. */
  static async request(site, partId, opened) {
    Others.direct = opened;
    // connect() asks for the window before its first wait, still inside the visitor's click.
    const answer = Others.call(site, "request_part", { partId, quantity: 1 }, true);
    Others.direct = null;
    try { return Others.receipt(site, await answer); } catch (error) {
      return { ok: false, reason: /did not open/.test(error.message) ? "Your browser blocked the window. Allow windows for this site, then try again." : `The window closed before an answer came back. If you confirmed there, ${site.name} lists it under "Your requests".` };
    }
  }

  /** Only a real reference of that site counts, and only once. */
  static receipt(site, a) {
    if (a?.ok !== true) return { ok: false, reason: "Nothing was requested. You cancelled it, or they could not supply it." };
    if (!new RegExp(`^${site.prefix}-[A-Z0-9]{5}$`).test(a.reference) || Others.used.has(a.reference)) return { ok: false, reason: `We cannot read the reference ${site.name} gave. Check with them before you ask again.` };
    Others.used.add(a.reference); return { ok: true, reference: a.reference };
  }

  /** Puffy's public guide for one fault, checked. Null when it did not answer well. */
  static async fault(faultId) {
    try {
      const { name, rule } = await Others.call(Others.byId.get("puffy"), "look_up_fault", { faultId }, false);
      return words(name, 80) && words(rule, 300) ? { name: name.trim(), rule: rule.trim() } : null;
    } catch { return null; }
  }
}
