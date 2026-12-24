import { checkAnswer } from "./check.js";
import { watch } from "./watch.js";
import { Machine } from "./machine.js";
import { HEALTHY, OXYGEN } from "./rules.js";
import { PARTS } from "./parts.js";
import { Partners } from "./partners.js";
import { Library } from "./library.js";
import { $, chatReady, Clicks, el } from "./dom.js";

/** The page. Its buttons and the agent's actions call the same Machine methods. */
export class App {
  static machine = new Machine();
  static looking = false; // the visitor opened the machine
  static offers = null;
  static notice = "";
  static offersFor = null; // the part those answers are about
  static waiting = []; // ids of partners that have not answered yet
  static talking = false; // Puffy is answering in the chat
  static pending = null; // the partner whose window is open

  static async start() {
    Partners.askToOpen = async (name, open) => {
      let opened = null;
      await App.dialog(`Open ${name}?`, [el("p", { textContent: "Its own window opens, where you check the request and confirm it." })], `Open ${name}`, "Not now", () => { opened = open(); });
      return opened;
    };
    Partners.guard();
    Partners.installPrompt();
    Clicks.guard();
    App.machine.listeners.push(() => { Clicks.moved(); App.render(); });
    Library.changed = (moved) => { App.render(); if (moved) { $("#now-title").focus({ preventScroll: true }); $("#now").scrollIntoView({ block: "nearest" }); } };
    App.setUp();
    App.sliders();
    App.render();
    try {
      await document.fonts.load('800 60px "Nunito Sans"'); // the control panel is drawn with it
      await Promise.race([chatReady, new Promise((r) => setTimeout(r, 4000))]); // the first 3D picture can block the page, so the chat goes first
      const { MachineScene } = await import("./scene.js");
      App.scene = new MachineScene($("#stage"), { onLabel: App.placeLabel });
      App.renderScene();
    } catch (error) {
      console.error("3D view could not start", error);
      $("#stage").classList.add("no-3d"); App.no3d = true; App.render();
    }
  }

  /** Drop what the partner sites said. An answer still on its way is then ignored. */
  static forget() { App.offers = null; App.waiting = []; App.round = null; App.onForget(); }
  static onForget() {}

  /** Stand beside another machine. */
  static use(id) {
    if (Library.job) Library.drop();
    App.forget(); App.looking = false; App.notice = "";
    App.machine.use(Library.get(id) ?? OXYGEN); App.setUp(); App.render(); $("#now-title").focus({ preventScroll: true }); scrollTo({ top: 0 });
  }

  /** The parts of the page that change with the machine: its name, its faults, where the guide comes from and its reports. */
  static setUp() {
    const { kit } = App.machine; const { guide } = kit;
    const machines = Library.kits.map((k) => el("button", { type: "button", textContent: k === OXYGEN ? "Oxygen machine" : k.name, "data-id": k.id, onclick: () => App.use(k.id) }));
    $("#machines").replaceChildren(...machines, el("button", { type: "button", className: "add", textContent: "Add a manual", onclick: () => Library.add() }));
    $("#examples").replaceChildren(...Object.entries(kit.scenarios).map(([id, { label }]) => el("button", { type: "button", textContent: label, onclick: () => App.show(id), "data-id": id })));
    $("#faults details").hidden = Boolean(guide); $("#faults h2").textContent = guide?.approvedBy ? "Choose another problem" : "Try another fault";
    $("#model-note").hidden = !guide;
    const source = $("#source"); source.replaceChildren(); source.hidden = !guide;
    if (guide?.approvedBy) source.append(`Puffy made this guide from "${guide.manual.title}". ${guide.approvedBy} compared each line with the manual on ${guide.approvedOn}. ${guide.made ? "The machine and its manual are made up. " : ""}`, el("button", { type: "button", className: "link", textContent: "Remove this guide", onclick: () => App.removeGuide(kit) }));
    else if (guide) source.append("The checks and their order follow the troubleshooting section of a real pump's manual, in our own words: ", el("a", { href: guide.manual.url, rel: "noreferrer", target: "_blank", textContent: guide.manual.title }), ". Unit SP-02 and its readings are made up.");
    $(".facts").hidden = Boolean(guide?.approvedBy); if (!guide?.approvedBy) App.reports(guide ? "suction pump" : "oxygen concentrator");
  }

