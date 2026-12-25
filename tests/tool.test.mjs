// Machine Maker without a browser. Build it first with: npm run build && npm run build:tool
import assert from "node:assert/strict";
import { test } from "node:test";
import { checkGuide, drawMachineAction, pointAtPartAction, readMachine } from "../dist-tool/machine-maker/js/machine-spec.js";
import { ActionRegistry } from "../dist/puffy/runtime/actions.js";

const part = (id, shape = "pump", place = "inside") => ({ id, name: id, shape, place });

test("a machine from outside is cleaned before it is drawn", () => {
  const made = readMachine({ machine: "Oven\u202e", look: { case: "castle", wheels: "yes" }, parts: [part("a", "rocket", "moon"), part("a"), ...Array.from({ length: 20 }, (_, i) => part(`p${i}`)), null, 7] });
  assert.equal(made.name, "Oven"); assert.deepEqual(made.look, { case: "box", wheels: false, handle: false }); assert.deepEqual(made.parts[0], { id: "a", name: "a", shape: "box", place: "inside" });
  assert.ok(made.parts.length <= 10); assert.equal(new Set(made.parts.map((p) => p.id)).size, made.parts.length);
  for (const bad of [undefined, null, 4, "x", {}, { parts: "x" }]) assert.deepEqual(readMachine(bad).parts, []);
});

test("the organisers' own action code accepts both actions and refuses wrong input", async () => {
  const view = { machine: null, show(spec) { return this.machine = readMachine(spec); }, point(id) { return Boolean(this.machine?.parts.some((p) => p.id === id)); } };
  const registry = new ActionRegistry(); const scope = { base: "https://shop.test/", network: "shop" };
  for (const action of [drawMachineAction(() => view), pointAtPartAction(() => view)]) registry.register(scope, action);
  const run = async (name, args) => { const { ref } = [...registry.entries.values()].find((e) => e.name === name); const [r] = await registry.execute(registry.prepare({ kind: "action", action: ref, arguments: args }), async () => true, crypto.randomUUID()); return r.result; };
  assert.equal((await run("point_at_part", { part: "tank" })).ok, false);
  assert.deepEqual(await run("draw_machine", { machine: "Boiler", look: { case: "tall", wheels: false, handle: false }, parts: [part("tank", "tank")] }), { ok: true, machine: "Boiler", parts: ["tank"] });
  assert.equal((await run("point_at_part", { part: "tank" })).ok, true); assert.match((await run("point_at_part", { part: "wheel" })).reason, /The parts are: tank/);
  await assert.rejects(run("draw_machine", { machine: "Boiler", look: { case: "tall", wheels: false, handle: false }, parts: [part("tank", "rocket")] }));
});

test("a line the manual never says is refused, and a lost warning is found", () => {
  const check = (fix, quote) => ({ partId: "f", question: "Is the filter blocked?", bad: "It is blocked", good: "It is clean", fix, page: 1, quote });
  const { guide, refused, leftOut } = checkGuide({ machine: "Oven", parts: [part("f", "filter")], problems: [{ name: "Smoke", checks: [check("Rinse the filter.", "Filter blocked. Rinse the filter."), check("Oil the filter.", "Oil the filter every day.")] }] }, ["Filter blocked. Rinse the filter. Never use soap on the filter."]);
  assert.deepEqual(guide.problems[0].checks.map((c) => c.fix), ["Rinse the filter."]); assert.equal(refused.length, 1); assert.ok(leftOut.some((l) => /Never use soap/.test(l.text)));
});
