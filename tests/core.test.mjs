import test from "node:test";
import assert from "node:assert/strict";
import { diagnose, FAULTS, HEALTHY, SCENARIOS } from "../dist/puffy/js/rules.js";
import { Machine } from "../dist/puffy/js/machine.js";
import { Partners } from "../dist/puffy/js/partners.js";
import { PARTS, PART_IDS } from "../dist/puffy/js/parts.js";
import { Store as Maker } from "../dist/maker/js/store.js";
import { Store as Hospital } from "../dist/hospital/js/store.js";
import { Store as Workshop } from "../dist/workshop/js/store.js";

const GOOD = { name: "Test Technician", flow: 5, pressure: 34, purity: 94, temp: 34, knobHolds: true };

test("each example gives its own fault, and a healthy reading gives none", () => {
  for (const [id, { reading }] of Object.entries(SCENARIOS)) assert.equal(diagnose(reading), id);
  assert.equal(diagnose(HEALTHY), null);
});

test("a reading out of range is never called healthy", () => {
  for (const flow of [0, 1, 2, 3, 3.9, 4, 5, 6, 6.1, 8]) for (const pressure of [10, 30, 31, 34, 38, 39, 90])
    for (const purity of [40, 84, 85, 94]) for (const temp of [30, 45, 46, 70]) {
      const bad = flow < 4 || flow > 6 || pressure < 31 || pressure > 38 || purity < 85 || temp > 45;
      const got = diagnose({ ...HEALTHY, flow, pressure, purity, temp });
      assert.equal(got !== null, bad, JSON.stringify({ flow, pressure, purity, temp, got }));
      if (got) assert.ok(FAULTS[got]);
    }
});

test("every repair starts by making the machine safe and ends with a check or an engineer", () => {
  for (const fault of Object.values(FAULTS)) {
    assert.equal(fault.steps[0].id, "make-safe");
    assert.equal(fault.steps.at(-1).kind, fault.engineer ? "stop" : "test");
    assert.equal(fault.steps.some((s) => s.kind === "part"), fault.partId !== null);
  }
});

test("the main story runs from fault to back in use", () => {
  const m = new Machine();
  assert.equal(m.returnToUse(m.version).ok, false);
  assert.ok(m.startRepair().ok);
  assert.ok(m.completeStep("make-safe").ok);
  assert.equal(m.completeStep("check-again").ok, false, "steps cannot be skipped");
  assert.ok(m.completeStep("open-cover").ok);
  assert.equal(m.completeStep("get-part").ok, false, "no part yet");
  assert.equal(m.recordPart({ partId: "flow-knob", source: "x", reference: "MH-ABCDE" }).ok, false, "wrong part");
  assert.ok(m.recordPart({ partId: "inlet-filter", source: "Melati Hospital", reference: "MH-ABCDE" }).ok);
  assert.equal(m.completeStep("get-part").ok, false, "not arrived");
  assert.ok(m.partArrived().ok);
  for (const id of ["get-part", "fit-part"]) assert.ok(m.completeStep(id).ok);
  assert.equal(m.completeStep("check-again").ok, false, "only measured readings finish the repair");
  assert.ok(m.submitCheck(GOOD).ok);
  assert.equal(m.fault, null);
  assert.equal(m.returnToUse(m.version - 1).ok, false, "stale version");
  assert.ok(m.returnToUse(m.version).ok);
  assert.equal(m.state().status, "back in use");
});

test("an engineer's repair cannot be finished from the guide", () => {
  const m = new Machine("low-oxygen");
  m.startRepair(); m.completeStep("make-safe");
  assert.equal(m.completeStep("call-engineer").ok, false);
  assert.equal(m.returnToUse(m.version).ok, false);
});

test("bad readings are refused and change nothing", () => {
  const m = new Machine(); const before = JSON.stringify(m.state());
  for (const bad of [{ flow: NaN }, { flow: 99 }, { power: "yes" }, { nope: 1 }, { constructor: 1 }]) assert.equal(m.setReading(bad).ok, false);
  assert.equal(JSON.stringify(m.state()), before);
});

test("the workshop never offers a part that touches the patient's air", () => {
  for (const id of PART_IDS) if (PARTS[id].airPath) assert.equal(Workshop.find(id).ok, false);
  assert.ok(Workshop.find("flow-knob").ok);
});

test("partners answer from their own stock", () => {
  assert.equal(Hospital.find("inlet-filter").days, 0);
  assert.equal(Hospital.find("inlet-filter", 4).ok, false);
  assert.equal(Hospital.find("flow-knob").ok, false);
  assert.equal(Maker.find("inlet-filter", 2).total, "Rp 370.000");
  assert.equal(Maker.find("__proto__").ok, false);
  assert.match(Maker.reference(), /^AW-[A-Z0-9]{5}$/);
});

test("a lying partner cannot get past Puffy", () => {
  const [maker, hospital, workshop] = ["maker", "hospital", "workshop"].map((id) => Partners.ALL.find((p) => p.id === id));
  const good = Hospital.find("inlet-filter");
  assert.equal(Partners.vet(hospital, "inlet-filter", good).ok, true);
  assert.equal(Partners.vet(maker, "inlet-filter", Maker.find("inlet-filter")).ok, true);
  assert.equal(Partners.vet(workshop, "flow-knob", Workshop.find("flow-knob")).ok, true);
  assert.equal(Partners.vet(workshop, "inlet-filter", good).ok, false, "a workshop may not supply an air part");
  const lies = [null, undefined, "yes", [], { ok: true }, { ...good, partId: "flow-knob" }, { ...good, quantity: 9 }, { ...good, days: -5 }, { ...good, days: 0.5 },
    { ...good, priceEach: -1 }, { ...good, priceEach: NaN }, { ...good, days: Infinity }, { ...good, terms: "x".repeat(5000) }, { ...good, total: { a: 1 } }];
  for (const lie of lies) assert.equal(Partners.vet(hospital, "inlet-filter", lie).ok, false, JSON.stringify(lie));
});

test("a part request needs a real partner, an allowed part and that partner's own reference", () => {
  const at = () => { const m = new Machine(); m.startRepair(); m.completeStep("make-safe"); m.completeStep("open-cover"); return m; };
  const ask = (source, reference) => at().recordPart({ partId: "inlet-filter", source, reference }).ok;
  assert.equal(ask("Tiga Workshop", "TW-ABCDE"), false);
  assert.equal(ask("Melati Hospital", "AW-ABCDE"), false);
  assert.equal(ask("Nobody", "MH-ABCDE"), false);
  assert.equal(ask("Melati Hospital", "MH-ABCDE"), true);
});

test("a repair that blows air but not oxygen stays out of use", () => {
  const m = new Machine("kinked-tube"); m.startRepair();
  assert.equal(m.submitCheck(GOOD).ok, false, "steps come first");
  m.completeStep("make-safe"); m.completeStep("straighten");
  for (const bad of [{ name: " " }, { purity: NaN }, { purity: 150 }, { flow: undefined }, { temp: "34" }]) assert.equal(m.submitCheck({ ...GOOD, ...bad }).ok, false);
  assert.ok(m.submitCheck({ ...GOOD, purity: 72 }).ok);
  assert.equal(m.faultId, "low-oxygen");
  assert.equal(m.returnToUse(m.version).ok, false);
  assert.equal(m.job.checks[0].passed, false);
  assert.equal(m.job.before.flow, 1.6, "the record keeps the first readings");
  assert.ok(!JSON.stringify(m.state()).includes("Test Technician"), "the agent never sees the name");
});