  static async removeGuide(kit) {
    if (await App.dialog("Remove this guide?", [el("p", { textContent: `The guide for "${kit.name}" is deleted from this browser. You can add the manual again.` })], "Remove it", "Keep it")) { Library.remove(kit.id); App.use(OXYGEN.id); }
  }

  static load(id) { App.forget(); App.looking = false; App.notice = ""; return App.machine.loadScenario(id); }
  /** Load a fault from the list further down, and bring the machine back into view. */
  static show(id) { App.load(id); $("#now-title").focus({ preventScroll: true }); scrollTo({ top: 0 }); }
  /** A part inside the case is shown by opening the machine. A part on the outside is already in view. */
  static isInside(id) { return App.machine.kit.guide ? App.machine.kit.guide.parts.some((p) => p.id === id && p.place === "inside") : true; }
  static look(open) {
    App.looking = open; App.renderScene(); const button = $("#look"); if (button) button.textContent = App.isOpen() ? "See outside" : "Look inside"; // only the picture, so typed readings stay
    return { ok: true, showing: open ? "inside" : "outside" };
  }

  /** Mark a step done. The machine is closed for the last check, because it has to run. */
  static completeStep(id, answer) {
    const result = App.machine.completeStep(id, answer);
    const step = App.machine.currentStep; const { guide } = App.machine.kit;
    if (step?.kind === "test" || (guide && result.ok)) { App.looking = Boolean(guide) && Boolean(step?.shows) && App.isInside(step.shows); App.render(); }
    return result;
  }

  /** Save a part request only if that partner's own window gave the reference. The agent cannot invent one. */
  /** The site's own second look at an AI answer. Numbers from the rules, the partners' offers and the early warnings count as known. */
  static checkAnswer(answer) {
    const m = App.machine; const known = [m.fault && [m.fault.rule, m.fault.why, ...m.fault.steps.map((s) => s.text)], Object.values(m.kit.faults).map((f) => [f.rule, ...f.steps.map((s) => s.text)]), watch().map((r) => [`${r.now} ${r.measuredIn}`, `${r.perWeek ?? 0} ${r.measuredIn}`, `${Math.abs(r.perWeek ?? 0)} ${r.measuredIn}`, `${r.limit} ${r.measuredIn}`])];
    return checkAnswer(answer, m.state(), known.flat(3).filter(Boolean).join(" "));
  }
  static recordPart(args) {
    return Partners.redeem(args, () => App.machine.recordPart(args));
  }

  static act(result, next) {
    App.notice = result.ok ? "" : result.reason;
    if (result.ok) next?.();
    App.render();
    if (result.ok) $("#now-title").focus();
  }

