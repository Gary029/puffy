// Fault rules. Plain code decides what is wrong; the AI model only explains it.
// Pressure and oxygen limits follow one published 5 L/min concentrator service manual
// (docs/REAL-MACHINE.md), and so does the order of the checks. The heat and flow limits are demo values. Never use them on a real unit.
import { HAS_TOOL } from "./guide.js";

export const LIMITS = {
  flowShare: 0.8, // flow below 80% of the setting is low
  flowOver: 1.2, // flow above 120% of the setting is too much
  pressureLow: 31, // kPa at the outlet: 34.5, give or take 3.45
  pressureHigh: 38, // kPa
  tempHigh: 45, // degrees C
  purityLow: 85, // percent oxygen
};

export const HEALTHY = {
  power: true, flowSet: 5, flow: 5, pressure: 34, purity: 94, temp: 34, knobHolds: true,
};

// Ready-made readings for the demo. Visitors can also set every value themselves.
export const SCENARIOS = {
  "blocked-filter": { label: "Weak air", reading: { ...HEALTHY, flow: 2.1, pressure: 17, temp: 49, purity: 88 } },
  "broken-knob": { label: "Loose knob", reading: { ...HEALTHY, knobHolds: false } },
  "kinked-tube": { label: "Bent tube", reading: { ...HEALTHY, flow: 1.6, pressure: 35 } },
  "low-oxygen": { label: "Low oxygen", reading: { ...HEALTHY, purity: 72 } },
};

const SAFE = { id: "make-safe", kind: "do", text: "Take the machine off the patient, unplug it and hang a \"do not use\" tag on it." };
const SAFE_NOW = { ...SAFE, text: "Move the patient to another oxygen source, then unplug the machine and hang a \"do not use\" tag on it." };
const TEST = { id: "check-again", kind: "test", text: "Run the machine for 30 minutes at 5 L/min, then measure at the outlet." };
const STRAIGHTEN = { id: "straighten", kind: "do", text: "Follow the tube from end to end. Straighten any bend and empty any water.", found: "The tube has no bends or water in it" };
const FIT = { id: "fit-part", kind: "do", text: "Push the new filter into its rubber seat and put the panel back.", found: "A new inlet filter is in" };
const NEW_FILTER = { id: "get-part", kind: "part", text: "Pull the old filter out and get a new one. Never run the machine without one." };
/** A step that asks what the technician sees. The answer decides where the guide goes next: a later step, or another fault. */
const LOOK = (clean) => ({ id: "look-filter", kind: "look", text: "Take the filter panel off the back. How does the inlet filter look?", answers: {
  dirty: { label: "It is dirty", found: "The inlet filter was dirty" }, clean: { label: "It looks clean", found: "The inlet filter is clean", ...clean } } });
const TOOL = { id: "test-tool", kind: "look", text: "Do you have a working oxygen analyser and pressure gauge?", answers: HAS_TOOL };
const HAND_OVER = [SAFE_NOW, { id: "call-engineer", kind: "stop", text: "Hand it to someone trained to open this model. This part is not one to do from a guide." }];

export const FAULTS = {
  "no-power": {
    name: "No power", headline: "The machine has no power.", shows: "compressor", partId: null, engineer: true, steps: HAND_OVER,
    rule: "The machine is not getting power.",
    why: "The inside carries mains voltage, so an engineer has to open it.",
  },
  // The order follows the manual's list for low oxygen: first everything a technician can check without removing the cabinet.
  "low-oxygen": {
    name: "Low oxygen", headline: "Air comes out, but not enough oxygen.", shows: "filter", label: "Check the filters first", partId: "inlet-filter", engineer: false,
    rule: `Oxygen is below ${LIMITS.purityLow}% while the air still flows.`,
    why: "The machine sounds and feels normal, so this fault is easy to miss. Start with the checks that need no tools.",
    steps: [
      SAFE_NOW, TOOL,
      { id: "flow-setting", kind: "do", text: "Look at the flow meter. If it is above 5 L/min, turn it back to 5.", found: "The flow is not set above 5 L/min" },
      { id: "wash-filter", kind: "do", text: "Take the cabinet filter off the back. Wash it in warm soapy water, rinse it, dry it fully and put it back.", found: "The cabinet filter is washed" },
      LOOK({ goto: "straighten" }), NEW_FILTER, FIT, STRAIGHTEN, TEST,
    ],
  },
  "oxygen-inside": {
    name: "Cause inside the machine", headline: "The cause is inside the machine.", shows: "sieves", label: "Pump, leaks, fan or sieve beds", partId: null, engineer: true, steps: HAND_OVER,
    rule: `Oxygen is still below ${LIMITS.purityLow}% after every outside check.`,
    why: "What is left is the pump, a leak, the fan, the sieve beds or the circuit board. Someone trained on this model has to open it.",
  },
  "kinked-tube": {
    name: "Bent or blocked tube", headline: "The air tube is bent or blocked.", shows: "tube", partId: null, engineer: false,
    rule: "Flow is low, but pressure, heat and oxygen are normal.",
    why: "The machine makes oxygen at the right pressure, but something after the outlet stops it from flowing.",
    steps: [SAFE, TOOL, STRAIGHTEN, TEST],
  },
  "blocked-filter": {
    name: "Blocked inlet filter", headline: "The filter looks blocked.", shows: "filter", partId: "inlet-filter", engineer: false,
    rule: `Flow is low and pressure is below ${LIMITS.pressureLow} kPa. A dirty inlet filter is the first thing to check.`,
    why: "Dust gets stuck in it, so very little air comes through.",
    steps: [SAFE, TOOL, LOOK({ fault: "possible-leak" }), NEW_FILTER, FIT, TEST],
  },
  "possible-leak": {
    name: "Possible leak", headline: "The machine may be leaking air.", shows: "outlet", partId: null, engineer: true, steps: HAND_OVER,
    rule: `Flow is low and pressure is below ${LIMITS.pressureLow} kPa, but the inlet filter is clean or new.`,
    why: "Air seems to escape before it reaches the tube. The joints are behind the control panel, so an engineer has to run a leak test.",
  },
  "broken-knob": {
    name: "Broken flow knob", headline: "The flow knob is broken.", shows: "knob", partId: "flow-knob", engineer: false,
    rule: "The flow knob does not hold its setting.",
    why: "The plastic inside the knob has cracked, so it slips and nobody can trust the number it points at.",
    steps: [
      SAFE, TOOL,
      { id: "remove-knob", kind: "do", text: "Pull the broken knob straight off its post." },
      { id: "get-part", kind: "part", text: "Get a new flow knob." },
      { id: "fit-part", kind: "do", text: "Push the new knob onto the post until it clicks." },
      TEST,
    ],
  },
  "unknown": {
    name: "Not sure", headline: "Puffy isn't sure what's wrong.", shows: null, partId: null, engineer: true, steps: HAND_OVER,
    rule: "Something is out of range, and no rule explains it.",
    why: "Puffy does not guess. An engineer should look at it.",
  },
};

