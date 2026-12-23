import { AssistantMount } from "./assistant-mount.js";
import { App } from "./js/app.js";
import { chatIsReady } from "./js/dom.js";
import { Partners } from "./js/partners.js";
import { PARTNERS } from "./js/config.js";
import { Library } from "./js/library.js";

AssistantMount.GREETING = "Hi, I'm Puffy. I can explain this fault, show you the part, guide the repair, ask other sites who has a spare, and read the manual of a new machine.";
AssistantMount.DIALOGS = {
  // Another site's reply could talk the model into ticking off a safety step. Only a person can.
  complete_step: { title: "Is this step done?", sentence: "Only confirm it if you have done it on the machine.", confirm: "Yes, it is done", decline: "Not yet" },
  return_to_use: {
    title: "Put the machine back in use?",
    sentence: "Staff will see this unit as ready for patients. Only a technician who checked the repair should do this.",
    confirm: "Put back in use", decline: "Keep out of use",
  },
};
AssistantMount.reviewDetails = (action, args) => {
  if (action === "complete_step") {
    const check = App.machine.checkStep(args.stepId, args.answer);
    const seen = App.machine.currentStep?.answers?.[args.answer]?.label;
    return check.ok ? { Step: App.machine.currentStep.text, ...(seen && { "You saw": seen }) } : { refusal: check.reason };
  }
  if (action !== "return_to_use") return {};
  const check = App.machine.checkReturn(args.expectedVersion);
  if (!check.ok) return { refusal: check.reason };
  return Object.fromEntries(Object.entries(App.machine.state().readings).filter(([key]) => !["power", "flowKnob", "problem"].includes(key)).map(([key, value]) => [key[0].toUpperCase() + key.slice(1), value]));
};

/** Puffy's chat on the first screen: ready questions, and one clear step for the AI key. */
class Talk {
  static WAITING = "puffy-question";
  static QUESTIONS = ["What's wrong?", "Show me the part", "Who has a spare?"];

  /** Show which of Puffy's agents and which partner sites are at work, live from the toolkit's own trace. */
  static team() {
    const items = new Map([["puffy", "Puffy"], ["fault_guide", "Fault guide"], ["parts_finder", "Parts finder"], ["manual_reader", "Manual reader"], ...PARTNERS.map((p) => [new URL(p.origin).host, p.name])].map(([key, name]) => {
      const item = document.createElement("li"); item.textContent = name; document.querySelector("#team").append(item); return [key, item];
    }));
    window.__nsweb.trace.addEventListener("event", ({ detail: e }) => {
      if (e.kind === "run" && e.phase === "start") for (const item of items.values()) delete item.dataset.state;
      const item = items.get(e.kind === "agent" ? e.agent : e.kind === "remote_call" ? e.peerOrigin : ""); if (!item) return;
      if (e.phase === "start") item.dataset.state = "working"; else if (e.phase === "end") item.dataset.state = "done";
    });
  }

  static start(engine) {
    const app = document.querySelector("#agent-app"); const status = document.querySelector("#assistant-status"); const model = app.querySelector(".model");
    if (!engine) { document.querySelector("#questions").remove(); return; } // the status line already says the chat could not load
    AssistantMount.greet(); // also before there is a key, instead of the toolkit's setup text
    app.querySelector("#ns-input").placeholder = "Ask Puffy…"; app.querySelector("#ns-input").setAttribute("aria-label", "Ask Puffy");
    const needsKey = () => AssistantMount.needsKey(engine);
    const tell = () => { status.textContent = needsKey() ? "To talk, Puffy needs your AI key. Everything else works without one." : ""; };
    model.open = false; tell();
    for (const text of Talk.QUESTIONS) {
      const button = document.createElement("button"); button.type = "button"; button.textContent = text;
      button.onclick = () => {
        const input = app.querySelector("#ns-input"); input.value = text;
        if (!needsKey()) { app.querySelector("#ns-send").click(); return; }
        try { sessionStorage.setItem(Talk.WAITING, text); } catch { /* storage is off */ }
        status.textContent = "Add your AI key below. Your question will wait for you."; model.open = true; app.querySelector("#ns-key").focus();
      };
      document.querySelector("#questions").append(button);
    }
    Talk.team();
    const openKey = () => { model.open = true; model.scrollIntoView({ block: "center" }); app.querySelector("#ns-key").focus(); };
    Library.chat = { needsKey, openKey, send: (text) => { const input = app.querySelector("#ns-input"); input.value = text; app.querySelector("#ns-send").click(); } };
    const bar = app.querySelector(".ns-inputbar"); const messages = app.querySelector("#ns-msgs");
    const follow = () => {
      const busy = bar.dataset.turnActive === "true";
      app.classList.toggle("talking", messages.children.length > 1);
      for (const button of document.querySelectorAll("#questions button")) button.disabled = busy;
      if (busy) status.textContent = "";
      if (busy !== App.talking) { App.talking = busy; App.renderScene(); if (!busy) Library.turnEnded(); if (busy) document.querySelector(".bubble").scrollIntoView({ block: "nearest" }); }
    };
    new MutationObserver(follow).observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
    new MutationObserver(follow).observe(messages, { childList: true });
    // Saving a key loads the page again. Bring back the question that was waiting for it.
    let waiting = ""; try { waiting = sessionStorage.getItem(Talk.WAITING) || ""; sessionStorage.removeItem(Talk.WAITING); } catch { /* storage is off */ }
    if (waiting && !needsKey()) { const input = app.querySelector("#ns-input"); input.value = waiting; input.focus(); status.textContent = "Puffy is ready. Press Send."; }
  }
}

if (typeof window !== "undefined") {
  try { Talk.start(await AssistantMount.start()); } finally { chatIsReady(); }
  Partners.installPrompt();
}
