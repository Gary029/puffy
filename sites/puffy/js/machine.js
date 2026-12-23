import { HEALTHY, OXYGEN } from "./rules.js";
import { PARTS } from "./parts.js";
import { PARTNERS } from "./config.js";

const RANGES = { flowSet: [1, 5], flow: [0, 8], pressure: [0, 100], purity: [21, 96], temp: [10, 80] };
const refuse = (reason) => ({ ok: false, reason });

/** The safety rule: a workshop never supplies a part that touches the patient's air. */
export const canSupply = (partner, partId) => Object.hasOwn(PARTS, partId) && !(PARTS[partId].airPath && partner.kind === "workshop");

/**
 * One repair job on one machine. The page's buttons and the agent call the same methods,
 * so both follow the same rules. Methods refuse by returning {ok: false, reason}.
 */
export class Machine {
  constructor(scenario = "blocked-filter", kit = OXYGEN) {
    this.listeners = [];
    this.version = 0;
    this.kit = kit;
    this.newJob(kit.scenarios[scenario]?.reading ?? kit.start);
  }

  /** Stand beside another machine. The kit holds its rules, steps and readings. */
  use(kit) {
    this.kit = kit;
    this.newJob(kit.start);
    return this.changed();
  }

  /** Open a job. It keeps what a repair record needs until the next job starts. */
  newJob(reading) {
    this.job = { fault: null, before: { ...reading }, part: null, checks: [], tried: [], found: [], resume: null, tool: null };
    this.reset(reading);
    this.job.fault = this.fault?.name ?? null;
  }

  reset(reading) {
    this.reading = { ...reading };
    this.faultId = this.kit.diagnose(this.reading, this.job.tried);
    this.step = -1; // -1: the repair has not started
    this.part = null; // {source, reference, arrived}
    this.checked = false; // only a measured check passes a machine, never the sliders
    this.inService = false;
  }

  changed() {
    this.version += 1;
    for (const listener of this.listeners) listener(this);
    return { ok: true, ...this.state() };
  }

  loadScenario(id) {
    if (!Object.hasOwn(this.kit.scenarios, id)) return refuse("There is no such example.");
    this.newJob(this.kit.scenarios[id].reading);
    return this.changed();
  }

  setReading(values) {
    if (this.kit !== OXYGEN) return refuse("Choose what this machine does instead.");
    const next = { ...this.reading };
    for (const [key, value] of Object.entries(values)) {
      if (!Object.hasOwn(HEALTHY, key)) return refuse(`There is no reading called ${key}.`);
      if (typeof HEALTHY[key] === "boolean") {
        if (typeof value !== "boolean") return refuse(`${key} must be true or false.`);
      } else if (!Number.isFinite(value) || value < RANGES[key][0] || value > RANGES[key][1]) {
        return refuse(`${key} must be between ${RANGES[key][0]} and ${RANGES[key][1]}.`);
      }
      next[key] = value;
    }
    this.newJob(next);
    return this.changed();
  }

  get fault() { return this.faultId ? this.kit.faults[this.faultId] : null; }
  /** A machine from a manual sends no readings, so a person says what it does. */
  get asking() { return this.reading.problem === undefined && this.kit !== OXYGEN; }
  /** Nothing looks wrong, but nobody has measured the machine yet. */
  get unmeasured() { return !this.fault && !this.checked; }
  get currentStep() { return this.fault && this.step >= 0 ? this.fault.steps[this.step] : null; }

  startRepair() {
    if (!this.fault) return refuse("Nothing is wrong, so there is nothing to repair.");
    if (this.step >= 0) return refuse("The repair has already started.");
    this.step = 0;
    return this.changed();
  }

  /** Say whether this step could be ticked off now. It changes nothing. */
  checkStep(stepId, answer) {
    const step = this.currentStep;
    if (!step) return refuse("The repair has not started.");
    if (step.id !== stepId) return refuse(`The current step is "${step.text}" Do that one first.`);
    if (step.kind === "stop") return refuse("The guide ends here. A qualified engineer has to take over.");
    if (step.kind === "part" && !this.part) return refuse("There is no part yet. Request one first.");
    if (step.kind === "part" && !this.part.arrived) return refuse("The part has not arrived yet.");
    if (step.kind === "look" && !Object.hasOwn(step.answers, answer ?? "")) return refuse(`Ask the technician what they see. The answer is one of: ${Object.keys(step.answers).join(", ")}.`);
    if (step.kind === "test") return refuse("The technician has to measure and enter the readings on the page.");
    return { ok: true };
  }

  completeStep(stepId, answer) {
    const check = this.checkStep(stepId, answer);
    if (!check.ok) return check;
    const step = this.currentStep;
    if (step.kind === "part") this.job.part = `${PARTS[this.fault.partId].name} from ${this.part.source}, reference ${this.part.reference}`;
    const seen = step.answers?.[answer]; const found = seen?.found ?? step.found;
    if (found) this.job.found.push(found);
    if (seen && "tool" in seen) this.job.tool = seen.tool;
    if (seen?.fault) { this.job.tried.push(this.faultId); this.faultId = seen.fault; } // the machine is already safe, so go straight to that fault's second step
    const next = seen?.goto ?? step.goto ?? (step.id === "make-safe" ? this.job.resume : null);
    if (seen && "resume" in seen) this.job.resume = seen.resume;
    if (step.fault) { this.job.resume = null; this.faultId = step.fault; }
    this.step = seen?.fault || step.fault ? 1 : next ? this.fault.steps.findIndex((s) => s.id === next) : this.step + 1;
    if (this.currentStep?.id === "test-tool" && this.job.tool) this.step += 1; // asked once a job
    return this.changed();
  }

