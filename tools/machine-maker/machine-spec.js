// What an AI agent may send, and the checks it passes first. Nothing here needs a browser or three.js.
import { CASES, leftOut, PLACES, SHAPES, verify } from "./guide.js";
export { CASES, PLACES, SHAPES };

const text = (maxLength, description) => ({ type: "string", minLength: 1, maxLength, description });
const object = (required, properties) => ({ type: "object", additionalProperties: false, required, properties });

/**
 * Clean a machine that somebody else wrote, such as an AI model. Unknown shapes become a plain box, unknown places go
 * inside, repeated ids are dropped, and at most 10 parts are kept.
 *
 * :return: {name, look, parts}, ready to draw.
 */
export function readMachine(spec) {
  const { name, look, parts } = verify({ machine: spec?.machine, look: spec?.look, parts: spec?.parts }, []).guide;
  return { name, look, parts };
}

/**
 * Compare a drafted repair guide with the manual's own words.
 *
 * :param draft: {machine, look, parts, problems, finalCheck}. Every check holds a word-for-word quote and its page.
 * :param pages: The text of every page.
 * :return: {guide, refused, leftOut}. A person still has to approve the guide.
 */
export function checkGuide(draft, pages) {
  const { guide, refused } = verify(draft, pages);
  return { guide, refused, leftOut: leftOut(guide, pages).items };
}

/** An action for a site built with the agentic-web toolkit: its agent can draw a machine on the page. */
export const drawMachineAction = (view) => ({
  name: "draw_machine", effect: "write",
  description: "Draw a simple 3D machine on this page from ready-made parts. Use it when the visitor asks what a machine looks like or where a part is. It is not to scale. Say that.",
  inputSchema: object(["machine", "look", "parts"], {
    machine: text(40, "What it is, such as Coffee machine."),
    look: object(["case", "wheels", "handle"], { case: { type: "string", enum: CASES, description: "The shape of the housing." }, wheels: { type: "boolean" }, handle: { type: "boolean" } }),
    parts: { type: "array", minItems: 1, maxItems: 10, items: object(["id", "name", "shape", "place"], {
      id: text(40, "A short id, such as water-tank."), name: text(32, "The part's name."),
      shape: { type: "string", enum: SHAPES, description: "The ready-made shape that looks most like it." }, place: { type: "string", enum: PLACES, description: "Where it is." } }) },
  }),
  execute: (spec) => { const made = view().show(spec); return { ok: true, machine: made.name, parts: made.parts.map((p) => p.id) }; },
});

/** A second action: point at one part of the machine that is on the page. */
export const pointAtPartAction = (view) => ({
  name: "point_at_part", effect: "write",
  description: "Open the 3D machine on this page and mark one part in red. Call website_draw_machine first. Use a part id it returned.",
  inputSchema: object(["part"], { part: text(40, "The part's id.") }),
  execute: ({ part }) => view().point(part) ? { ok: true, part } : { ok: false, field: "part", reason: `There is no part "${part}". The parts are: ${view().machine?.parts.map((p) => p.id).join(", ") || "none yet"}.` },
});
