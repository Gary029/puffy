import { Machine } from "./machine.js";
import { HEALTHY, LIMITS, SCENARIOS } from "./rules.js";
import { PARTS } from "./parts.js";
import { Partners } from "./partners.js";

const $ = (selector) => document.querySelector(selector);
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) key in node ? node[key] = value : node.setAttribute(key, value);
  node.append(...children);
  return node;
}

/** The page. Its buttons and the agent's actions call the same Machine methods. */
export class App {
  static machine = new Machine();
  static looking = false; // the visitor opened Puffy up
  static offers = null;
  static notice = "";
  static waiting = 0; // partners that have not answered yet
  static pending = null; // the partner whose window is open
  static movedAt = -1000; // when the last step appeared

  static async start() {
    Partners.askToOpen = async (name, open) => {
      let opened = null;
      await App.dialog(`Open ${name}?`, [el("p", { textContent: "Its own window opens, where you check the request and confirm it." })], `Open ${name}`, "Not now", () => { opened = open(); });
      return opened;
    };
    Partners.installPrompt();
    App.machine.listeners.push(() => App.render());
    for (const [id, { label }] of Object.entries(SCENARIOS)) {
      $("#examples").append(el("button", { type: "button", textContent: label, onclick: () => App.load(id), "data-id": id }));
    }
    App.sliders();
    // The next button appears under the pointer, so a double click must not tick off a step nobody has read.
    $("#now").addEventListener("click", (event) => { if (performance.now() - App.movedAt < 500) { event.stopPropagation(); event.preventDefault(); } }, true);
    $("#look").onclick = () => App.look(!App.looking);
    App.render();
    try {
      const { PuffyScene } = await import("./scene.js");
      App.scene = new PuffyScene($("#stage"), { onLabel: App.placeLabel });
      App.renderScene();
    } catch (error) {
      console.error("3D view could not start", error);
      $("#stage").classList.add("no-3d"); App.no3d = true; App.render();
    }
    App.reports();
  }

  static load(id) { App.offers = null; App.waiting = 0; App.looking = false; App.notice = ""; return App.machine.loadScenario(id); }
  static look(open) { App.looking = open; App.render(); return { ok: true, showing: open ? "inside" : "outside" }; }

  static act(result, next) {
    App.notice = result.ok ? "" : result.reason;
    if (result.ok) { next?.(); App.movedAt = performance.now(); }
    App.render();
    if (result.ok) $("#now-title").focus();
  }

  static render() {
    const m = App.machine; const { fault, currentStep: step } = m;
    $("#status").textContent = m.inService ? "Back in use" : fault ? "Out of use" : "Fixed";
    $("#status").dataset.state = fault ? "bad" : "good";
    for (const button of $("#examples").children) button.setAttribute("aria-pressed", String(button.dataset.id === m.faultId));
    $("#look").textContent = App.isOpen() ? "Close Puffy" : "Look inside";
    $("#look").hidden = !fault || App.no3d;
    App.renderReadings();
    const now = $("#now"); now.replaceChildren();
    const title = (text) => now.append(el("h1", { id: "now-title", tabIndex: -1, textContent: text }));
    const say = (text, className = "") => now.append(el("p", { textContent: text, className }));
    const button = (text, onclick, className = "main") => { const b = el("button", { type: "button", textContent: text, onclick, className }); now.append(b); return b; };
    if (!fault) {
      title(m.inService ? "Puffy is back at work." : "Puffy can breathe again.");
      say(m.inService ? "The repair is finished and the unit is marked as in use." : "All readings are back in range. Put Puffy back in use when you are happy with the repair.");
      if (!m.inService) button("Put back in use", () => App.confirmReturn());
      else { App.renderRecord(now); button("Print the record", () => window.print()); button("Try another fault", () => App.load("broken-knob"), "plain"); }
    } else if (m.step < 0) {
      title(fault.headline);
      if (m.job.checks.length) say("The check after the repair failed, so Puffy stays out of use.", "notice");
      say(fault.why); say(`How Puffy knows: ${fault.rule}`, "rule");
      if (!fault.engineer) say("For a trained equipment technician.", "rule");
      button(fault.engineer ? "See what to do" : "Start the repair", () => App.act(m.startRepair(), () => { App.looking = true; }));
    } else {
      say(`Step ${m.step + 1} of ${fault.steps.length}`, "count");
      title(step.text);
      if (step.kind === "do") button("Done", () => App.act(m.completeStep(step.id)));
      if (step.kind === "test") App.renderCheck(now, say);
      if (step.kind === "part") App.renderPart(now, say, button);
    }
    if (App.notice) now.querySelector("#now-title").after(el("p", { className: "notice", role: "alert", textContent: App.notice }));
    App.renderScene();
  }

