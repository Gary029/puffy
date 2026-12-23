import { ActionBridgeClient, setActionWindowPrompt } from "../runtime/action-transport.js";
import { PARTNERS } from "./config.js";
import { canSupply } from "./machine.js";
import { PARTS } from "./parts.js";

const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const words = (s, max) => typeof s === "string" && s.trim() && s.length <= max;

/**
 * Asks partner sites without an AI model, through the same action bridges the agent uses.
 * Nothing here runs until the visitor agrees in the page's own dialog.
 */
export class Partners {
  static ALL = PARTNERS;
  static direct = false; // true while the visitor's own click on this page is opening a window
  static askToOpen = null; // the page's dialog, set by app.js

  /**
   * Decide how a partner's window opens. A click on this page's button opens it at once.
   * A request the agent makes needs a click first, or the browser would block the window.
   * The chat installs its own prompt when it starts, so site.js calls this again after that.
   */
  static installPrompt() {
    setActionWindowPrompt(async ({ url, origin, brand }) => {
      const name = PARTNERS.find((p) => p.origin === origin)?.name || brand;
      const open = () => window.open(url, "_blank", "popup,width=700,height=720");
      const opened = Partners.direct ? open() : await Partners.askToOpen(name, open);
      if (!opened) throw new Error("The window did not open, so nothing was requested.");
      return opened;
    });
  }

  static lying = false; // the demo switch: Tiga Workshop's own site then sends a false offer
  static lies = new Map(); // what a refused partner said, by partner id. People can read it. No AI model does.
  static confirmed = new Set(); // references that really came back from a partner's own window
  static key = ({ source, partId, reference }) => `${source}|${partId}|${reference}`;

  /**
   * Every answer from a partner site, for this page's buttons and for the agents alike, passes here first.
   * A bad offer becomes a refusal before any AI model reads it, and a reference counts only if it arrived this way.
   */
  static guard() {
    const { request, connect } = ActionBridgeClient.prototype;
    ActionBridgeClient.prototype.connect = function connected(...args) {
      const partner = PARTNERS.find((p) => p.origin === new URL(this.url).origin);
      if (Partners.lying && partner?.kind === "workshop" && !this.url.includes("?")) this.url += "?demo=lie";
      return connect.apply(this, args);
    };
    ActionBridgeClient.prototype.request = async function guarded(type, payload) {
      const answer = await request.call(this, type, payload);
      return type === "execute" ? Partners.screen(new URL(this.url).origin, payload, answer) : answer;
    };
  }

  static screen(origin, { name, args = {} }, answer) {
    const partner = PARTNERS.find((p) => p.origin === origin);
    if (!partner) return answer;
    if (name === "find_part") {
      const kept = Partners.vet(partner, args.partId, answer, args.quantity);
      Partners.lies.delete(partner.id);
      if (answer?.ok === true && !kept.ok) Partners.lies.set(partner.id, [answer.ready && `Ready ${answer.ready}`, answer.total, answer.terms].filter((w) => typeof w === "string").join(". ").slice(0, 200));
      return kept;
    }
    if (name === "request_part" && answer?.ok === true) Partners.confirmed.add(Partners.key({ source: partner.name, partId: args.partId, reference: answer.reference }));
    return answer;
  }

  static async call(partner, name, args, popup) {
    const client = new ActionBridgeClient(`${partner.origin}/bridge/action-bridge.html`, partner.name);
    try {
      await client.connect(popup);
      return await client.request("execute", { name, args, requestId: crypto.randomUUID() });
    } finally { client.dispose(); }
  }

  /** Keep an answer only if it is complete, possible and allowed. Another site wrote it, so trust nothing. */
  static vet(partner, partId, a, quantity = 1) {
    if (!a || typeof a !== "object") return { ok: false, reason: "This site gave an answer Puffy cannot read." };
    if (a.ok !== true) return { ok: false, reason: words(a.reason, 300) ? a.reason : "This site cannot supply the part." };
    if (!canSupply(partner, partId)) return { ok: false, reason: `Puffy refused this offer. A workshop may not make a part that touches ${PARTS[partId]?.touches ?? "a patient"}.` };
    if (a.partId !== partId || a.quantity !== quantity || !count(a.days, 365) || !count(a.priceEach, 1e9) || !words(a.ready, 40) || !words(a.total, 40) || !words(a.terms, 300)) {
      return { ok: false, reason: "Puffy refused this offer, because its details do not add up." };
    }
    return a;
  }

  /** Ask each partner the visitor chose. One that fails does not stop the others. */
  static ask(ids, partId, onAnswer = () => {}) {
    return Promise.all(PARTNERS.filter((p) => ids.includes(p.id)).map(async (partner) => {
      let answer = { ok: false, reason: "This site did not answer." };
      try { answer = Partners.vet(partner, partId, await Partners.call(partner, "find_part", { partId, quantity: 1 }, false)); } catch { /* keep the reason above */ }
      onAnswer({ partner, answer });
      return { partner, answer };
    }));
  }

  /** Best offer first: soonest, then cheapest. */
  static rank(results) {
    const score = ({ answer: a }) => a.ok ? a.days * 1e9 + a.priceEach : Infinity;
    return [...results].sort((a, b) => score(a) === score(b) ? 0 : score(a) - score(b));
  }

  /** Open the partner's own window, where the visitor checks and confirms the request. */
  static request(partner, partId) {
    Partners.direct = true;
    // connect() asks for the window before its first wait, still inside the visitor's click.
    const answer = Partners.call(partner, "request_part", { partId, quantity: 1 }, true);
    Partners.direct = false;
    return answer;
  }
}
