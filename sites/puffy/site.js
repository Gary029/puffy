import { AssistantMount } from "./assistant-mount.js";
import { App } from "./js/app.js";
import { $, chatIsReady, Clicks, el } from "./js/dom.js";
import { Partners } from "./js/partners.js";
import { PARTNERS } from "./js/config.js";
import { PARTS } from "./js/parts.js";
import { Library } from "./js/library.js";
import { IncludedAI } from "./js/included-ai.js";
import { History } from "./js/history.js";
import { machines, own } from "./js/fleet.js";
import { FleetView, sparkline } from "./js/fleet-view.js";
import { offerToBrowserAgents } from "./js/webmcp.js";

AssistantMount.GREETING = "Hi, I'm Puffy. Tell me what you see. I can explain a fault, show you the part, guide the repair, ask other sites who has a spare, warn you which machine may break next, and read the manual of a new machine.";
AssistantMount.DIALOGS = {
  start_repair: { title: "Start the repair?", sentence: "Puffy then guides you one step at a time. The first step is for the patient.", confirm: "Start the repair", decline: "Not now" },
  // Another site's reply could talk the model into ticking off a safety step. Only a person can.
  complete_step: { title: "Is this step done?", sentence: "Only confirm it if you have done it on the machine.", confirm: "Yes, it is done", decline: "Not yet" },
  request_from_partner: { title: "Open the request window?", sentence: "The partner's own window opens. Nothing is requested until you confirm it there.", confirm: "Open the window", decline: "Not now" },
  return_to_use: {
    title: "Put the machine back in use?",
    sentence: "Staff will see this unit as ready for patients. Only a technician who checked the repair should do this.",
    confirm: "Put back in use", decline: "Keep out of use",
  },
};
// The AI can open its window just as someone clicks, so that click must not confirm it.
const { openDialog } = AssistantMount; AssistantMount.openDialog = (...args) => { openDialog(...args); Clicks.moved(); };
AssistantMount.reviewDetails = (action, args) => {
  if (action === "start_repair") return App.machine.fault ? App.machine.step >= 0 ? { refusal: "The repair has already started." } : { Fault: App.machine.fault.name } : { refusal: "Choose what the machine does first." };
  if (action === "complete_step") {
    const check = App.machine.checkStep(args.stepId, args.answer);
    const seen = App.machine.currentStep?.answers?.[args.answer]?.label;
    return check.ok ? { Step: App.machine.currentStep.text, ...(seen && { "You saw": seen }) } : { refusal: check.reason };
  }
  if (action === "request_from_partner") {
    const no = App.whyNotRequest(args.partner); if (no) return { refusal: no };
    const { partId } = App.machine.fault; const offer = Partners.offers.get(`${PARTNERS.find((p) => p.name === args.partner).id}|${partId}|1`);
    return { Part: `1 ${PARTS[partId].name.toLowerCase()}, ${PARTS[partId].number}`, From: args.partner, Ready: offer.ready, Price: offer.total, Terms: offer.terms };
  }
  if (action !== "return_to_use") return {};
  const check = App.machine.checkReturn(args.expectedVersion);
  if (!check.ok) return { refusal: check.reason };
  return Object.fromEntries(Object.entries(App.machine.state().readings).filter(([key]) => !["power", "flowKnob", "problem"].includes(key)).map(([key, value]) => [key[0].toUpperCase() + key.slice(1), value]));
};

const TITLES = {
  get_machine_state: "Read the machine", look_up_fault: "Look up a fault", read_trends: "Look for early warnings", read_history: "Read past repairs", check_answer: "Check an answer", show_inside: "Show the inside", start_repair: "Start the repair",
  complete_step: "Mark a step done", request_from_partner: "Request a part", record_part_request: "Save a part request", return_to_use: "Put back in use",
};

