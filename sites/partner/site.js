import { AssistantMount } from "./assistant-mount.js";
import { AI } from "./js/config.js";
import { SITE } from "./js/data.js";
import { $, button, el, question } from "./js/dom.js";
import { Others } from "./js/others.js";
import { Store } from "./js/store.js";
import { Talk } from "./js/talk.js";
import { offerToBrowserAgents } from "./js/webmcp.js";

AssistantMount.GREETING = "Tell me which part you need. I can check whether we have it, how soon it is ready and what it costs.";
AssistantMount.DIALOGS = {};
AssistantMount.reviewDetails = () => ({});

/** Ready questions that the page answers itself, and one clear step for the AI key. */
class Chat {
  static WAITING = "shop-question";
  static askAI = null; // sends a question to the AI, or opens the settings first. Null while the chat is not there

  static answer({ ask, parts = [], text, others }) {
    const lines = parts.map((id) => Store.find(id)).map((o) => o.ok ? `${o.part}: ready ${o.days ? `in ${o.ready}` : "today"}. ${o.total}. ${o.terms}` : o.reason);
    const talk = el("div", { className: "talk" });
    $("#quick").replaceChildren(el("p", { className: "strong", textContent: ask }), ...[...lines, text].filter(Boolean).map((t) => el("p", { textContent: t })), ...(others ? [Talk.askButton(others, talk), talk] : []),
      el("p", { className: "rule", textContent: "No AI used. This comes from our stock list." }), ...(Chat.askAI ? [button("Ask the AI instead", "link", () => Chat.askAI(ask))] : []));
    $("#quick").scrollIntoView({ block: "nearest" });
  }

  static start(engine) {
    const app = $("#agent-app"); const status = $("#assistant-status"); const model = app.querySelector(".model"); if (!engine) { model.hidden = true; return; } // the status line already says the chat could not load
    AssistantMount.greet();
    const input = $("#ns-input"); input.placeholder = "Type a question"; input.setAttribute("aria-label", `Ask ${SITE.name}`);
    const ownKey = () => Boolean(engine.byokKey) && engine.byokKey !== "demo"; const needsKey = () => !ownKey() && !AI;
    if (AI) model.querySelector("summary").textContent = "Use your own AI key";
    model.open = false; status.textContent = ownKey() ? "" : AI ? "Claude, an AI made by Anthropic, answers. Leave out names and patient details." : "To type your own question, add an AI key. The buttons work without one.";
    const openKey = (text) => {
      input.value = text; try { sessionStorage.setItem(Chat.WAITING, text); } catch { /* storage is off */ }
      status.textContent = "Add your AI key below. Your question will wait for you."; model.open = true; $("#ns-key").focus();
    };
    Chat.askAI = (text) => { if (needsKey()) { openKey(text); return; } input.value = text; $("#ns-send").click(); };
    const bar = app.querySelector(".ns-inputbar"); const messages = $("#ns-msgs");
    // Without a key a typed question opens the settings, instead of the toolkit's warning.
    const hold = (event) => { if (!needsKey() || !input.value.trim()) return; event.preventDefault(); event.stopPropagation(); openKey(input.value.trim()); };
    bar.addEventListener("click", (event) => { if (event.target.closest("#ns-send")) hold(event); }, true);
    bar.addEventListener("keydown", (event) => { if (event.key === "Enter" && !event.isComposing && event.target === input) hold(event); }, true);
    const follow = () => {
      const busy = bar.dataset.turnActive === "true"; app.classList.toggle("talking", messages.children.length > 1);
      for (const b of document.querySelectorAll("#questions button")) b.disabled = busy;
      if (busy) { status.textContent = ""; $("#quick").replaceChildren(); }
    };
    new MutationObserver(follow).observe(bar, { attributes: true, attributeFilter: ["data-turn-active"] });
    new MutationObserver(follow).observe(messages, { childList: true });
    // Saving a key loads the page again. Bring back the question that was waiting for it.
    let waiting = ""; try { waiting = sessionStorage.getItem(Chat.WAITING) || ""; sessionStorage.removeItem(Chat.WAITING); } catch { /* storage is off */ }
    if (waiting && ownKey()) { input.value = waiting; input.focus(); status.textContent = "The AI is ready. Press Send."; }
  }
}

if (typeof window !== "undefined") {
  $("#questions").append(...SITE.questions.map((q) => button(q.ask, "", () => Chat.answer(q))));
  const engine = await AssistantMount.start(); Chat.start(engine);
  Others.askToOpen = async (name, open) => {
    let opened = null; // open inside the click, or the browser blocks the window
    const yes = question(`Open ${name}'s window?`, [el("p", { textContent: "You check the request and confirm it there." })], "Open the window", "Not now");
    $(".ask .main").addEventListener("click", () => { opened = open(); });
    return await yes ? opened : null;
  };
  Others.installPrompt(); // after the chat, which sets its own
  await offerToBrowserAgents(engine, { confirm: AssistantMount.review, titles: { find_part: "Find a part" } });
}
