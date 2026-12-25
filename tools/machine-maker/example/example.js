import { checkGuide, MachineView } from "../js/index.js";

const part = (id, name, shape, place) => ({ id, name, shape, place });
const COFFEE = { machine: "Coffee machine", look: { case: "box", wheels: false, handle: false }, parts: [
  part("water-tank", "Water tank", "jar", "side"), part("pump", "Pump", "pump", "inside"), part("heater", "Heating coil", "coil", "inside"), part("water-filter", "Water filter", "filter", "inside"),
  part("strength", "Strength knob", "knob", "front"), part("pressure", "Pressure gauge", "gauge", "front"), part("power", "Power switch", "switch", "front")] };
const AIR = { machine: "Workshop air compressor", look: { case: "flat", wheels: true, handle: true }, parts: [
  part("tank", "Air tank", "tank", "inside"), part("motor", "Motor", "motor", "inside"), part("fan", "Cooling fan", "fan", "inside"), part("valve", "Safety valve", "valve", "top"),
  part("gauge", "Tank gauge", "gauge", "front"), part("outlet", "Air outlet", "tube", "front"), part("switch", "Power switch", "switch", "front")] };

// Two pages of a made-up manual, and a draft with one line the manual never says. No AI wrote it.
const PAGES = ["The coffee is weak or slow. Water filter blocked. Rinse the water filter under the tap for 1 minute. Never use soap on the water filter.", "Water tank empty. Fill the water tank with cold water up to the line."];
const check = (partId, question, bad, good, fix, page, quote) => ({ partId, question, bad, good, fix, page, quote });
const DRAFT = { ...COFFEE, problems: [{ name: "Weak or slow coffee", checks: [
  check("water-filter", "Is the water filter blocked?", "It is blocked", "It is clean", "Rinse the water filter under the tap for 1 minute.", 1, "Water filter blocked. Rinse the water filter under the tap for 1 minute."),
  check("water-tank", "Is the water tank empty?", "It is empty", "It has water", "Fill the water tank with cold water up to the line.", 2, "Water tank empty. Fill the water tank with cold water up to the line."),
  check("pump", "Is the pump dry?", "It is dry", "It is fine", "Put 2 drops of oil on the pump.", 2, "Put 2 drops of oil on the pump."),
] }] };

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => { const node = Object.assign(document.createElement(tag), props); node.append(...children); return node; };

/** The example page: draw a machine, find its parts, and see what the checker refuses. */
class Example {
  static start() {
    const tag = $("tag");
    this.view = new MachineView($("stage"), {
      onPart: (p) => this.point(p.id),
      onLabel: (at) => { tag.hidden = !at; if (at) { tag.textContent = at.part.name; tag.style.transform = `translate(${at.x}px, ${at.y}px) translate(-50%, -130%)`; } },
    });
    $("coffee").onclick = () => this.draw(COFFEE); $("air").onclick = () => this.draw(AIR);
    $("open").onclick = () => this.open(!this.view.isOpen);
    $("redraw").onclick = () => { try { this.draw(JSON.parse($("spec").value)); } catch { $("error").textContent = "This is not valid JSON. Check the commas and the quotes."; } };
    $("check").onclick = () => this.check(); this.draw(COFFEE);
  }
  static draw(spec) {
    $("error").textContent = ""; const made = this.view.show(spec); $("name").textContent = made.name; $("spec").value = JSON.stringify(spec, null, 1);
    $("parts").replaceChildren(...made.parts.map((p) => el("li", {}, el("button", { type: "button", textContent: p.name, onclick: () => this.point(p.id) })))); this.open(false);
  }
  static open(on) { this.view.setOpen(on); $("open").textContent = on ? "Close it" : "Look inside"; }
  static point(id) { this.view.point(id); $("open").textContent = this.view.isOpen ? "Close it" : "Look inside"; }
  static check() {
    const { guide, refused, leftOut } = checkGuide(DRAFT, PAGES); const row = (...text) => el("li", {}, ...text);
    $("result").replaceChildren(
      el("h3", { textContent: "In the manual" }), el("ul", {}, ...guide.problems.flatMap((p) => p.checks.map((c) => row(`${c.fix} (page ${c.source.page})`)))),
      el("h3", { textContent: "Refused" }), el("ul", {}, ...refused.map((r) => row(`${r.what} ${r.reason}`))),
      el("h3", { textContent: "Warnings the draft left out" }), el("ul", {}, ...leftOut.map((l) => row(`${l.text} (page ${l.page})`))));
  }
}
Example.start();
window.example = Example;