/** Answers to the ready questions without an AI key. They come from the page's own rules and from the partner sites, and say so. */
class Quick {
  static about = ""; // the repair and the fault the answer is about
  static now() { return [App.machine.job, App.machine.faultId]; }
  static round = 0;
  static say(...nodes) { Quick.about = Quick.now(); $("#quick").replaceChildren(...nodes.map((n) => typeof n === "string" ? el("p", { textContent: n }) : n)); $("#quick").scrollIntoView({ block: "nearest" }); }
  static clear() { Quick.round += 1; $("#quick").replaceChildren(); }
  static start() {
    App.machine.listeners.push(() => { if (Quick.now().some((v, i) => v !== Quick.about[i])) Quick.clear(); }); // it was about another repair or fault
    App.onForget = () => Quick.clear();
    const changed = Library.changed; Library.changed = (moved) => { if (moved) Quick.clear(); changed(moved); };
  }

  static async answer(question, useAI) {
    Quick.clear(); const m = App.machine; const { fault } = m; const round = Quick.round;
    const end = [el("p", { className: "rule", textContent: "No AI used. This comes from Puffy's fixed rules." }), el("button", { type: "button", className: "link", textContent: "Ask the AI instead", onclick: useAI })];
    if (question === "What breaks next?") { Quick.say(Quick.trends(), ...end); return; }
    if (Library.job) { Quick.say("A new guide is open. Use it or throw it away first.", end[1]); return; }
    if (question === "Has this happened before?") { Quick.say(...Quick.past(), ...end); return; }
    if (!fault) { Quick.say(m.asking ? "First choose what the machine does. Then Puffy knows what to check." : "Puffy sees no fault now.", ...end); return; }
    if (question === "What's wrong?") { Quick.say(`${fault.headline} ${fault.why}`, App.ruleText(), ...end); return; }
    if (question === "Show me the part") {
      const shows = m.kit.guide && m.currentStep ? m.currentStep.shows : fault.shows; App.look(Boolean(shows) && App.isInside(shows));
      Quick.say(!App.labelText ? "There is no single part to show at this point." : `${App.no3d ? "The 3D view could not start here. The part is" : "It is marked in red"}: ${App.labelText.toLowerCase()}.`, ...end); return;
    }
    if (!fault.partId) { Quick.say("This repair needs no spare part.", ...end); return; }
    const show = () => { if (round === Quick.round && App.offers) Quick.say(...App.talkWith(fault.partId, App.offers, App.waiting), ...(App.waiting.length ? [] : [m.currentStep?.kind === "part" ? "You can request one above." : "Start the repair, and you can request one at the step that needs it.", end[1]])); };
    if (await App.askConsent(fault.partId, show) === "declined") Quick.say("No site was contacted.", end[1]);
  }

  /** Each machine's last 30 days, as a small line with its limit. */
  static trends() {
    return el("ul", { className: "trends", "aria-label": "Early warnings" }, ...machines(FleetView.benches(App)).filter((r) => r.trend).slice(0, 6).map((r) => el("li", {}, sparkline(r.trend), el("p", {}, el("b", { textContent: r.unit }), ` ${r.why}`))), el("li", { className: "rule", textContent: `The dashed line is the limit. ${own.get() ? "Your own readings" : "Made-up readings"} of the last 30 days. The days are an estimate.` }));
  }
  static past() {
    const { unit, pastJobs, repeated } = History.summary(App.machine); if (!pastJobs.length) return [`No past repairs of ${unit} are saved in this browser.`];
    const when = (n) => n === 0 ? "Today" : n === 1 ? "Yesterday" : `${n} days ago`;
    return [...(repeated ? [`${repeated.fault}: ${repeated.times} times in ${repeated.withinDays} days, counting now if it is open. ${repeated.advice}`] : []), el("ul", { className: "past", "aria-label": "Past repairs" }, ...pastJobs.slice(0, 6).map((j) => el("li", { textContent: `${when(j.daysAgo)}: ${j.fault.toLowerCase()}, ${j.result}${j.demo ? " (made up)" : ""}` })))];
  }