  /** The repair is done, but nobody can measure it yet. */
  get untested() { return this.currentStep?.kind === "test" && this.job.tool === false; }
  toolFound() {
    if (!this.untested) return refuse("Nobody is waiting for a test tool.");
    this.job.tool = true; this.job.found = this.job.found.filter((f) => !/^No working test tool/.test(f));
    return this.changed();
  }

  /**
   * The check after a repair. The same rules judge the measured values, so a repair can fail.
   * The name stays in the repair record on this page. state() never gives it to the agent.
   */
  submitCheck({ name, knobHolds, ...typed }) {
    if (!this.kit.measures.length) return refuse("This guide has no number to test against. An engineer has to test the machine.");
    if (this.currentStep?.kind !== "test" && !this.unmeasured) return refuse("Finish the steps before this one first.");
    if (this.untested) return refuse("Without a working test tool the machine stays out of use.");
    if (typeof name !== "string" || !name.trim() || name.length > 80) return refuse("Enter the name of the person who measured.");
    const measured = {};
    for (const { key, label, from = -1e6, to = 1e6 } of this.kit.measures) {
      const value = typed[key];
      if (!Number.isFinite(value) || value < from || value > to) return refuse(from === -1e6 ? `Enter the ${label.toLowerCase()} as a number.` : `Enter the ${label.toLowerCase()} between ${from} and ${to}.`);
      measured[key] = value;
    }
    if (this.kit.asksKnob && typeof knobHolds !== "boolean") return refuse("Say if the flow knob holds its setting.");
    if (this.faultId) this.job.tried.push(this.faultId);
    this.reset(this.kit.judge(measured, { knobHolds, faultId: this.faultId, resume: this.job.resume }));
    this.job.checks.push({ name: name.trim(), ...measured, passed: this.fault === null, result: this.fault?.name ?? "All readings in range" });
    this.checked = this.fault === null;
    return this.changed();
  }

  recordPart({ partId, source, reference }) {
    if (!this.fault?.partId) return refuse("This repair needs no part.");
    if (partId !== this.fault.partId) return refuse(`This repair needs the ${PARTS[this.fault.partId].name.toLowerCase()}.`);
    if (this.currentStep?.kind !== "part") return refuse("Finish the steps before this one first.");
    if (this.part) return refuse(`A part is already on its way from ${this.part.source}.`);
    // Puffy checks the partner itself. It never relies on a partner, or a model, to follow the rules.
    const partner = PARTNERS.find((p) => p.name === source);
    if (!partner) return refuse("That is not one of Puffy's partners.");
    if (!canSupply(partner, partId)) return refuse(`${source} may not supply this part, because it touches ${PARTS[partId].touches}.`);
    if (!new RegExp(`^${partner.prefix}-[A-Z0-9]{5}$`).test(reference || "")) return refuse("That is not a reference a partner gives.");
    this.part = { source, reference, arrived: false };
    return this.changed();
  }

  partArrived() {
    if (!this.part) return refuse("No part has been requested.");
    if (this.part.arrived) return refuse("The part is already here.");
    this.part.arrived = true;
    return this.changed();
  }

  /** The whole check for returning to use. It changes nothing. */
  checkReturn(expectedVersion) {
    if (this.fault) return refuse(`The machine still has a fault: ${this.fault.name.toLowerCase()}.`);
    if (!this.checked) return refuse("A technician has to measure the machine and enter the readings first.");
    if (this.inService) return refuse("The machine is already back in use.");
    if (expectedVersion !== this.version) return refuse("Something changed since you last looked. Read the state again.");
    return { ok: true };
  }

  returnToUse(expectedVersion) {
    const check = this.checkReturn(expectedVersion);
    if (!check.ok) return check;
    this.inService = true;
    return this.changed();
  }

  state() {
    const { fault, currentStep: step } = this;
    return {
      unit: `${this.kit.unit}, ${this.kit.name.toLowerCase()}${this.kit.guide?.approvedBy ? " (guide made from an added manual)" : " (synthetic demo unit)"}`,
      version: this.version,
      readings: this.kit.readings(this.reading),
      ...(this.asking && { chooseProblem: Object.entries(this.kit.scenarios).map(([, s]) => s.label) }),
      fault: fault && {
        id: this.faultId, name: fault.name, rule: fault.rule, why: fault.why,
        needsEngineer: fault.engineer,
        part: fault.partId && { partId: fault.partId, name: PARTS[fault.partId].name, touchesPatientAir: PARTS[fault.partId].airPath },
      },
      repair: fault && {
        started: this.step >= 0,
        currentStep: step && { stepId: step.id, number: this.step + 1, of: fault.steps.length, text: step.text, kind: step.kind, ...(step.cite && { from: step.cite }), ...(step.notes && { warnings: step.notes.map((n) => n.text) }), ...(step.answers && { answers: Object.fromEntries(Object.entries(step.answers).map(([key, { label }]) => [key, label])) }) },
      },
      testTool: this.job.tool === null ? "not asked yet" : this.job.tool ? "at hand" : "missing, so the machine stays out of use after the repair",
      alreadyChecked: [...this.job.found],
      lastCheck: this.job.checks.length ? { passed: this.job.checks.at(-1).passed, result: this.job.checks.at(-1).result } : null,
      partRequest: this.part && { ...this.part },
      status: this.inService ? "back in use" : this.asking ? "waiting for the technician to choose a problem on the page" : fault ? "out of use" : this.checked ? "check passed, waiting to go back in use" : "no fault found, not measured yet",
    };
  }
}
