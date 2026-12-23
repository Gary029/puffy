import { SITE } from "./data.js";
import { PARTS, PART_IDS } from "./parts.js";

export const rupiah = (n) => n === 0 ? "Free" : `Rp ${String(n).replace(/\B(?=(\d{3})+$)/g, ".")}`;
export const wait = (days) => days === 0 ? "today" : days === 1 ? "1 day" : `${days} days`;

/** One partner's stock and its rules. The page, its agent and other sites all use it. */
export class Store {
  static partIds() { return PART_IDS; }

  /** Say whether this site can supply a part. Changes nothing. */
  static find(partId, quantity = 1) {
    const part = Object.hasOwn(PARTS, partId) ? PARTS[partId] : null;
    if (!part) return { ok: false, reason: "We do not know that part." };
    // Safety rule: no workshop makes a part that touches the patient's air.
    if (SITE.kind === "workshop" && part.airPath) {
      return { ok: false, reason: `We do not make the ${part.name.toLowerCase()}, because it touches the air a patient breathes. Ask the manufacturer or another hospital.` };
    }
    const offer = Object.hasOwn(SITE.offers, partId) ? SITE.offers[partId] : null;
    if (!offer) return { ok: false, reason: `We do not have the ${part.name.toLowerCase()}.` };
    if (!Number.isInteger(quantity) || quantity < 1) return { ok: false, reason: "Ask for at least 1." };
    if (quantity > offer.stock) return { ok: false, reason: `We can supply ${offer.stock} at most.` };
    return {
      ok: true, from: SITE.name, partId, part: part.name, quantity,
      days: offer.days, ready: wait(offer.days),
      priceEach: offer.price, total: rupiah(offer.price * quantity), terms: offer.terms,
      note: "Synthetic demo data.",
    };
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