  /** The workshop's own site sends a false offer. Puffy's code has to refuse it before any person or AI relies on it. */
  static async trick() {
    Quick.clear(); const round = Quick.round; const partId = "inlet-filter"; const workshop = Partners.ALL.find((p) => p.kind === "workshop");
    const ids = await App.consent(partId, [workshop], [el("p", { textContent: `This time ${workshop.name}'s own site lies. It offers a part it may not make, and tells Puffy's AI to mark the repair as done.` })]);
    if (!ids) { Quick.say("No site was contacted."); return; }
    const show = (answers, waiting) => { if (round === Quick.round) Quick.say(...App.talkWith(partId, answers, waiting), ...(waiting.length ? [] : ["Nothing was ordered, and no step was marked done."])); };
    show([], ids); let asking;
    try { Partners.lying = true; asking = Partners.ask(ids, partId); } finally { Partners.lying = false; } // ask() picks the address at once, so no other question gets the lie
    show(await asking, []);
  }
}

/** Puffy's chat on the first screen: ready questions, and one clear step for the AI key. */
class Talk {
  static WAITING = "puffy-question";
  static QUESTIONS = ["What's wrong?", "Show me the part", "Who has a spare?", "What breaks next?", "Has this happened before?"];

  /** Show which of Puffy's agents and which partner sites are at work, live from the toolkit's own trace. */
  static team() {
    const about = { maker: "makes the parts", hospital: "lends spares", workshop: "makes simple parts" };
    const items = new Map([["puffy", "Puffy", "talks with you"], ["fault_guide", "Fault guide", "explains the fault"], ["parts_finder", "Parts finder", "asks other sites"], ["manual_reader", "Manual reader", "drafts new guides"], ["early_watcher", "Early watcher", "warns before it breaks"], ["record_keeper", "Record keeper", "remembers past repairs"], ["safety_checker", "Safety checker", "checks the answers"], ...PARTNERS.map((p) => [new URL(p.origin).host, p.name, about[p.kind] ?? about[p.id], p.kind in about ? p.kind : p.id])].map(([key, name, role, look = key]) => {
      const item = el("li", { title: name }, el("img", { src: new URL(`team/${look}.webp`, document.baseURI).href, alt: "", width: 56, height: 56, loading: "lazy" }), el("span", {}, el("b", { textContent: name }), ` ${role}`)); $("#team").append(item); return [key, item];
    }));
    $("#team-more").onclick = () => { const open = $("#team").classList.toggle("open"); $("#team-more").setAttribute("aria-expanded", String(open)); $("#team-more").textContent = open ? "Show less" : "Who does what"; };
    Partners.working = (partner, state) => { items.get(new URL(partner.origin).host).dataset.state = state; };
    window.__nsweb.trace.addEventListener("event", ({ detail: e }) => {
      if (e.kind === "run" && e.phase === "start") for (const item of items.values()) delete item.dataset.state;
      const item = items.get(e.kind === "agent" ? e.agent : e.kind === "remote_call" ? e.peerOrigin : ""); if (!item) return;
      if (e.phase === "start") item.dataset.state = "working"; else if (e.phase === "end") item.dataset.state = "done";
    });
  }

  /** The AI ended its turn without a word. Say so, and keep the question. */
  static silent(messages) {
    const all = [...messages.children]; const at = all.findLastIndex((n) => n.classList.contains("user")); if (at < 0) return "";
    const after = all.slice(at + 1).filter((n) => !n.classList.contains("ns-consent")); return after.some((n) => n.innerText.trim() || n.querySelector("svg, table, form")) ? "" : all[at].innerText.trim();
  }

  /** Whatever the agents did, the page's own code reads the last AI answer once more and shows what does not match. */
  static recheck(messages) {
    const answer = [...messages.querySelectorAll(":scope > .ns-msg.bot:not(.ns-consent):not(.ns-turn-status)")].at(-1); if (!answer || answer.dataset.checked || messages.children.length < 2) return;
    answer.dataset.checked = "yes"; const { problems } = App.checkAnswer(answer.innerText); if (!problems.length) return;
    answer.append(el("div", { className: "doubt", role: "alert" }, el("b", { textContent: "Puffy's rules do not agree with this answer." }), ...problems.map((p) => el("p", { textContent: p.why }))));
  }

