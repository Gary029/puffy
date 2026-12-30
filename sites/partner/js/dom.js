export const $ = (selector) => document.querySelector(selector);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) key in node && !key.startsWith("aria-") ? node[key] = value : node.setAttribute(key, value);
  node.append(...children);
  return node;
}
export const button = (textContent, className, onclick) => el("button", { type: "button", className, textContent, onclick });

/** A click in the first half second after a window opens was meant for the page behind it, so it is ignored. */
export class Clicks {
  static at = -1000;
  static moved() { Clicks.at = performance.now(); }
  static tooSoon() { return performance.now() - Clicks.at < 500; }
  static guard() {
    document.addEventListener("click", (event) => { if (event.target.closest?.(".ask") && Clicks.tooSoon()) { event.stopPropagation(); event.preventDefault(); } }, true);
  }
}

/**
 * A window on the page. The browser keeps the focus inside it. Closing it gives the focus back,
 * or to `next` when the button that opened it is gone.
 */
export function openWindow(content, next) {
  const from = document.activeElement;
  const box = el("dialog", { className: "ask", "aria-labelledby": "window-title" }, ...content);
  box.addEventListener("close", () => { box.remove(); (from?.isConnected && from.offsetParent ? from : next)?.focus(); });
  document.body.append(box); box.showModal(); Clicks.moved();
  box.querySelector("#window-title").focus(); return box;
}
// The heading takes the first focus, so a stray Enter answers nothing.
export const windowTitle = (textContent, tag = "h2") => el(tag, { id: "window-title", tabIndex: -1, textContent });

/** A yes or no question. Resolves with true only for the yes. */
export const question = (title, nodes, yes, no, next) => new Promise((resolve) => {
  const box = openWindow([windowTitle(title), ...nodes, el("div", { className: "row" }, button(yes, "main", () => box.close("yes")), button(no, "plain", () => box.close("no")))], next);
  box.addEventListener("close", () => resolve(box.returnValue === "yes"));
});
