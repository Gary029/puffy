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
      return Partners.window = opened;
    });
  }

  static working = () => {}; // told when a partner site starts and ends its work, so the page can show it
  static window = null; // the partner window that is open, so the page can bring it back or close it
  static lying = false; // the demo switch: Tiga Workshop's own site then sends a false offer
  static lies = new Map(); // what a refused partner said, by partner id. People can read it. No AI model does.
  static words = new Map(); // why a partner said no, in its own words, by partner id. For people only, like `lies`.
  static offers = new Map(); // the last good offer, by partner and part, so a request keeps its day and terms
  static confirmed = new Map(); // references that really came back from a partner's own window
  static used = new Set(); // references already saved, or given before. Each counts once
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
      if (type === "execute" && payload?.name === "request_part" && !this.popup) return { ok: false, reason: "A part is only requested in the partner's own window." }; // so a person has seen it
      const answer = await request.call(this, type, payload);
      if (type !== "execute") return answer;
      const kept = Partners.screen(new URL(this.url).origin, payload, answer);
      return kept?.terms && !this.forPeople ? { ...kept, terms: "The partner's window shows its terms. Tell the technician to read them there." } : kept; // an AI never reads the partner's own words here
    };
  }

  static screen(origin, { name, args = {} }, answer) {
    const partner = PARTNERS.find((p) => p.origin === origin);
    if (!partner) return answer;
    if (name === "find_part") {
      const kept = Partners.vet(partner, args.partId, answer, args.quantity);
      Partners.lies.delete(partner.id); Partners.words.delete(partner.id);
      if (kept.ok) Partners.offers.set(`${partner.id}|${args.partId}|${kept.quantity}`, { ready: kept.ready, total: kept.total, terms: kept.terms, returnDays: kept.returnDays });
      else if (!kept.refused && typeof answer?.reason === "string") Partners.words.set(partner.id, answer.reason.slice(0, 200));
      if (kept.refused) Partners.lies.set(partner.id, [answer?.ready && `Ready ${answer.ready}`, answer?.total, answer?.terms].filter((w) => typeof w === "string").join(". ").slice(0, 200));
      return kept;
    }
    return name === "request_part" ? Partners.receipt(partner, args, answer) : { ok: false, reason: "Puffy does not use this action." };
  }

  static async call(partner, name, args, popup) {
    const client = new ActionBridgeClient(`${partner.origin}/bridge/action-bridge.html`, partner.name);
    client.forPeople = true;
    try {
      await client.connect(popup);
      return await client.request("execute", { name, args, requestId: crypto.randomUUID() });
    } finally { client.dispose(); }
  }

  /**
   * Keep an answer only if it is complete, possible and allowed. Another site wrote it, so trust nothing.
   * What comes out is in Puffy's words. Only the terms are the partner's own, and they stay short.
   */
  static vet(partner, partId, a, quantity = 1) {
    const no = (reason, refused = true) => ({ ok: false, from: partner.name, reason, ...(refused && { refused }) });
    if (!a || typeof a !== "object") return no("This site gave an answer Puffy cannot read.");
    const may = canSupply(partner, partId); const part = PARTS[partId];
    if (a.ok !== true) {
      // A shop may point to another one. Only sites Puffy knows, and only for parts they may supply.
      const suggests = PARTNERS.filter((p) => p !== partner && Array.isArray(a.suggest) && a.suggest.includes(p.id) && canSupply(p, partId)).sort((x, y) => a.suggest.indexOf(x.id) - a.suggest.indexOf(y.id)).map((p) => p.name);
      return { ...no(part && !may ? `${partner.name} does not make this part, because it touches ${part.touches}.` : `${partner.name} cannot supply this part now.`, false), ...(suggests.length && { suggests }) };
    }
    if (!may) return no(`Puffy refused this offer. A workshop may not make a part that touches ${part?.touches ?? "a patient"}.`);
    if (a.partId !== partId || a.quantity !== quantity || !count(a.days, 365) || !count(a.priceEach, 1e9) || !words(a.ready, 40) || !words(a.total, 40) || !words(a.terms, 160)) return no("Puffy refused this offer, because its details do not add up.");
    const price = a.priceEach * quantity;
    return { ok: true, from: partner.name, partId, part: part.name, number: part.number, quantity, days: a.days, ready: a.days === 0 ? "today" : a.days === 1 ? "1 day" : `${a.days} days`, priceEach: a.priceEach, total: price ? `Rp ${price.toLocaleString("de-DE")}` : "Free", terms: a.terms.replace(/[\p{C}\s]+/gu, " ").trim(), ...(a.returnDays && count(a.returnDays, 365) && { borrowed: true, returnDays: a.returnDays }) };
  }

  /** What a partner's own window gave back. Only a real reference counts. */
  static receipt(partner, { partId, quantity = 1 }, a) {
    if (a?.ok !== true) return { ok: false, from: partner.name, reason: `The request to ${partner.name} was cancelled or refused in its window. No reference came back.` };
    if (!new RegExp(`^${partner.prefix}-[A-Z0-9]{5}$`).test(a.reference)) return { ok: false, from: partner.name, reason: `${partner.name} gave a reference Puffy cannot read. Check with them before you ask again.` };
    const key = Partners.key({ source: partner.name, partId, reference: a.reference });
    if (Partners.used.has(key)) return { ok: false, from: partner.name, reason: `${partner.name} gave a reference it gave before. Check with them before you ask again.` };
    Partners.used.add(key); Partners.confirmed.set(key, Partners.offers.get(`${partner.id}|${partId}|${quantity}`) ?? {});
    return { ok: true, from: partner.name, partId, quantity, reference: a.reference };
  }

  /** Use a returned reference, once. */
  static redeem(args, save) {
    const key = Partners.key(args); if (!Partners.confirmed.has(key)) return { ok: false, reason: `${args.source} has not confirmed that reference here, so nothing was saved.` };
    const result = save(Partners.confirmed.get(key)); if (result.ok) Partners.confirmed.delete(key); return result;
  }

  /** Ask each partner the visitor chose. One that fails does not stop the others. */
  static ask(ids, partId, onAnswer = () => {}) {
    return Promise.all(PARTNERS.filter((p) => ids.includes(p.id)).map(async (partner) => {
      let answer = { ok: false, silent: true, reason: `${partner.name} did not answer.` }; Partners.working(partner, "working");
      try { answer = await Partners.call(partner, "find_part", { partId, quantity: 1 }, false); } catch { /* keep the reason above */ } // guard() has checked the answer
      Partners.working(partner, "done"); onAnswer({ partner, answer });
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