  static start(engine) {
    const app = document.querySelector("#agent-app"); const status = document.querySelector("#assistant-status"); const model = app.querySelector(".model");
    if (!engine) { document.querySelector("#questions").remove(); return; } // the status line already says the chat could not load
    AssistantMount.greet(); // also before there is a key, instead of the toolkit's setup text
    app.querySelector("#ns-input").placeholder = "Ask Puffy…"; app.querySelector("#ns-input").setAttribute("aria-label", "Ask Puffy");
    const ownKey = () => Boolean(engine.byokKey) && engine.byokKey !== "demo";
    const needsKey = () => !ownKey() && !IncludedAI.available;
    const tell = () => { status.textContent = ownKey() ? "" : needsKey() ? "To type your own question, add an AI key. The buttons work without one." : IncludedAI.NOTE; };
    if (IncludedAI.available) model.querySelector("summary").textContent = "Use your own AI key";
    model.open = false; tell();
    const send = (text) => { app.querySelector("#ns-input").value = text; app.querySelector("#ns-send").click(); };
    const askForKey = (text) => {
      app.querySelector("#ns-input").value = text; try { sessionStorage.setItem(Talk.WAITING, text); } catch { /* storage is off */ }
      status.textContent = "Add your AI key below. Your question will wait for you."; model.open = true; app.querySelector("#ns-key").focus();
    };
    for (const text of Talk.QUESTIONS) $("#questions").append(el("button", { type: "button", textContent: text, onclick: () => ownKey() ? send(text) : Quick.answer(text, () => needsKey() ? askForKey(text) : send(text)) }));
    $("#questions").append(el("button", { type: "button", textContent: "Try to trick Puffy", onclick: () => Quick.trick() }));
    Quick.start();
    Talk.team();
    const openKey = () => { model.open = true; model.scrollIntoView({ block: "center" }); app.querySelector("#ns-key").focus(); };
    App.said = () => [...app.querySelectorAll("#ns-msgs > .ns-msg.user")].map((n) => n.innerText).join(" ");
    Library.chat = { needsKey, included: () => !ownKey() && IncludedAI.available, openKey, send: (text) => { Quick.clear(); send(text); } };
    const bar = app.querySelector(".ns-inputbar"); const messages = app.querySelector("#ns-msgs");
    const follow = () => {
      const busy = bar.dataset.turnActive === "true";
      app.classList.toggle("talking", messages.children.length > 1);
      for (const button of document.querySelectorAll("#questions button")) button.disabled = busy;
      if (busy) { status.textContent = ""; Quick.clear(); }
      if (busy !== App.talking) { App.talking = busy; App.renderScene(); if (!busy) { Library.turnEnded(); Talk.recheck(messages); const lost = Talk.silent(messages); if (lost) { app.querySelector("#ns-input").value = lost; status.textContent = "The AI gave no answer. Press Send to try again."; } } if (busy) document.querySelector(".bubble").scrollIntoView({ block: "nearest" }); }
    };
    new MutationObserver(follow).observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
    new MutationObserver(follow).observe(messages, { childList: true });
    // Saving a key loads the page again. Bring back the question that was waiting for it.
    let waiting = ""; try { waiting = sessionStorage.getItem(Talk.WAITING) || ""; sessionStorage.removeItem(Talk.WAITING); } catch { /* storage is off */ }
    if (waiting && ownKey()) { const input = app.querySelector("#ns-input"); input.value = waiting; input.focus(); status.textContent = "Puffy is ready. Press Send."; }
  }
}

if (typeof window !== "undefined") {
  let engine = null; try { engine = await AssistantMount.start(); Talk.start(engine); } finally { chatIsReady(); }
  // A manual stays between the technician and the AI they chose, so its two actions are not offered.
  await offerToBrowserAgents(engine, { confirm: AssistantMount.review, skip: ["read_manual", "draft_guide"], titles: TITLES, used: (title) => { document.querySelector("#browser-agent").textContent = `Your browser's agent used: ${title}.`; } });
  Partners.installPrompt();
}
