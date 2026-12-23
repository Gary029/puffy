export const $ = (selector) => document.querySelector(selector);
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) key in node && !key.startsWith("aria-") ? node[key] = value : node.setAttribute(key, value);
  node.append(...children);
  return node;
}

/** Fulfilled when the chat can be used, or could not load. */
export let chatIsReady; export const chatReady = new Promise((resolve) => { chatIsReady = resolve; });
