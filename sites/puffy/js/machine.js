import { FAULTS, HEALTHY, SCENARIOS, diagnose } from "./rules.js";
import { PARTS } from "./parts.js";
import { PARTNERS } from "./config.js";

const RANGES = { flowSet: [1, 5], flow: [0, 8], pressure: [0, 100], purity: [21, 96], temp: [10, 80] };
const WORDS = { flow: "the air flow", pressure: "the pressure", purity: "the oxygen", temp: "the heat" };
const refuse = (reason) => ({ ok: false, reason });

/** The safety rule: a workshop never supplies a part that touches the patient's air. */
export const canSupply = (partner, partId) => Object.hasOwn(PARTS, partId) && !(PARTS[partId].airPath && partner.kind === "workshop");

/**
 * One repair job on one machine. The page's buttons and the agent call the same methods,
 * so both follow the same rules. Methods refuse by returning {ok: false, reason}.
 */
export class Machine {
  constructor(scenario = "blocked-filter") {
    this.listeners = [];
    this.version = 0;
    this.newJob(SCENARIOS[scenario].reading);
  }

  /** Open a job. It keeps what a repair record needs until the next job starts. */
  newJob(reading) {
    this.reset(reading);
    this.job = { fault: this.fault?.name ?? null, before: { ...reading }, part: null, checks: [] };
  }

  reset(reading) {
    this.reading = { ...reading };
    this.faultId = diagnose(this.reading);
    this.step = -1; // -1: the repair has not started
    this.part = null; // {source, reference, arrived}
    this.checked = this.faultId === null;
    this.inService = false;
  }

  changed() {
    this.version += 1;
    for (const listener of this.listeners) listener(this);
    return { ok: true, ...this.state() };
  }

  loadScenario(id) {
    if (!Object.hasOwn(SCENARIOS, id)) return refuse("There is no such example.");
    this.newJob(SCENARIOS[id].reading);
    return this.changed();
  }

  setReading(values) {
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

  get fault() { return this.faultId ? FAULTS[this.faultId] : null; }
  get currentStep() { return this.fault && this.step >= 0 ? this.fault.steps[this.step] : null; }

  startRepair() {
    if (!this.fault) return refuse("Nothing is wrong, so there is nothing to repair.");
    if (this.step >= 0) return refuse("The repair has already started.");
    this.step = 0;
    return this.changed();
  }

  /** Say whether this step could be ticked off now. It changes nothing. */
  checkStep(stepId) {
    const step = this.currentStep;
    if (!step) return refuse("The repair has not started.");
    if (step.id !== stepId) return refuse(`The current step is "${step.text}" Do that one first.`);
    if (step.kind === "stop") return refuse("The guide ends here. A qualified engineer has to take over.");
    if (step.kind === "part" && !this.part) return refuse("There is no part yet. Request one first.");
    if (step.kind === "part" && !this.part.arrived) return refuse("The part has not arrived yet.");
    if (step.kind === "test") return refuse("The technician has to measure and enter the readings on the page.");
    return { ok: true };
  }

  completeStep(stepId) {
    const check = this.checkStep(stepId);
    if (!check.ok) return check;
    const step = this.currentStep;
    if (step.kind === "part") this.job.part = `${PARTS[this.fault.partId].name} from ${this.part.source}, reference ${this.part.reference}`;
    this.step += 1;
    return this.changed();
  }

  /**
   * The check after a repair. The same rules judge the measured values, so a repair can fail.
   * The name stays in the repair record on this page. state() never gives it to the agent.
   */
  submitCheck({ name, flow, pressure, purity, temp, knobHolds }) {
    if (this.currentStep?.kind !== "test") return refuse("Finish the steps before this one first.");
    if (typeof name !== "string" || !name.trim() || name.length > 80) return refuse("Enter the name of the person who measured.");
    const measured = { flow, pressure, purity, temp };
    for (const [key, value] of Object.entries(measured)) {
      if (!Number.isFinite(value) || value < RANGES[key][0] || value > RANGES[key][1]) return refuse(`Enter ${WORDS[key]} between ${RANGES[key][0]} and ${RANGES[key][1]}.`);
    }
    this.reset({ ...HEALTHY, ...measured, knobHolds: knobHolds === true });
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
    if (!canSupply(partner, partId)) return refuse(`${source} may not supply this part, because it touches the air a patient breathes.`);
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
    if (this.fault) return refuse(`Puffy still has a fault: ${this.fault.name.toLowerCase()}.`);
    if (!this.checked) return refuse("Check the readings again first.");
    if (this.inService) return refuse("Puffy is already back in use.");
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
      unit: "OC-04, oxygen concentrator (synthetic demo unit)",
      version: this.version,
      readings: {
        power: this.reading.power ? "on" : "off",
        flow: `${this.reading.flow} L/min of ${this.reading.flowSet} set`,
        pressure: `${this.reading.pressure} kPa`,
        oxygen: `${this.reading.purity}%`,
        temperature: `${this.reading.temp} °C`,
        flowKnob: this.reading.knobHolds ? "holds its setting" : "slips",
      },
      fault: fault && {
        id: this.faultId, name: fault.name, rule: fault.rule, why: fault.why,
        needsEngineer: fault.engineer,
        part: fault.partId && { partId: fault.partId, name: PARTS[fault.partId].name, touchesPatientAir: PARTS[fault.partId].airPath },
      },
      repair: fault && {
        started: this.step >= 0,
        currentStep: step && { stepId: step.id, number: this.step + 1, of: fault.steps.length, text: step.text, kind: step.kind },
      },
      lastCheck: this.job.checks.length ? { passed: this.job.checks.at(-1).passed, result: this.job.checks.at(-1).result } : null,
      partRequest: this.part && { ...this.part },
      status: this.inService ? "back in use" : fault ? "out of use" : "fixed, waiting to go back in use",
    };
  }
}
