import { HERE, SITES } from "./config.js";
import * as data from "./data.js";
import { $, button, Clicks, el, openWindow, windowTitle } from "./dom.js";
import { PARTS } from "./parts.js";
import { requestForm } from "./request-form.js";
import { rupiah, Store, wait } from "./store.js";
import { Talk } from "./talk.js";

const { SITE } = data;
const picture = (partId, size = 640) => el("img", { src: `parts/${partId}.webp`, alt: "", width: size, height: size });
const pairs = (rows) => rows.flatMap(([k, ...v]) => [el("dt", { textContent: k }), el("dd", {}, ...v)]);

/** The shop's page. The assistant and other sites read the same Store. */
export class App {
  static drawn = []; // what to draw again when the stock changes

  static start() {
    Clicks.guard(); $("#parts-title").textContent = SITE.title;
    const own = Store.partIds().filter((id) => id in SITE.offers); const not = Store.partIds().filter((id) => !(id in SITE.offers));
    const shelf = $("#shelf");
    if (SITE.kind === "maker") App.catalogue(shelf, own); else shelf.append(el("ul", { className: "list" }, ...own.map((id) => App.part(id))));
    if (SITE.kind === "workshop") $("#side").append(picture("flow-knob"));
    if (SITE.kind === "lender") $("#side").append(el("p", {}, "Borrow a part today and send us a new one by ", el("b", { textContent: data.backBy() })));
    if (SITE.cannot) { $("#cannot").hidden = false; $("#cannot h2").textContent = SITE.cannot.title; $("#cannot p").textContent = SITE.cannot.text; $("#cannot ul").append(...not.map((id) => App.missing(id))); }
    $("#how ol").append(...SITE.how.map(([title, text]) => el("li", {}, el("h3", { textContent: title }), el("p", { textContent: text }))));
    $("#sites").append(...SITES.filter((s) => s.id !== HERE).map((s) => el("li", {}, el("a", { href: s.origin, textContent: s.name }), el("span", { textContent: ` ${s.about}` }))));
    $("#reset").addEventListener("click", () => { Store.reset(); App.draw(); $("#stock-note").textContent = "The demo stock is full again."; });
    window.addEventListener("storage", ({ key }) => { if (key === null || key === Store.KEY) App.draw(); }); // another tab, or the window another site opened
    window.addEventListener("pageshow", ({ persisted }) => { if (persisted) App.draw(); });
    App.draw();
  }

  static draw() { for (const draw of App.drawn) draw(); App.requests(); $("#stock-note").textContent = ""; }

  /** The maker's parts, in the order of the machines they fit. */
  static catalogue(shelf, ids) {
    const groups = Map.groupBy(ids, (id) => PARTS[id].fits); const links = el("ul", {});
    for (const [fits, parts] of groups) {
      const id = PARTS[parts[0]].number.slice(0, 2).toLowerCase(); const title = fits[0].toUpperCase() + fits.slice(1);
      links.append(el("li", {}, el("a", { href: `#${id}`, textContent: title }), ` ${parts.length} ${parts.length > 1 ? "parts" : "part"}`));
      shelf.append(el("section", { id, className: "series", "aria-labelledby": `${id}-title` }, el("h3", { id: `${id}-title`, textContent: title }), el("ul", { className: "list" }, ...parts.map((p) => App.part(p, "h4")))));
    }
    $("#side").append(el("p", { textContent: "Find parts for" }), links);
  }

