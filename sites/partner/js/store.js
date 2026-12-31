import { HERE } from "./config.js";
import { SITE } from "./data.js";
import { PARTS, PART_IDS } from "./parts.js";

export const rupiah = (n) => n === 0 ? "Free" : `Rp ${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
export const wait = (days) => days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`;

/** One partner's stock and its rules. The page, its agent and other sites all use it. */
export class Store {
  static KEY = "shop-requests";
  static memory = null; // used only when this browser does not let the site save anything

  static partIds() { return PART_IDS; }

  /** The requests confirmed in this browser, oldest first. No typed names. Read again each time, because another tab may have added one. */
  static requests() {
    if (Store.memory) return Store.memory;
    try {
      const saved = JSON.parse(localStorage.getItem(Store.KEY) ?? "[]");
      return saved.filter((r) => r && Object.hasOwn(SITE.offers, r.partId) && Number.isInteger(r.quantity) && r.quantity > 0 && Number.isFinite(r.at) && new RegExp(`^${SITE.prefix}-[A-Z0-9]{5}$`).test(r.reference));
    } catch { return []; }
  }
  static save(requests) { try { localStorage.setItem(Store.KEY, JSON.stringify(requests)); } catch { Store.memory = requests; } }

  static left(partId) {
    const taken = Store.requests().reduce((sum, r) => sum + (r.partId === partId && !r.refilled ? r.quantity : 0), 0);
    return Math.max(0, (SITE.offers[partId]?.stock ?? 0) - taken);
  }
  /** Fill the shelf again. The last requests stay in the visitor's list. */
  static reset() { Store.save(Store.requests().slice(-20).map((r) => ({ ...r, refilled: true }))); }

  /** Other sites that may have the part, best first. Never a workshop for a part that touches the patient's air. */
  static suggest(partId) { return (PARTS[partId].airPath ? ["hospital", "maker"] : ["workshop", "maker"]).filter((id) => id !== HERE); }

  /** Say whether this site can supply a part. Changes nothing. */
  static find(partId, quantity = 1) {
    const part = Object.hasOwn(PARTS, partId) ? PARTS[partId] : null;
    if (!part) return { ok: false, reason: "We do not know that part.", suggest: [] };
    const no = (reason) => ({ ok: false, reason, suggest: Store.suggest(partId) }); const name = part.name.toLowerCase();
    // Safety rule: no workshop makes a part that touches the patient's air.
    if (SITE.kind === "workshop" && part.airPath) {
      return no(`We do not make the ${name}, because it touches ${part.touches}. Ask the manufacturer or another hospital.`);
    }
    const offer = Object.hasOwn(SITE.offers, partId) ? SITE.offers[partId] : null;
    if (!offer) return no(`We do not have the ${name}.`);
    if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, reason: "Ask for at least 1.", suggest: [] };
    const left = Store.left(partId);
    if (!left) return no(SITE.none(name));
    if (quantity > left) return no(`We can supply ${left} at most.`);
    return {
      ok: true, from: SITE.name, partId, part: part.name, number: part.number, quantity,
      days: offer.days, ready: wait(offer.days),
      priceEach: offer.price, total: rupiah(offer.price * quantity), terms: offer.terms, ...(offer.returnDays && { returnDays: offer.returnDays }),
      note: "Synthetic demo data.",
    };
  }

  /** Confirm a request: it lowers the stock and gets a reference. Looks at the stock again, because another tab may have taken the last one. */
  static take(partId, quantity) {
    const offer = Store.find(partId, quantity); if (!offer.ok) return offer;
    // Demo: a real site would send this to its own server here.
    const reference = Store.reference();
    Store.save([...Store.requests(), { reference, partId, quantity, at: Date.now() }]);
    const { from, part, ready, total, terms } = offer;
    return { ok: true, reference, from, partId, part, quantity, ready, total, terms, note: "Demo request. The details typed in the window were not shared." };
  }

  static list() { return PART_IDS.map((id) => ({ partId: id, part: PARTS[id].name, ...Store.find(id) })); }

  static detailErrors({ name, department }) {
    const errors = {};
    if (!name?.trim()) errors.name = "Enter your name.";
    if (!department?.trim()) errors.department = "Enter your hospital or department.";
    return errors;
  }

  static reference(random = crypto.getRandomValues(new Uint8Array(5))) {
    const letters = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
    return `${SITE.prefix}-${[...random].map((n) => letters[n % letters.length]).join("")}`;
  }
}