  static render() {
    const m = App.machine; const { fault, currentStep: step } = m;
    for (const tab of $("#machines").children) if (tab.dataset.id) tab.setAttribute("aria-pressed", String(!Library.job && tab.dataset.id === m.kit.id));
    $("#faults").hidden = Boolean(Library.job); $(".facts").hidden = Boolean(Library.job || m.kit.guide?.approvedBy);
    if (Library.job) { App.renderJob(); return; }
    $("#status").textContent = m.asking ? "Not checked yet" : m.inService ? "Back in use" : fault ? "Out of use" : m.checked ? "Check passed" : "Not measured yet";
    $("#status").dataset.state = fault ? "bad" : "good";
    for (const button of $("#examples").children) button.setAttribute("aria-pressed", String(button.dataset.id === m.faultId));
    $("#rule").textContent = m.asking ? "Choose what the machine does. Puffy then follows the manual's own list of causes." : fault ? fault.rule : m.kit.healthy;
    App.renderReadings();
    const now = $("#now"); now.replaceChildren();
    const title = (text) => { const h = el("h1", { id: "now-title", tabIndex: -1, textContent: text }); now.append(h); return h; };
    const say = (text, className = "") => now.append(el("p", { textContent: text, className }));
    const button = (text, onclick, className = "main") => { const b = el("button", { type: "button", textContent: text, onclick, className }); now.append(b); return b; };
    if (m.asking) {
      title(m.kit.ask);
      say("Choose what you see. Puffy shows the part and gives one check at a time.");
      now.append(el("div", { className: "row" }, ...Object.entries(m.kit.scenarios).map(([id, { label }]) => el("button", { type: "button", className: "plain", textContent: label, onclick: () => App.show(id) }))));
    } else if (m.unmeasured) {
      title("Nothing looks wrong.");
      say("Measure the machine before anyone uses it.");
      App.renderCheck(now, say);
    } else if (!fault) {
      title(m.inService ? "The machine is back in use." : "The machine works again.");
      say(m.inService ? "The repair is finished and the unit is marked as in use." : "All readings are back in range. Put it back in use when you are happy with the repair.");
      if (!m.inService) button("Put back in use", () => App.confirmReturn());
      else { App.renderRecord(now); button("Print the record", () => window.print()); button("Try another fault", () => m.kit === OXYGEN ? App.show("broken-knob") : App.use(m.kit.id), "plain"); }
    } else if (m.step < 0) {
      title(fault.headline);
      if (m.job.checks.length) say("The check after the repair failed, so the machine stays out of use.", "notice");
      say(fault.why);
      button(fault.engineer ? "See what to do" : "Start the repair", () => App.act(m.startRepair(), () => { App.looking = !m.kit.guide; }));
    } else {
      say(step.count ?? `Step ${m.step + 1} of ${fault.steps.length}`, "count");
      title(step.text).classList.add("step");
      if (step.notes) now.append(el("ul", { className: "notes", "aria-label": "The manual also says" }, ...step.notes.map((n) => el("li", { textContent: `${n.text} (page ${n.page})` }))));
      if (step.id === "test-tool") say("The machine can only go back in use after someone measures it. Without a tool you can still do the repair.");
      if (step.cite && m.kit.guide.approvedBy) say(step.cite, "rule");
      if (step.kind === "do") button("Done", () => App.act(App.completeStep(step.id)));
      if (step.kind === "look") now.append(el("div", { className: "row" }, ...Object.entries(step.answers).map(([answer, { label }]) => el("button", { type: "button", className: "plain", textContent: label, onclick: () => App.act(App.completeStep(step.id, answer)) }))));
      if (step.kind === "stop" && m.job.found.length) { say("Give them this, so they do not start again."); App.renderRecord(now); button("Print for them", () => window.print(), "plain"); }
      if (m.untested) {
        say("The repair is done, but nobody has measured it. Keep the \"do not use\" tag on until you can borrow a working tool.");
        button("I have a tool now", () => App.act(m.toolFound())); App.renderRecord(now);
      } else if (step.kind === "test") App.renderCheck(now, say);
      if (step.kind === "part") App.renderPart(now, say, button);
    }
    if (fault && !App.no3d && (!m.kit.guide || m.kit.guide.parts.some((p) => p.place === "inside"))) {
      const look = el("button", { type: "button", id: "look", className: "link", textContent: App.isOpen() ? "See outside" : "Look inside", onclick: () => App.look(!App.looking) });
      const main = now.querySelector(":scope > .main"); const row = el("div", { className: "actions" });
      if (main) { main.replaceWith(row); row.append(main); } else now.append(row);
      row.append(look);
    }
    if (App.notice) now.querySelector("#now-title").after(el("p", { className: "notice", role: "alert", textContent: App.notice }));
    App.renderScene();
  }