  /** One part this shop supplies. */
  static part(partId, tag = "h3") {
    const { name, number, fits } = PARTS[partId]; const { stock } = SITE.offers[partId];
    const title = el(tag, { textContent: name, tabIndex: -1 }); const facts = el("dl"); const none = el("p", { className: "strong", role: "status" });
    const talk = el("div", { className: "talk" }); const guide = el("div", { className: "talk", "aria-live": "polite" });
    const request = button("Request", "main", () => App.request(partId, title)); request.setAttribute("aria-label", `Request: ${name}`);
    const ask = Talk.askButton(partId, talk); const sooner = SITE.offers[partId].days > 1 ? Talk.askButton(partId, talk, (names) => `Need it sooner? Ask ${names.split(" and ")[0]}`, "link") : null;
    App.drawn.push(() => {
      const left = Store.left(partId); const offer = Store.find(partId); const { days, price, terms } = SITE.offers[partId]; const [leftName, leftWords] = SITE.left(left, stock);
      const slots = SITE.kind === "lender" ? [el("span", { className: "slots", "aria-hidden": "true" }, ...Array.from({ length: stock }, (_, i) => el("i", { className: i < left ? "full" : "" })))] : [];
      facts.replaceChildren(...pairs([[leftName, ...slots, leftWords], ...(offer.ok ? [[SITE.ready, days ? wait(days) : "Today"], [SITE.price, rupiah(price)], ["Terms", terms]] : [])]));
      none.textContent = offer.ok ? "" : offer.reason; request.hidden = !offer.ok; ask.hidden = offer.ok; if (sooner) sooner.hidden = !offer.ok;
    });
    return el("li", { className: "part", id: `part-${partId}` }, picture(partId), el("div", { className: "words" }, title, el("p", { className: "number", textContent: number }), el("p", { className: "fits", textContent: `Fits ${fits}` })), facts,
      el("div", { className: "act" }, none, request, ask, ...[sooner, Talk.faultButton(partId, guide)].filter(Boolean)), talk, guide);
  }

  /** One part this shop cannot supply, with the reason and who may help. */
  static missing(partId) {
    const { name, number } = PARTS[partId]; const talk = el("div", { className: "talk" }); const guide = el("div", { className: "talk", "aria-live": "polite" });
    return el("li", { className: "part", id: `part-${partId}` }, picture(partId), el("div", { className: "words" }, el("h3", { textContent: name }), el("p", { className: "number", textContent: number }), el("p", { textContent: Store.find(partId).reason })),
      el("div", { className: "act" }, Talk.askButton(partId, talk), ...[Talk.faultButton(partId, guide)].filter(Boolean)), talk, guide);
  }

  static request(partId, next) {
    const offer = Store.find(partId); if (!offer.ok) { App.draw(); return; } // another tab took the last one
    const close = () => box.close();
    const end = (receipt) => {
      box.replaceChildren(windowTitle(receipt.ok ? "Request sent" : "We cannot supply this now"), ...(receipt.ok
        ? [el("p", {}, "Your reference is ", el("b", { className: "reference", textContent: receipt.reference })), el("p", { textContent: SITE.next(receipt) }), el("p", { className: "rule", textContent: "This is a demo, so no real part is on its way. What you typed was not saved." })]
        : [el("p", { textContent: `${receipt.reason} Nothing was requested.` })]), el("div", { className: "row" }, button("Done", "main", close)));
      box.firstChild.focus(); Clicks.moved(); App.draw();
    };
    const box = openWindow(requestForm(offer, { note: "Your details stay on this site. No other site and no AI gets them.", end, cancel: close }), next);
  }

  /** What this browser has requested here. Names are never saved, so they cannot be in it. */
  static requests() {
    const all = Store.requests().toReversed(); $("#requests").hidden = !all.length;
    const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });
    const row = ({ reference, partId, at }) => el("li", {}, el("b", { textContent: reference }), el("span", { textContent: `${PARTS[partId].name}, ${PARTS[partId].number}` }), el("span", { textContent: `Requested ${when.format(at)}` }), el("span", { textContent: SITE.offers[partId].terms }));
    $("#requests ul").replaceChildren(...all.slice(0, 5).map(row));
    $("#older").hidden = all.length <= 5; $("#older ul").replaceChildren(...all.slice(5).map(row));
  }
}
if (typeof document !== "undefined" && document.querySelector("#shelf")) App.start();
