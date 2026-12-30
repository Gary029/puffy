import { button, Clicks, el, windowTitle } from "./dom.js";
import { PARTS } from "./parts.js";
import { Store } from "./store.js";

const readyWords = (days, ready) => days ? `In ${ready}` : "Today";
const FIELDS = [
  { name: "name", label: "Your name", autocomplete: "name", demo: "Demo Technician" },
  { name: "department", label: "Hospital or department", autocomplete: "organization", demo: "Demo ward" },
  { name: "asset", label: "Your machine's asset number (optional)", autocomplete: "off", demo: "" },
];

/**
 * The request form. This page's own window and the window other sites open both use it.
 *
 * What a person types stays in these fields. It is checked, then forgotten: it is not saved and not given to anyone.
 *
 * :param offer: What Store.find said about the part.
 * :param note: The line under the title.
 * :param tag: The title's tag.
 * :param end: Called once, with the receipt, or with a refusal when the last one was just taken.
 * :param cancel: Called when the person stops.
 */
export function requestForm(offer, { note, tag = "h2", end, cancel }) {
  let done = false;
  const fields = FIELDS.map(({ name, label, autocomplete, demo }) => {
    const error = el("p", { className: "error", id: `${name}-error`, hidden: true });
    const input = el("input", { id: name, name, autocomplete, maxLength: 80, "aria-describedby": error.id });
    input.addEventListener("input", () => { if (input.value.trim()) { error.hidden = true; input.setAttribute("aria-invalid", "false"); } });
    return { name, demo, input, error, node: el("div", {}, el("label", { htmlFor: name, textContent: label }), input, error) };
  });
  const form = el("form", { noValidate: true }, el("div", { className: "fields" }, ...fields.map((f) => f.node)), el("div", { className: "row" },
    el("button", { type: "submit", className: "main", textContent: "Request this part" }),
    button("Fill in demo details", "link", () => { for (const f of fields) if (!f.input.value && f.demo) { f.input.value = f.demo; f.input.dispatchEvent(new Event("input")); } }),
    button("Cancel", "plain", () => { if (!done) { done = true; cancel(); } })));
  form.addEventListener("submit", (event) => {
    event.preventDefault(); if (done) return;
    const errors = Store.detailErrors(Object.fromEntries(fields.map((f) => [f.name, f.input.value])));
    for (const f of fields) { f.error.textContent = errors[f.name] || ""; f.error.hidden = !errors[f.name]; f.input.setAttribute("aria-invalid", String(Boolean(errors[f.name]))); }
    const first = fields.find((f) => errors[f.name]);
    if (first) { first.input.focus(); return; }
    if (Clicks.tooSoon()) return; // a double click may show what is missing, but must not confirm
    done = true; end(Store.take(offer.partId, offer.quantity));
  });
  const { number } = PARTS[offer.partId];
  const facts = [["Part", `${offer.quantity} ${offer.part.toLowerCase()}, `, el("span", { className: "whole", textContent: number })], ["Ready", readyWords(offer.days, offer.ready)], ["Price", offer.total], ["Terms", offer.terms]];
  return [windowTitle("Request this part?", tag), el("p", { textContent: note }), el("dl", {}, ...facts.flatMap(([k, ...v]) => [el("dt", { textContent: k }), el("dd", {}, ...v)])), form];
}