/**
 * Find the fault for a reading. The first matching rule wins.
 * A repair that was done and did not help is never suggested twice: the next cause takes its place.
 *
 * :param r: The reading, with every field of HEALTHY.
 * :param tried: The faults whose repair is already finished on this job.
 * :return: A key of FAULTS, or null when nothing is wrong.
 */
export function diagnose(r, tried = []) {
  if (!r.power) return "no-power";
  const lowFlow = r.flow < r.flowSet * LIMITS.flowShare;
  const hot = r.temp > LIMITS.tempHigh;
  const highFlow = r.flow > r.flowSet * LIMITS.flowOver;
  const lowPressure = r.pressure < LIMITS.pressureLow;
  const highPressure = r.pressure > LIMITS.pressureHigh;
  if (lowFlow && lowPressure) return tried.includes("blocked-filter") ? "possible-leak" : "blocked-filter";
  if (r.purity < LIMITS.purityLow) return lowFlow || highFlow || hot || lowPressure || highPressure ? "unknown" : tried.includes("low-oxygen") ? "oxygen-inside" : "low-oxygen";
  if (lowFlow && !hot && !highPressure && !tried.includes("kinked-tube")) return "kinked-tube";
  if (lowFlow || highFlow || hot || lowPressure || highPressure) return "unknown";
  if (!r.knobHolds) return "broken-knob";
  return null;
}

const RANGES = { flow: [0, 8], pressure: [0, 100], purity: [21, 96], temp: [10, 80] };
/** The oxygen machine, in the form Machine and the page work with. guide.js makes the same form from a manual. */
export const OXYGEN = {
  id: "oxygen", name: "Oxygen concentrator", unit: "OC-04", faults: FAULTS, scenarios: SCENARIOS, start: SCENARIOS["blocked-filter"].reading, diagnose,
  measures: [["purity", "Oxygen", "%"], ["flow", "Air flow", "L/min"], ["pressure", "Pressure", "kPa"], ["temp", "Heat", "°C"]].map(([key, label, unit]) => ({ key, label, unit, from: RANGES[key][0], to: RANGES[key][1] })),
  asksKnob: true, // after every repair: a knob nobody looked at must not count as a good one
  judge: (values, { knobHolds }) => ({ ...HEALTHY, ...values, knobHolds: knobHolds === true }),
  readings: (r) => ({ power: r.power ? "on" : "off", flow: `${r.flow} L/min of ${r.flowSet} set`, pressure: `${r.pressure} kPa`, oxygen: `${r.purity}%`, temperature: `${r.temp} °C`, flowKnob: r.knobHolds ? "holds its setting" : "slips" }),
  rows: (r) => [
    { name: "Air flow", value: `${r.flow} L/min`, bad: r.flow < r.flowSet * LIMITS.flowShare || r.flow > r.flowSet * LIMITS.flowOver, but: `set to ${r.flowSet}` },
    { name: "Pressure", value: `${r.pressure} kPa`, bad: r.pressure < LIMITS.pressureLow || r.pressure > LIMITS.pressureHigh, normal: `${LIMITS.pressureLow} to ${LIMITS.pressureHigh}` },
    { name: "Oxygen", value: `${r.purity}%`, bad: r.purity < LIMITS.purityLow, normal: `${LIMITS.purityLow} or more` },
    { name: "Heat", value: `${r.temp} °C`, bad: r.temp > LIMITS.tempHigh, normal: `${LIMITS.tempHigh} or less` },
  ],
  line: (r) => `${r.purity}% oxygen, ${r.flow} L/min, ${r.pressure} kPa, ${r.temp} °C`,
  hint: "Use an oxygen analyser. A machine can blow normally and still give too little oxygen.",
  demos: [["A good repair", HEALTHY], ["Air, but low oxygen", { ...HEALTHY, purity: 72 }]], healthy: "Every reading is in range, and the knob holds its setting.",
};