  /** The technician types what they measured. Puffy's rules judge it, not the technician and not the AI. */
  static renderCheck(now, say) {
    const m = App.machine;
    say("Use an oxygen analyser. A machine can blow normally and still give too little oxygen.");
    const specs = [["purity", "Oxygen, %"], ["flow", "Air flow, L/min"], ["pressure", "Pressure, kPa"], ["temp", "Heat, °C"]];
    const inputs = Object.fromEntries(specs.map(([key]) => [key, el("input", { type: "number", step: "any", inputMode: "decimal", required: true, name: key })]));
    const name = el("input", { type: "text", name: "technician", maxLength: 80, autocomplete: "name", required: true });
    const knob = el("input", { type: "checkbox", name: "knob", checked: m.faultId !== "broken-knob" });
    const fill = (values) => { for (const [key] of specs) inputs[key].value = values[key]; knob.checked = true; };
    const demo = (text, values) => el("button", { type: "button", className: "plain", textContent: text, onclick: () => fill(values) });
    now.append(el("form", { className: "check-form", noValidate: true, oninput: () => { now.querySelector(".form-error").hidden = true; }, onsubmit: (event) => {
      event.preventDefault();
      const number = (key) => inputs[key].value.trim() === "" ? NaN : Number(inputs[key].value);
      const result = m.submitCheck({ name: name.value, purity: number("purity"), flow: number("flow"), pressure: number("pressure"), temp: number("temp"), knobHolds: knob.checked });
      if (result.ok) { App.looking = false; App.offers = null; App.act(result); return; }
      const alert = now.querySelector(".form-error"); alert.textContent = result.reason; alert.hidden = false; // keep what was typed
    } },
    el("div", { className: "measures" }, ...specs.map(([key, label]) => el("label", {}, label, inputs[key]))),
    ...(m.faultId === "broken-knob" ? [el("label", { className: "tick" }, knob, "The new knob holds its setting")] : []),
    el("label", {}, "Measured by", name),
    el("p", { className: "notice form-error", role: "alert", hidden: true }),
    el("div", { className: "row" }, el("button", { type: "submit", className: "main", textContent: "Check the readings" })),
    el("p", { className: "rule", textContent: "No machine in front of you? Fill in demo readings:" }),
    el("div", { className: "row demo-row" }, demo("A good repair", HEALTHY), demo("Air, but low oxygen", { ...HEALTHY, purity: 72 }))));
  }