  /** A manual is being turned into a guide. */
  static renderJob() {
    const { job } = Library; const now = $("#now"); now.replaceChildren(); const { draft } = job; $("#source").hidden = true; $("#model-note").hidden = !draft;
    $("#rule").textContent = "Every line of a new guide must be in the manual. Code looks for the quoted words and numbers, then a person compares each line with the page.";
    $("#status").textContent = "New guide"; $("#status").dataset.state = "good"; App.renderReadings();
    const title = { opening: "Opening the manual…", reading: "Puffy is reading the manual.", ready: "Check the guide before you use it.", failed: "Puffy could not make a guide." }[job.phase];
    now.append(el("p", { className: "count", textContent: job.title }), el("h1", { id: "now-title", tabIndex: -1, textContent: title }));
    const say = (text, className = "") => now.append(el("p", { textContent: text, className }));
    const row = el("div", { className: "actions" }); const leave = (text) => row.append(el("button", { type: "button", className: "link", textContent: text, onclick: () => { Library.drop(); App.setUp(); App.render(); $("#now-title").focus(); } }));
    if (job.phase === "failed") { say(job.note, "notice"); row.append(el("button", { type: "button", className: "main", textContent: "Try another manual", onclick: () => Library.add() })); leave("Back to the machine"); }
    else if (job.phase === "ready") {
      const checks = draft.problems.flatMap((p) => p.checks).length;
      say(`Puffy built a simple 3D machine and drafted ${checks} ${checks === 1 ? "check" : "checks"} for ${draft.problems.length} ${draft.problems.length === 1 ? "problem" : "problems"}. Compare each one with the manual's own page.`);
      if (job.example) say("This example was written in advance, with one wrong line on purpose. No AI ran.", "rule");
      if (job.refused.length) now.append(el("p", { className: "refusals", textContent: `Puffy refused ${job.refused.length} ${job.refused.length === 1 ? "line" : "lines"}:` }), el("ul", { className: "offers" }, ...job.refused.slice(0, 5).map(({ what, reason }) => el("li", { className: "refused" }, el("q", { textContent: what }), el("span", { textContent: reason.split(". ")[0].replace(/\.?$/, ".") })))));
      if (!draft.test) say("Puffy found no test with a number in this manual, so an engineer has to test the machine after every repair.");
      row.append(el("button", { type: "button", className: "main", textContent: "Compare with the manual", onclick: async () => { const id = await Library.review(); if (id) App.use(id); else $("#now-title").focus(); } })); leave("Throw it away");
    } else { say(job.phase === "opening" ? "This takes a few seconds." : draft ? "The first draft is here. Puffy is correcting the lines its checker refused." : "It looks for problems, causes, repairs and the test at the end. You can follow it in the chat."); leave("Stop"); }
    now.append(row); App.renderScene();
  }

  /** The technician types what they measured. Puffy's rules judge it, not the technician and not the AI. */
  static renderCheck(now, say) {
    const m = App.machine;
    say(m.kit.hint);
    const specs = m.kit.measures.map(({ key, label, unit }) => [key, unit ? `${label}, ${unit}` : label]);
    const inputs = Object.fromEntries(specs.map(([key]) => [key, el("input", { type: "number", step: "any", inputMode: "decimal", required: true, name: key })]));
    const name = el("input", { type: "text", name: "technician", maxLength: 80, autocomplete: "name", required: true });
    const knob = Object.fromEntries([["yes", "Yes"], ["no", "No, it slips"]].map(([value, label]) => [value, { label, input: el("input", { type: "radio", name: "knob", value }) }]));
    const fill = (values) => { for (const [key] of specs) inputs[key].value = values[key]; knob.yes.input.checked = true; name.value ||= "Demo Technician"; };
    const demo = (text, values) => el("button", { type: "button", className: "plain", textContent: text, onclick: () => fill(values) });
    now.append(el("form", { className: "check-form", noValidate: true, oninput: () => { now.querySelector(".form-error").hidden = true; }, onsubmit: (event) => {
      event.preventDefault();
      const number = (key) => inputs[key].value.trim() === "" ? NaN : Number(inputs[key].value);
      const result = m.submitCheck({ name: name.value, ...Object.fromEntries(specs.map(([key]) => [key, number(key)])), ...(m.kit.asksKnob && { knobHolds: knob.yes.input.checked ? true : knob.no.input.checked ? false : undefined }) });
      if (result.ok) { App.looking = false; App.forget(); App.act(result); return; }
      const alert = now.querySelector(".form-error"); alert.textContent = result.reason; alert.hidden = false; // keep what was typed
    } },
    el("div", { className: "measures" }, ...specs.map(([key, label]) => el("label", {}, label, inputs[key]))),
    ...(m.kit.asksKnob ? [el("fieldset", { className: "tick" }, el("legend", { textContent: "Does the flow knob hold its setting?" }), ...Object.values(knob).map(({ label, input }) => el("label", {}, input, label)))] : []),
    el("label", {}, "Measured by", name),
    el("p", { className: "notice form-error", role: "alert", hidden: true }),
    el("div", { className: "row" }, el("button", { type: "submit", className: "main", textContent: "Check the readings" })),
    ...(m.kit.demos.length ? [el("p", { className: "rule", textContent: "No machine in front of you? Fill in demo readings:" }),
      el("div", { className: "row demo-row" }, ...m.kit.demos.map(([text, values]) => demo(text, values)))] : [])));
  }

