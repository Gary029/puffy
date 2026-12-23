import { Store } from "../js/store.js";
import { SITE } from "../js/data.js";
import { partInput } from "../js/find-part.js";
import { CALLERS } from "../js/config.js";

const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/** A request the visitor checks and confirms in this site's own window. */
export const requestPart = () => ({
  name: "request_part", effect: "irreversible", availability: "bridge", callerOrigins: CALLERS, confirmsInWindow: true, inputSchema: partInput,
  description: "Request a part, only once the technician agrees. Call website_find_part first. A window opens on this site, where the technician types their own details and confirms, so never ask for them. Returns the reference, or ok false with the reason, such as the technician cancelling.",
  execute(args, context) {
    const offer = Store.find(args.partId, args.quantity);
    if (!offer.ok) return offer;
    return new Promise((resolve) => show(offer, context?.callerOrigin, resolve));
  },
});

function show(offer, caller, resolve) {
  let done = false;
  let host = "another site";
  try { host = new URL(caller).host; } catch { /* keep the plain words */ }
  document.title = `Request a part, ${SITE.name}`;
  document.head.append(el("link", { rel: "stylesheet", href: new URL("../styles.css", import.meta.url).href }));
  const fields = [["name", "Your name", "name"], ["department", "Hospital or department", "organization"]].map(([name, label, autocomplete]) => {
    const error = el("p", { className: "error", id: `${name}-error`, hidden: true });
    const input = el("input", { id: name, name, autocomplete, maxLength: 80 });
    input.setAttribute("aria-describedby", error.id);
    input.addEventListener("input", () => { if (input.value.trim()) { error.hidden = true; input.setAttribute("aria-invalid", "false"); } });
    return { name, input, error, nodes: [el("label", { htmlFor: name, textContent: label }), input, error] };
  });
  const box = el("main", { className: "window" });
  const finish = (title, text, result) => { done = true; box.replaceChildren(el("h1", { textContent: title }), el("p", { textContent: text })); resolve(result); };
  const form = el("form", { noValidate: true, onsubmit(event) {
    event.preventDefault();
    if (done) return;
    const details = Object.fromEntries(fields.map((f) => [f.name, f.input.value]));
    const errors = Store.detailErrors(details);
    for (const f of fields) { f.error.textContent = errors[f.name] || ""; f.error.hidden = !errors[f.name]; f.input.setAttribute("aria-invalid", String(Boolean(errors[f.name]))); }
    const first = fields.find((f) => errors[f.name]);
    if (first) { first.input.focus(); return; }
    // Demo: a real site would send this to its own server here.
    const reference = Store.reference();
    finish("Request sent", `Your reference is ${reference}. This window closes now.`, {
      ok: true, reference, from: SITE.name, partId: offer.partId, part: offer.part, quantity: offer.quantity, ready: offer.ready, total: offer.total, terms: offer.terms,
      note: "Demo request. The details typed in the window were not shared.",
    });
  } }, el("div", { className: "fields" }, ...fields.map((f) => el("div", {}, ...f.nodes))), el("div", { className: "row" },
    el("button", { type: "submit", className: "main", textContent: "Request this part" }),
    el("button", { type: "button", className: "link", textContent: "Fill in demo details", onclick() { for (const f of fields) if (!f.input.value) { f.input.value = f.name === "name" ? "Demo Technician" : "Demo ward"; f.input.dispatchEvent(new Event("input")); } } }),
    el("button", { type: "button", className: "plain", textContent: "Cancel", onclick() { if (!done) finish("Cancelled", "Nothing was requested. This window closes now.", { ok: false, reason: `The request to ${SITE.name} was cancelled. Nothing was requested.` }); } })));
  const facts = [["Part", `${offer.part}, ${offer.quantity}`], ["Ready", offer.days ? `In ${offer.ready}` : "Today"], ["Price", offer.total], ["Terms", offer.terms]];
  box.append(el("h1", { textContent: "Request this part?" }), el("p", { textContent: `${host} asked us for this. Your details stay on ${SITE.name}'s site. Only the reference goes back.` }),
    el("dl", {}, ...facts.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })])), form);
  document.body.append(el("header", { className: "top" }, el("span", { className: "brand", textContent: SITE.name })), box);
  fields[0].input.focus();
}