  static renderRecord(now) {
    const { job } = App.machine; const last = job.checks.at(-1); if (!last) return;
    const line = (r) => `${r.purity}% oxygen, ${r.flow} L/min, ${r.pressure} kPa, ${r.temp} °C`;
    const rows = [["Unit", "OC-04, oxygen concentrator"], ["Fault", job.fault], ["Before", line(job.before)], ["Part", job.part ?? "None"], ["After", line(last)], ["Failed checks", String(job.checks.filter((c) => !c.passed).length)], ["Measured by", last.name], ["Date", new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })]];
    now.append(el("dl", { className: "record", "aria-label": "Repair record" }, ...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })])));
  }

  static renderPart(now, say, button) {
    const m = App.machine; const { partId } = m.fault;
    if (m.part?.arrived) { say("The part is here."); button("Continue", () => App.act(m.completeStep("get-part"))); return; }
    if (m.part) {
      say(`Requested from ${m.part.source}. Reference ${m.part.reference}.`);
      button("The part has arrived", () => App.act(m.partArrived()));
      say("This is a demo, so you can skip the wait.", "rule"); return;
    }
    if (!App.offers) {
      say(PARTS[partId].airPath ? "This part touches the air a patient breathes, so only the manufacturer or another hospital may supply it." : "This part does not touch the patient's air, so a workshop may make it.");
      button("Find this part", () => App.askConsent(partId)); return;
    }
    const list = el("ul", { className: "offers", tabIndex: -1, "aria-label": "Answers from partner sites" });
    for (const { partner, answer } of App.offers) {
      const item = el("li", {}, el("strong", { textContent: partner.name }));
      if (answer.ok) {
        item.append(el("span", { textContent: `Ready ${answer.ready === "today" ? "today" : `in ${answer.ready}`}. ${answer.total}. ${answer.terms}` }),
          el("button", { type: "button", textContent: `Request from ${partner.name}`, disabled: App.pending !== null, onclick: () => App.requestFrom(partner, partId) }));
      } else item.append(el("span", { textContent: answer.reason }));
      list.append(item);
    }
    if (App.offers.length) now.append(list);
    if (App.waiting) say(App.offers.length ? "Waiting for the other sites…" : "Asking the sites you chose…", "rule");
    else if (!App.pending) button("Ask again", () => App.askConsent(partId), "plain");
  }

  static dialog(title, body, yes, no, onYes) {
    return new Promise((resolve) => {
      const box = el("dialog", { className: "ask" }); const heading = el("h2", { textContent: title, tabIndex: -1, autofocus: true, id: "ask-title" });
      box.setAttribute("aria-labelledby", "ask-title");
      box.append(heading, ...body, el("div", { className: "row" },
        el("button", { type: "button", className: "main", textContent: yes, onclick: () => { onYes?.(); box.close("yes"); } }),
        el("button", { type: "button", className: "plain", textContent: no, onclick: () => box.close("no") })));
      box.addEventListener("close", () => { box.remove(); resolve(box.returnValue === "yes"); });
      document.body.append(box); box.showModal();
    });
  }

  static async askConsent(partId) {
    const boxes = Partners.ALL.map((p) => el("input", { type: "checkbox", checked: true, value: p.id }));
    const agreed = await App.dialog("Ask these sites?", [
      el("p", { textContent: `They will be sent only this: "${PARTS[partId].name}, quantity 1". Nothing about the hospital, the unit or a patient.` }),
      ...Partners.ALL.map((p, i) => el("label", { className: "pick" }, boxes[i], el("span", {}, el("strong", { textContent: p.name }), ` ${p.about}`))),
    ], "Ask them", "Not now");
    const ids = boxes.filter((b) => b.checked).map((b) => b.value);
    if (!agreed || !ids.length) { App.notice = "No site was contacted."; App.render(); document.querySelector("#now button")?.focus(); return; }
    const version = App.machine.version;
    const round = App.round = {}; const current = () => App.round === round && App.machine.version === version;
    App.notice = ""; App.offers = []; App.waiting = ids.length; App.render(); $("#now-title").focus();
    // Show each answer when it arrives, so one slow site does not hold up the others.
    await Partners.ask(ids, partId, (result) => {
      if (!current()) return; // the job changed while asking
      App.offers = Partners.rank([...App.offers, result]); App.waiting -= 1; App.render();
      if (!App.waiting) $(".offers")?.focus({ preventScroll: true });
    });
  }

  static async requestFrom(partner, partId) {
    if (App.pending) return;
    App.pending = partner.name;
    App.notice = `Finish the request in the ${partner.name} window.`; App.render();
    let answer;
    try { answer = await Partners.request(partner, partId); }
    catch { answer = { ok: false, reason: `The ${partner.name} window was blocked or closed before the request was finished. If you had already confirmed it there, check with them first.` }; }
    App.pending = null;
    if (!answer?.ok) { App.notice = typeof answer?.reason === "string" ? answer.reason.slice(0, 300) : "The partner gave no answer Puffy can read."; App.render(); $("#now-title").focus(); return; }
    App.act(App.machine.recordPart({ partId, source: partner.name, reference: answer.reference }), () => { App.offers = null; });
    // The partner did confirm, so never lose the reference when this page can no longer use it.
    if (App.machine.part?.reference !== answer.reference) { App.notice = `${partner.name} confirmed reference ${String(answer.reference).slice(0, 12)}, but Puffy could not add it to this job. Contact them to cancel it.`; App.render(); }
  }

  static async confirmReturn() {
    const version = App.machine.version;
    const agreed = await App.dialog("Put Puffy back in use?", [el("p", { textContent: "Staff will see this unit as ready for patients. Only a technician who checked the repair should do this." })], "Put back in use", "Keep out of use");
    if (agreed) App.act(App.machine.returnToUse(version));
  }

  static isOpen() { return Boolean(App.machine.fault) && App.looking; }
  static renderScene() {
    const m = App.machine;
    App.labelText = m.fault?.shows ? m.fault.name : "";
    $("#part-label").textContent = App.labelText;
    App.scene?.set({ mood: !m.fault ? "happy" : m.step >= 0 ? "busy" : "sick", open: App.isOpen(), focus: m.fault?.shows ?? null });
  }
  static placeLabel(at) {
    const label = $("#part-label"); label.hidden = !at || !App.labelText;
    if (!at) return;
    const half = label.offsetWidth / 2 + 12; const width = label.parentElement.clientWidth; // keep the words on screen
    const x = Math.min(Math.max(at.x, half), width - half);
    label.style.setProperty("--tip", `${Math.min(Math.max(at.x - x, 24 - half), half - 24)}px`);
    label.style.transform = `translate(${x}px, ${at.y}px) translate(-50%, calc(-100% - 40px))`;
  }

  static renderReadings() {
    const r = App.machine.reading;
    const rows = [
      ["Air flow", `${r.flow} L/min`, r.flow < r.flowSet * LIMITS.flowShare || r.flow > r.flowSet * LIMITS.flowOver, `set to ${r.flowSet}`],
      ["Pressure", `${r.pressure} kPa`, r.pressure < LIMITS.pressureLow || r.pressure > LIMITS.pressureHigh, `${LIMITS.pressureLow} to ${LIMITS.pressureHigh}`],
      ["Oxygen", `${r.purity}%`, r.purity < LIMITS.purityLow, `${LIMITS.purityLow} or more`],
      ["Heat", `${r.temp} °C`, r.temp > LIMITS.tempHigh, `${LIMITS.tempHigh} or less`],
    ];
    $("#readings").replaceChildren(...rows.map(([name, value, bad, normal]) => el("div", { className: bad ? "bad" : "" },
      el("dt", { textContent: name }), el("dd", {}, el("b", { textContent: value }), el("span", { textContent: bad ? `should be ${normal}`.replace("should be set to", "but set to") : "normal" })))));
    for (const input of document.querySelectorAll("#sliders input")) {
      input.type === "checkbox" ? input.checked = r[input.name] : input.value = r[input.name];
      if (input.type === "range") input.nextElementSibling.textContent = r[input.name];
    }
  }

  static sliders() {
    const specs = [["flow", "Air flow, L/min", 0, 8, 0.1], ["pressure", "Pressure, kPa", 0, 100, 1], ["purity", "Oxygen, %", 21, 96, 1], ["temp", "Heat, °C", 10, 80, 1]];
    for (const [name, label, min, max, step] of specs) {
      const input = el("input", { type: "range", name, min, max, step }); 
      input.onchange = () => App.set({ [name]: Number(input.value) });
      input.oninput = () => { input.nextElementSibling.textContent = input.value; };
      $("#sliders").append(el("label", {}, label, input, el("output")));
    }
    for (const [name, label] of [["power", "Power is on"], ["knobHolds", "Flow knob holds its setting"]]) {
      const input = el("input", { type: "checkbox", name }); input.onchange = () => App.set({ [name]: input.checked });
      $("#sliders").append(el("label", { className: "check" }, input, label));
    }
    $("#sliders").append(el("button", { type: "button", className: "plain", textContent: "Set all to normal", onclick: () => App.set(HEALTHY) }));
  }
  static set(values) { App.offers = null; App.waiting = 0; App.looking = false; App.notice = ""; return App.machine.setReading(values); }

  /** Real public failure reports from the US FDA. The page works without them. */
  static async reports() {
    const url = "https://api.fda.gov/device/event.json?search=device.generic_name:%22oxygen+concentrator%22&count=product_problems.exact&limit=30";
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(String(response.status));
      const skip = /adverse event|appropriate term|insufficient information|unknown/i;
      const rows = (await response.json()).results.filter((r) => !skip.test(r.term)).slice(0, 6);
      if (!rows.length) { $("#reports-note").textContent = "The FDA has no matching reports to show right now."; return; }
      const top = rows[0].count;
      $("#reports").replaceChildren(...rows.map((r) => el("li", {}, el("span", { textContent: r.term }), el("i", { style: `--w:${(r.count / top) * 100}%` }), el("b", { textContent: r.count.toLocaleString("en", { notation: r.count > 99999 ? "compact" : "standard" }) }))));
      $("#reports-note").textContent = "Loaded live from openFDA. These are reports, not failure rates, and the FDA has not verified them.";
    } catch { $("#reports-note").textContent = "The FDA's report service did not answer, so no numbers are shown."; }
  }
}
