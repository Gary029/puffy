export const $ = (selector) => document.querySelector(selector);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) key in node && !key.startsWith("aria-") ? node[key] = value : node.setAttribute(key, value);
  node.append(...children);
  return node;
}

/** Fulfilled when the chat can be used, or could not load. */
export let chatIsReady; export const chatReady = new Promise((resolve) => { chatIsReady = resolve; });

/**
 * The next button often appears under the pointer, so a double click must not answer something nobody has read.
 * Clicks in the repair steps and in this page's windows are ignored for half a second after they change.
 */
export class Clicks {
  static at = -1000;
  static moved() { Clicks.at = performance.now(); }
  static guard() {
    document.addEventListener("click", (event) => { if (event.target.closest?.("#now, .ask, .review, .assistant-review button:not(.assistant-decline)") && performance.now() - Clicks.at < 500) { event.stopPropagation(); event.preventDefault(); } }, true);
  }
}
