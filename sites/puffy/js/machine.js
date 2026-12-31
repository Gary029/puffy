import { HEALTHY, OXYGEN } from "./rules.js";
import { PARTS } from "./parts.js";
import { PARTNERS } from "./config.js";

const RANGES = { flowSet: [1, 5], flow: [0, 8], pressure: [0, 100], purity: [21, 96], temp: [10, 80] };
const refuse = (reason) => ({ ok: false, reason });
export const OWN = "our own stores";
const plain = (o) => o !== null && typeof o === "object" && !Array.isArray(o);

/** The day so many days from now, as 2027-01-30, on this computer's own calendar. */
const dayText = (days) => { const d = new Date(); d.setDate(d.getDate() + days); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-"); };

/** The safety rule: a workshop never supplies a part that touches the patient's air. */
export const canSupply = (partner, partId) => Object.hasOwn(PARTS, partId) && !(PARTS[partId].airPath && partner.kind === "workshop");

/**
 * One repair job on one machine. The page's buttons and the agent call the same methods,
 * so both follow the same rules. Methods refuse by returning {ok: false, reason}.
 */
export class Machine {
  /** :param scenario: An example of the kit. Any other word starts with the question what the technician sees. */
  constructor(scenario = "blocked-filter", kit = OXYGEN) {
    this.listeners = [];
    this.version = 0;
    this.kit = kit; this.unit = kit.unit;
    this.newJob(kit.scenarios[scenario]?.reading ?? kit.start);
  }

  /** Stand beside another machine. The kit holds its rules, steps and readings. */
  use(kit, unit = kit.unit) {
    this.kit = kit; this.unit = unit;
    this.newJob(kit.start);
    return this.changed();
  }

  /** The key this machine is saved under. Several machines of one hospital can share a guide. */
  get place() { return this.unit === this.kit.unit ? this.kit.id : `${this.kit.id}|${this.unit}`; }
  /** Example numbers stand in for a real machine that nobody has measured. They must never look like its readings. */
  get borrowed() { return this.unit !== this.kit.unit && !this.reading.measured; }

  /** Somebody measured this machine during this job. Before that, its numbers only show what the chosen fault looks like. */
  get measured() { return this.job.checks.length > 0; }
  /** What each reading must be to pass the check after a repair. */
  get mustPass() { return this.kit.rows({ ...this.reading, seen: undefined, stopped: false, measured: true }).map(({ name, normal, limit = normal }) => ({ name, limit })); }

  /** Open a job. It keeps what a repair record needs until the next job starts. */
  newJob(reading) {
    this.job = { id: crypto.randomUUID(), at: Date.now(), fault: null, before: { ...reading }, parts: [], trail: [], checks: [], tried: [], found: [], resume: null, tool: null };
    this.reset(reading);
    this.job.fault = this.fault?.name ?? null;
  }

  reset(reading) {
    this.reading = { ...reading };
    this.faultId = this.kit.diagnose(this.reading, this.job.tried);
    this.step = -1; // -1: the repair has not started
    this.done = 0; // steps finished. Some answers skip steps, so this is not the same as `step`
    this.part = null; // {source, reference, arrived, ready, terms}
    this.checked = false; // only a measured check passes a machine, never the sliders
    this.inService = false;
  }

  changed() {
    if (this.fault && this.job.trail.at(-1) !== this.fault.name) this.job.trail.push(this.fault.name); // every fault of this job, in order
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
    const next = { ...HEALTHY, ...this.reading }; delete next.seen; delete next.stopped; delete next.measured;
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
  /** Nobody has said yet what the machine does. */
  get asking() { return this.kit === OXYGEN ? this.reading.seen === false : this.reading.problem === undefined; }
  /** An alarm, or a technician who is not sure: the readings come first. */
  measureFirst() {
    if (this.kit !== OXYGEN) return refuse("Choose what this machine does instead.");
    this.newJob({ ...HEALTHY, seen: "alarm" }); return this.changed();
  }
  /** Nothing looks wrong, but nobody has measured the machine yet. */
  get unmeasured() { return !this.fault && !this.checked && !(this.asking && this.kit !== OXYGEN); }
  /** "Step 3 of 8": what is done, plus what is left on the way the technician is going. */
  get count() {
    const { steps } = this.fault; let left = 0;
    for (let i = this.step; i >= 0 && i < steps.length && left < steps.length; left += 1) i = steps[i].goto ? steps.findIndex((s) => s.id === steps[i].goto) : i + 1;
    return { number: this.done + 1, of: this.done + left };
  }
  get currentStep() { return this.fault && this.step >= 0 ? this.fault.steps[this.step] : null; }

  startRepair() {
    if (!this.fault) return refuse("Nothing is wrong, so there is nothing to repair.");
    if (this.step >= 0) return refuse("The repair has already started.");
    this.step = 0; this.done = 0;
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
    if (step.kind === "part") this.job.parts.push({ name: PARTS[this.fault.partId].name, number: PARTS[this.fault.partId].number, ...this.part });
    const seen = step.answers?.[answer]; const found = seen?.found ?? step.found;
    if (found) this.job.found.push(found);
    if (seen && "tool" in seen) this.job.tool = seen.tool;
    if (seen?.fault) { this.job.tried.push(this.faultId); this.faultId = seen.fault; } // the machine is already safe, so go straight to that fault's second step
    this.job.again = Boolean(seen?.again); // the way to this check skipped the real repair
    const next = seen?.goto ?? step.goto ?? (step.id === "make-safe" ? this.job.resume : null);
    if (seen && "resume" in seen) this.job.resume = seen.resume;
    if (step.fault) { this.job.resume = null; this.faultId = step.fault; }
    this.done += 1;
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
  submitCheck({ name, knobHolds, demo = false, ...typed }) {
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
    if (this.faultId && !this.job.again) this.job.tried.push(this.faultId);
    const first = !this.job.fault && !this.job.checks.length; // nobody had measured before, so there was no earlier reading
    this.reset(this.kit.judge(measured, { knobHolds, faultId: this.faultId, resume: this.job.resume }));
    if (first) { this.job.measured = true; this.job.before = { ...this.reading }; this.job.fault = this.fault?.name ?? null; }
    this.job.checks.push({ at: Date.now(), name: name.trim(), demo: demo === true, ...measured, ...(this.kit.asksKnob && { knobHolds }), passed: this.fault === null, result: this.fault?.name ?? "All readings in range" });
    this.checked = this.fault === null;
    return this.changed();
  }

  /** Whether this partner may be asked for the part now. It changes nothing. */
  checkPart(partId, source) {
    if (!this.fault?.partId) return refuse("This repair needs no part.");
    if (partId !== this.fault.partId) return refuse(`This repair needs the ${PARTS[this.fault.partId].name.toLowerCase()}.`);
    if (this.currentStep?.kind !== "part") return refuse("Finish the steps before this one first.");
    if (this.part) return refuse(`A part is already on its way from ${this.part.source}.`);
    // Puffy checks the partner itself. It never relies on a partner, or a model, to follow the rules.
    const partner = PARTNERS.find((p) => p.name === source);
    if (!partner) return refuse("That is not one of Puffy's partners.");
    return canSupply(partner, partId) ? { ok: true } : refuse(`${source} may not supply this part, because it touches ${PARTS[partId].touches}.`);
  }

  recordPart({ partId, source, reference, ready, terms, total, returnDays }) {
    const check = this.checkPart(partId, source); if (!check.ok) return check;
    const partner = PARTNERS.find((p) => p.name === source);
    if (!new RegExp(`^${partner.prefix}-[A-Z0-9]{5}$`).test(reference || "")) return refuse("That is not a reference a partner gives.");
    this.part = { source, reference, arrived: false, ...(ready && { ready }), ...(total && { total }), ...(terms && { terms }), ...(returnDays && { due: dayText(returnDays) }) };
    return this.changed();
  }

  /** The technician already has a new one, so nobody has to be asked. */
  ownPart() {
    if (this.currentStep?.kind !== "part") return refuse("Finish the steps before this one first.");
    if (this.part) return refuse(`A part is already on its way from ${this.part.source}.`);
    this.part = { source: OWN, reference: null, arrived: true };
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

  /** :param by: Who decided it, for the record on this page. */
  returnToUse(expectedVersion, by = "") {
    const check = this.checkReturn(expectedVersion);
    if (!check.ok) return check;
    this.inService = true; this.job.back = { at: Date.now(), by: String(by).trim().slice(0, 80) };
    return this.changed();
  }

  /** Everything needed to go on after the page was closed. */
  snapshot() {
    const { reading, faultId, step, done, part, inService, job } = this;
    return structuredClone({ kit: this.kit.id, unit: this.unit, reading, faultId, step, done, part, inService, job });
  }

  /** Go on with a saved job. What does not fit the rules is refused, so a damaged save can never pass a machine. */
  restore(saved) {
    try {
      const { reading, faultId, step, done, part, inService, job } = structuredClone(saved); const fault = faultId === null ? null : Object.hasOwn(this.kit.faults, faultId) && this.kit.faults[faultId];
      if (plain(job)) { job.parts = Array.isArray(job.parts) ? job.parts.filter(plain) : plain(job.part) ? [job.part] : []; job.trail = Array.isArray(job.trail) ? job.trail.filter((t) => typeof t === "string") : []; }
      const sound = saved.kit === this.kit.id && (saved.unit ?? this.kit.unit) === this.unit && fault !== false && plain(reading) && plain(job) && [job.checks, job.tried, job.found].every(Array.isArray) && typeof job.id === "string" && Number.isFinite(job.at) && plain(job.before)
        && Number.isInteger(step) && step >= -1 && step < (fault?.steps.length ?? 0) && Number.isInteger(done) && done >= 0 && (this.kit !== OXYGEN || Object.entries(HEALTHY).every(([k, v]) => typeof reading[k] === typeof v))
        && job.checks.every((c) => plain(c) && typeof c.name === "string" && this.kit.measures.every(({ key }) => Number.isFinite(c[key])))
        && (part === null || (part.source === OWN ? part.arrived === true : PARTNERS.some((p) => p.name === part.source && fault?.partId && canSupply(p, fault.partId) && new RegExp(`^${p.prefix}-[A-Z0-9]{5}$`).test(part.reference))));
      if (!sound) return refuse("This saved job does not fit the machine.");
      // A machine is only good if its last measured values still pass today's rules.
      const last = job.checks.at(-1); const good = (r) => this.kit.diagnose(r, []) === null; // also the power and the knob, which are not measured values
      const checked = !fault && Boolean(last?.passed) && this.kit.measures.length > 0 && good(reading) && good(this.kit.judge(last, last)) && this.kit.rows(reading).every((r) => !r.bad && !r.unknown) && this.kit.rows({ ...reading, ...last }).every((r) => !r.bad);
      Object.assign(this, { reading, faultId, step, done, part, job, checked, inService: checked && inService === true });
      return this.changed();
    } catch { return refuse("This saved job is damaged."); }
  }

  state() {
    const { fault, currentStep: step } = this; const known = !this.asking && !this.reading.seen && !this.borrowed; const { measured } = this; const rows = known ? this.kit.rows(this.reading) : [];
    return {
      unit: `${this.unit}, ${this.kit.name.toLowerCase()}${this.kit.guide?.approvedBy ? " (guide made from an added manual)" : this.unit === this.kit.unit ? " (synthetic demo unit)" : ""}`,
      version: this.version,
      readings: known && measured ? this.kit.readings(this.reading) : "Nobody has measured the machine yet.",
      ...(known && !measured && fault && rows.some((r) => !r.unknown) && { exampleReadings: { note: "Made up. They only show what this fault looks like. They are not this machine's readings now, and not its last readings.", ...this.kit.readings(this.reading) } }),
      mustPass: { note: `What each measured reading must be before the machine may go back in use. Compare the technician's own numbers with this.${this.kit === OXYGEN ? " Oxygen is stricter here than in limits, on purpose: 85% finds a fault, and 87% passes a repair. That is no contradiction." : ""}`, ...Object.fromEntries(this.mustPass.map(({ name, limit }) => [name, limit])) },
      // Each reading with its limit, so nobody has to know, or guess, what is normal.
      ...(known && { limits: rows.map(({ name, value, normal, limit = normal, bad, unknown }) => ({ reading: name, now: unknown || !measured ? "not measured" : value, normal: limit, ...(!unknown && measured && { inRange: !bad }) })) }),
      ...(this.asking && { chooseProblem: Object.entries(this.kit.scenarios).map(([, s]) => s.see ?? s.label) }),
      fault: fault && {
        id: this.faultId, name: fault.name, foundFrom: measured ? "measured readings" : "what the technician chose on the page, not a measurement", rule: fault.rule, why: fault.why,
        needsEngineer: fault.engineer,
        part: fault.partId && { partId: fault.partId, name: PARTS[fault.partId].name, touchesPatientAir: PARTS[fault.partId].airPath },
      },
      repair: fault && {
        started: this.step >= 0,
        currentStep: step && { stepId: step.id, ...this.count, text: step.text, kind: step.kind, ...(step.cite && { from: step.cite }), ...(step.notes && { warnings: step.notes.map((n) => n.text) }), ...(step.answers && { answers: Object.fromEntries(Object.entries(step.answers).map(([key, { label }]) => [key, label])) }) },
      },
      testTool: this.job.tool === null ? "not asked yet" : this.job.tool ? "at hand" : "missing, so the machine stays out of use after the repair",
      alreadyChecked: [...this.job.found],
      newParts: this.job.parts.map(({ name, number, source, due }) => ({ name, number, from: source, ...(due && { borrowed: true, giveBackBy: due }) })),
      ...(!fault && this.checked && { repairDone: `${this.job.parts.length ? `The new ${this.job.parts.map((p) => p.name.toLowerCase()).join(" and ")} is fitted. ` : ""}The last check passed. No repair step is left, so give none.` }),
      lastCheck: this.job.checks.length ? { passed: this.job.checks.at(-1).passed, result: this.job.checks.at(-1).result, ...(this.job.checks.at(-1).demo && { demo: "Demo readings. Nobody really measured." }) } : null,
      partRequest: this.part && (({ terms, ...known }) => ({ ...known, ...(terms && { terms: "The page shows them. They are the partner's own words." }) }))(this.part),
      status: this.inService ? "back in use" : this.asking ? "waiting for the technician to choose a problem on the page" : fault ? "out of use" : this.checked ? "check passed, waiting to go back in use" : "no fault found, not measured yet",
    };
  }
}