  static renderRecord(now) {
    const { job, kit } = App.machine; const last = job.checks.at(-1); const { line } = kit;
    const rows = [["Unit", kit.unit === kit.name ? kit.name : `${kit.unit}, ${kit.name.toLowerCase()}`], ["Fault", [job.fault ?? "None found", App.machine.fault?.name].filter((n, i, all) => n && all.indexOf(n) === i).join(", then: ")], ["Before", line(job.before)], ["Part", job.part ?? "None"], ...(job.found.length ? [["Checked", job.found.map((t) => t.replace(/\.$/, "")).join(". ")]] : []), ...(last ? [["Last measured", line(last)], ["Failed checks", String(job.checks.filter((c) => !c.passed).length)], ["Measured by", last.name]] : []), ["Date", new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })]];
    now.append(el("dl", { className: "record", "aria-label": "Repair record" }, ...rows.flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })])));
  }

  static renderPart(now, say, button) {
    const m = App.machine; const { partId } = m.fault;
    if (m.part?.arrived) { say("The part is here."); button("Continue", () => App.act(App.completeStep(m.currentStep.id))); return; }
    if (m.part) {
      say(`Requested from ${m.part.source}. Reference ${m.part.reference}.`);
      button("The part has arrived", () => App.act(m.partArrived()));
      say("This is a demo, so you can skip the wait.", "rule"); return;
    }
    if (!App.offers || App.offersFor !== partId) {
      say(PARTS[partId].airPath ? `This part touches ${PARTS[partId].touches}, so only the manufacturer or another hospital may supply it.` : "This part does not touch the patient's air, so a workshop may make it.");
      button("Find this part", () => App.find(partId)); return;
    }
    now.append(...App.talkWith(partId, App.offers, App.waiting, (partner, answer) => !answer.ok ? [] : App.pending === partner.name
      ? [el("div", { className: "row" }, el("button", { type: "button", textContent: "Show the window", onclick: () => Partners.window?.focus() }), el("button", { type: "button", className: "link", textContent: "Close it and cancel", onclick: () => Partners.window?.close() }))]
      : [el("button", { type: "button", textContent: `Request from ${partner.name}`, disabled: App.pending !== null, onclick: () => App.requestFrom(partner, partId) })]));
    if (!App.waiting.length && !App.pending) button("Ask again", () => App.find(partId), "plain");
  }

  static async find(partId) {
    const end = await App.askConsent(partId, () => { if (!App.offers.length) $("#now-title").focus(); });
    if (end === "answered") $("#now .offers")?.focus({ preventScroll: true });
    else if (end === "declined") { App.notice = "No site was contacted."; App.render(); document.querySelector("#now button")?.focus(); }
  }

  static dialog(title, body, yes, no, onYes) {
    return new Promise((resolve) => {
      const box = el("dialog", { className: "ask" }); const heading = el("h2", { textContent: title, tabIndex: -1, autofocus: true, id: "ask-title" });
      box.setAttribute("aria-labelledby", "ask-title");
      box.append(heading, ...body, el("div", { className: "row" },
        el("button", { type: "button", className: "main", textContent: yes, onclick: () => { onYes?.(); box.close("yes"); } }),
        el("button", { type: "button", className: "plain", textContent: no, onclick: () => box.close("no") })));
      box.addEventListener("close", () => { box.remove(); resolve(box.returnValue === "yes"); });
      document.body.append(box); box.showModal(); Clicks.moved();
    });
  }

  /** The question on every page of this site that sends words to another site. Resolves with the chosen ids, or null. */
  static async consent(partId, partners = Partners.ALL, note = []) {
    const boxes = partners.map((p) => el("input", { type: "checkbox", checked: true, value: p.id }));
    const agreed = await App.dialog(partners.length > 1 ? "Ask these sites?" : `Ask ${partners[0].name}?`, [...note,
      el("p", { textContent: `${partners.length > 1 ? "They" : "It"} will be sent only this: "${PARTS[partId].name}, quantity 1". Nothing about the hospital, the unit or a patient.` }),
      ...partners.map((p, i) => el("label", { className: "pick" }, boxes[i], el("span", {}, el("strong", { textContent: p.name }), ` ${p.about}`))),
    ], partners.length > 1 ? "Ask them" : "Ask it", "Not now");
    const ids = boxes.filter((b) => b.checked).map((b) => b.value); return agreed && ids.length ? ids : null;
  }

  /** Ask the sites the visitor picks. The answers belong to this job and this part. Resolves with "answered", "declined" or "stale". */
  static async askConsent(partId, show = () => {}) {
    const ids = await App.consent(partId);
    if (!ids) return "declined";
    const { job } = App.machine; const round = App.round = {}; const current = () => App.round === round && App.machine.job === job;
    App.notice = ""; App.offers = []; App.offersFor = partId; App.waiting = ids; App.render(); show();
    // Show each answer when it arrives, so one slow site does not hold up the others.
    await Partners.ask(ids, partId, (result) => {
      if (!current()) return; // the job changed while asking
      App.offers = Partners.rank([...App.offers, result]); if (App.offers.at(-1) !== result) Clicks.moved();
      App.waiting = App.waiting.filter((id) => id !== result.partner.id); App.render(); show();
    });
    return current() ? "answered" : "stale";
  }

  /** The conversation with the other sites: what Puffy asked, who is still answering and what each one said. */
  static talkWith(partId, answers, waiting, extra = () => []) {
    const list = el("ul", { className: "offers", tabIndex: -1, "aria-label": "Answers from partner sites" }, ...answers.map(({ partner, answer }) => {
      const item = el("li", {}, el("strong", { textContent: partner.name }));
      const said = answer.refused && Partners.lies.get(partner.id);
      if (said) { item.className = "refused"; item.append(el("q", { textContent: said })); }
      item.append(el("span", { textContent: answer.ok ? `Ready ${answer.ready === "today" ? "today" : `in ${answer.ready}`}. ${answer.total}. ${answer.terms}` : answer.reason }), ...extra(partner, answer));
      return item;
    }));
    const names = Partners.ALL.filter((p) => waiting.includes(p.id)).map((p) => p.name);
    return [el("p", { className: "asked" }, el("strong", { textContent: "Puffy asked" }), ` "Can you supply 1 ${PARTS[partId].name.toLowerCase()}?"`), ...(answers.length ? [list] : []),
      ...(names.length ? [el("p", { className: "rule", textContent: `Waiting for ${names.join(" and ")}…` })] : []),
      el("p", { className: "rule", textContent: "No AI used. Puffy's own code asked, and checked every answer." })];
  }

  static async requestFrom(partner, partId) {
    if (App.pending) return;
    App.pending = partner.name;
    App.notice = `Finish the request in the ${partner.name} window.`; App.render(); $("#now-title").focus({ preventScroll: true });
    let answer;
    try { answer = await Partners.request(partner, partId); }
    catch { answer = { ok: false, reason: `The ${partner.name} window was blocked or closed before the request was finished. If you had already confirmed it there, check with them first.` }; }
    App.pending = null; Partners.window = null;
    if (!answer?.ok) { App.notice = typeof answer?.reason === "string" ? answer.reason.slice(0, 300) : "The partner gave no answer Puffy can read."; App.render(); $("#now-title").focus(); return; }
    App.act(App.recordPart({ partId, source: partner.name, reference: answer.reference }), () => App.forget());
    // The partner did confirm, so never lose the reference when this page can no longer use it.
    if (App.machine.part?.reference !== answer.reference) { App.notice = `${partner.name} confirmed reference ${String(answer.reference).slice(0, 12)}, but Puffy could not add it to this job. Contact them to cancel it.`; App.render(); }
  }

  static async confirmReturn() {
    const version = App.machine.version;
    const agreed = await App.dialog("Put the machine back in use?", [el("p", { textContent: "Staff will see this unit as ready for patients. Only a technician who checked the repair should do this." })], "Put back in use", "Keep out of use");
    if (agreed) App.act(App.machine.returnToUse(version));
  }

  static isOpen() { return Boolean(App.machine.fault) && App.looking; }
  static renderScene() {
    const m = App.machine;
    const mended = ["fit-part", "straighten", "check-again"].includes(m.currentStep?.id) && m.faultId === "low-oxygen" || m.currentStep?.kind === "test"; // the part is in, so nothing is marked while the technician measures
    const { guide } = m.kit; const step = m.currentStep; const drafted = Library.job && Library.job.draft;
    const focus = Library.job || mended ? null : (guide && step ? step.shows : m.fault?.shows) ?? null;
    App.labelText = !focus ? "" : guide ? guide.parts.find((p) => p.id === focus)?.name ?? "" : m.fault.label ?? m.fault.name;
    App.scene?.use(drafted ? Library.job.draft : guide ?? null);
    if (Library.job) { App.scene?.set({ mood: Library.job.phase === "failed" ? "sick" : Library.job.phase === "ready" ? "happy" : "busy", open: Boolean(drafted) && Library.job.phase === "ready", focus: null }); $("#part-label").textContent = ""; return; }
    $("#part-label").textContent = App.labelText;
    App.scene?.set({ flow: m.reading.flow, power: m.reading.power, broken: Boolean(m.fault), mood: !m.fault ? "happy" : m.step >= 0 || App.talking ? "busy" : "sick", open: App.isOpen(), focus });
  }
  static placeLabel(at) {
    const label = $("#part-label"); label.hidden = !at || !App.labelText;
    if (!at) return;
    const half = label.offsetWidth / 2 + 12; const width = label.parentElement.clientWidth; // keep the words on screen
    const x = Math.min(Math.max(at.x, half), width - half);
    label.style.setProperty("--tip", `${Math.min(Math.max(at.x - x, 24 - half), half - 24)}px`);
    label.style.setProperty("--reach", `${34 + at.reach}px`);
    label.style.transform = `translate(${x}px, ${at.y}px) translate(-50%, calc(-100% - 40px))`;
  }

  static renderReadings() {
    const { reading: r, kit } = App.machine; const rows = Library.job ? [] : kit.rows(r); $("#readings").hidden = !rows.length;
    $("#readings").replaceChildren(...rows.map(({ name, value, bad, normal, but, unknown }) => el("div", { className: bad ? "bad" : "" },
      el("dt", { textContent: name }), el("dd", {}, el("b", { textContent: unknown ? "Not measured" : value }), el("span", { textContent: unknown ? `should be ${normal}` : !bad ? normal ? `normal, ${normal}` : "normal" : but ? `but ${but}` : `should be ${normal}` })))));
    if (kit !== OXYGEN) return;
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
  static set(values) { App.forget(); App.looking = false; App.notice = ""; return App.machine.setReading(values); }

  /** Real public failure reports from the US FDA. The page works without them. */
  static async reports(kind) {
    if (App.reported === kind) return;
    App.reported = kind; $("#reports").replaceChildren(); $("#reports-note").textContent = "Loading reports…"; $("#reports-about").textContent = `Problems reported to the US FDA for ${kind}s. The FDA has not confirmed them.`;
    const url = `https://api.fda.gov/device/event.json?search=device.generic_name:%22${kind.replace(" ", "+")}%22&count=product_problems.exact&limit=30`;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error(String(response.status));
      const { results } = await response.json(); if (App.reported !== kind) return; // the visitor went on to another machine
      const skip = /adverse event|appropriate term|insufficient information|unknown/i;
      const rows = results.filter((r) => !skip.test(r.term)).slice(0, 6);
      if (!rows.length) { $("#reports-note").textContent = "The FDA has no matching reports to show right now."; return; }
      const top = rows[0].count;
      $("#reports").replaceChildren(...rows.map((r) => el("li", {}, el("span", { textContent: r.term }), el("i", { style: `--w:${(r.count / top) * 100}%` }), el("b", { textContent: r.count.toLocaleString("en", { notation: r.count > 99999 ? "compact" : "standard" }) }))));
      $("#reports-note").textContent = "Loaded live from openFDA. These are reports, not failure rates, and the FDA has not verified them.";
    } catch { $("#reports-note").textContent = "The FDA's report service did not answer, so no numbers are shown."; }
  }
}
