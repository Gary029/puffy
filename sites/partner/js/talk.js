import { button, el, openWindow, question, windowTitle } from "./dom.js";
import { Others } from "./others.js";
import { PARTS } from "./parts.js";
import { Store } from "./store.js";

export const listed = (ids) => ids.map((id) => Others.byId.get(id).name).join(" and ");
const FAULTS = { "inlet-filter": "blocked-filter", "flow-knob": "broken-knob" };

/** One talk with other sites, shown where it was started. */
export class Talk {
  static windows = new Map(); // where a talk is shown, and the other site's window that is open for it

  /** The button that starts it. */
  static askButton(partId, host, words = (names) => `Ask ${names} for me`, className = "plain") {
    return button(words(listed(Store.suggest(partId))), className, () => Talk.ask(partId, host));
  }

  /** First say exactly what is sent and let the visitor choose. Nobody is contacted before the yes. */
  static consent(partId) {
    const sites = Store.suggest(partId).map((id) => Others.byId.get(id)); const { name } = PARTS[partId];
    return new Promise((resolve) => {
      const boxes = sites.map((s) => el("input", { type: "checkbox", checked: true, value: s.id }));
      const error = el("p", { className: "error", role: "alert" });
      const box = openWindow([windowTitle(sites.length > 1 ? "Ask these sites?" : `Ask ${sites[0].name}?`),
        el("p", { textContent: "We send only this. Nothing about you, your hospital or a patient." }),
        el("dl", {}, el("dt", { textContent: "Part" }), el("dd", { textContent: name }), el("dt", { textContent: "How many" }), el("dd", { textContent: "1" })),
        ...sites.map((s, i) => el("label", { className: "pick" }, boxes[i], el("span", {}, el("b", { textContent: s.name }), ` ${s.about}`))), error,
        el("div", { className: "row" }, button("Yes, ask", "main", () => { if (boxes.some((b) => b.checked)) box.close("yes"); else error.textContent = "Choose at least one site."; }), button("Not now", "plain", () => box.close("no")))]);
      box.addEventListener("close", () => resolve(box.returnValue === "yes" ? sites.filter((s, i) => boxes[i].checked) : null));
    });
  }

  static async ask(partId, host) {
    if (Talk.windows.has(host)) { Talk.windows.get(host).focus(); return; } // finish that request first
    const sites = await Talk.consent(partId); if (!sites) { host.replaceChildren(el("p", { textContent: "No site was contacted." })); return; }
    const rows = sites.map(() => el("li", { tabIndex: -1 }));
    host.replaceChildren(el("p", {}, el("b", { textContent: "We asked:" }), ` "Can you supply 1 ${PARTS[partId].name.toLowerCase()}?"`), el("ul", { className: "answers", "aria-live": "polite" }, ...rows), el("p", { className: "rule", textContent: "No AI used. Each site answers from its own stock list, and this page checks the answer." }));
    host.scrollIntoView({ block: "nearest" });
    sites.forEach((site, i) => Talk.hear(site, partId, rows[i], host));
  }

  /** One site's line in the talk, from "Answering" to a reference. */
  static async hear(site, partId, row, host) {
    const show = (...nodes) => { const had = row.contains(document.activeElement); row.replaceChildren(el("b", { textContent: site.name }), ...nodes.map((n) => typeof n === "string" ? el("p", { textContent: n }) : n)); if (had) row.focus(); };
    show("Answering…"); const answer = await Others.find(site, partId);
    if (!answer) { show("This site did not answer.", button("Try again", "plain", () => Talk.hear(site, partId, row, host))); return; }
    if (answer.refused) { show(...(answer.said ? [el("q", { textContent: answer.said })] : []), el("p", { className: "strong", textContent: answer.reason })); return; }
    if (!answer.ok) { show(answer.reason); return; }
    const facts = `Yes. Ready ${answer.days ? `in ${answer.ready}` : "today"}. ${answer.total}. ${answer.terms}`;
    const offer = (...notes) => show(facts, ...notes, button(`Request from ${site.name}`, "main", async () => {
      if (Talk.windows.has(host)) { Talk.windows.get(host).focus(); return; }
      const asking = Others.request(site, partId, (opened) => Talk.windows.set(host, opened));
      show(facts, `Finish the request in ${site.name}'s window.`, button("Show the window", "plain", () => Talk.windows.get(host)?.focus()));
      const receipt = await asking; Talk.windows.delete(host);
      if (receipt.ok) show(el("p", { className: "strong", textContent: `Confirmed. Your reference is ${receipt.reference}.` }), `Ready ${answer.days ? `in ${answer.ready}` : "today"}. ${answer.terms}`);
      else offer(receipt.reason);
    }));
    offer();
  }

  /** Ask Puffy's public guide which fault needs this part. */
  static faultButton(partId, host) {
    const faultId = FAULTS[partId]; if (!faultId) return null;
    const puffy = Others.byId.get("puffy");
    const ask = async () => {
      host.replaceChildren(el("p", { textContent: "Puffy is answering…" })); const fault = await Others.fault(faultId);
      host.replaceChildren(...(fault ? [el("p", {}, el("b", { textContent: `Puffy says: ${fault.name}.` }), ` ${fault.rule}`), el("p", {}, el("a", { href: puffy.origin, textContent: "Repair it with Puffy" })), el("p", { className: "rule", textContent: "No AI used. This comes from Puffy's public repair guide." })]
        : [el("p", { textContent: "Puffy did not answer." }), button("Try again", "plain", ask)]));
    };
    return button("Which fault needs this?", "link", async () => {
      const yes = await question("Ask Puffy?", [el("p", { textContent: `Puffy is the site that helps repair the machines. We send it only the name of a fault: "${faultId}". Nothing about you, your hospital or a patient.` })], "Yes, ask", "Not now");
      if (yes) ask(); else host.replaceChildren(el("p", { textContent: "Puffy was not contacted." }));
    });
  }
}
