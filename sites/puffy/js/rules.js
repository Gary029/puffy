// Fault rules. Plain code decides what is wrong; the AI model only explains it.
// Pressure and oxygen limits follow one published 5 L/min concentrator service manual
// (docs/REAL-MACHINE.md). The heat and flow limits are demo values. Never use them on a real unit.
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
  "possible-leak": { label: "Leak", reading: { ...HEALTHY, flow: 3.2, pressure: 22 } },
  "kinked-tube": { label: "Bent tube", reading: { ...HEALTHY, flow: 1.6, pressure: 35 } },
  "low-oxygen": { label: "Low oxygen", reading: { ...HEALTHY, purity: 72 } },
};

const SAFE = { id: "make-safe", kind: "do", text: "Take Puffy off the patient, unplug it and hang a \"do not use\" tag on it." };
const TEST = { id: "check-again", kind: "test", text: "Run Puffy for 30 minutes at 5 L/min, then measure at the outlet." };
const HAND_OVER = [
  { ...SAFE, text: "Move the patient to another oxygen source, then unplug Puffy and hang a \"do not use\" tag on it." },
  { id: "call-engineer", kind: "stop", text: "Call a qualified engineer. This repair is not one to do from a guide." },
];

export const FAULTS = {
  "no-power": {
    name: "No power", headline: "Puffy has no power.", shows: "compressor", partId: null, engineer: true, steps: HAND_OVER,
    rule: "Puffy is not getting power.",
    why: "The inside carries mains voltage, so an engineer has to open it.",
  },
  "low-oxygen": {
    name: "Low oxygen", headline: "Puffy blows air, but not enough oxygen.", shows: "sieves", partId: null, engineer: true, steps: HAND_OVER,
    rule: `Oxygen is below ${LIMITS.purityLow}% while the air still flows.`,
    why: "Puffy sounds and feels normal, so this fault is easy to miss. Worn sieve beds are one cause. A leak, the pump or the electronics can cause it too.",
  },
  "kinked-tube": {
    name: "Bent or blocked tube", headline: "Puffy's tube is bent or blocked.", shows: "tube", partId: null, engineer: false,
    rule: "Flow is low, but pressure, heat and oxygen are normal.",
    why: "Puffy makes oxygen at the right pressure, but something after the outlet stops it from flowing.",
    steps: [
      SAFE,
      { id: "straighten", kind: "do", text: "Follow the tube from end to end. Straighten any bend and empty any water." },
      TEST,
    ],
  },
  "blocked-filter": {
    name: "Blocked inlet filter", headline: "Puffy can't breathe in.", shows: "filter", partId: "inlet-filter", engineer: false,
    rule: `Flow is low, pressure is below ${LIMITS.pressureLow} kPa and Puffy is hotter than ${LIMITS.tempHigh} °C.`,
    why: "Dust has clogged the filter. Puffy cannot breathe in, so little air comes out and the pump overheats.",
    steps: [
      SAFE,
      { id: "open-cover", kind: "do", text: "Take the filter panel off Puffy's back and pull the old filter out." },
      { id: "get-part", kind: "part", text: "Get a new inlet filter. Never run Puffy without one." },
      { id: "fit-part", kind: "do", text: "Push the new filter into its rubber seat and put the panel back." },
      TEST,
    ],
  },
  "possible-leak": {
    name: "Possible leak", headline: "Puffy may be leaking air.", shows: "outlet", partId: null, engineer: true, steps: HAND_OVER,
    rule: `Flow is low, pressure is below ${LIMITS.pressureLow} kPa and the temperature is normal.`,
    why: "Air seems to escape before it reaches the tube. The joints are behind the control panel, so an engineer has to run a leak test.",
  },
  "broken-knob": {
    name: "Broken flow knob", headline: "Puffy's knob is broken.", shows: "knob", partId: "flow-knob", engineer: false,
    rule: "The flow knob does not hold its setting.",
    why: "The plastic inside the knob has cracked, so it slips and nobody can trust the number it points at.",
    steps: [
      SAFE,
      { id: "remove-knob", kind: "do", text: "Pull the broken knob straight off its post." },
      { id: "get-part", kind: "part", text: "Get a new flow knob." },
      { id: "fit-part", kind: "do", text: "Push the new knob onto the post until it clicks." },
      TEST,
    ],
  },
  "unknown": {
    name: "Not sure", headline: "Puffy isn't sure what's wrong.", shows: null, partId: null, engineer: true, steps: HAND_OVER,
    rule: "Something is out of range, but no rule matches.",
    why: "Puffy does not guess. An engineer should look at it.",
  },
};

/**
 * Find the fault for a reading. The first matching rule wins, most dangerous first.
 *
 * :param r: The reading, with every field of HEALTHY.
 * :return: A key of FAULTS, or null when nothing is wrong.
 */
export function diagnose(r) {
  if (!r.power) return "no-power";
  const lowFlow = r.flow < r.flowSet * LIMITS.flowShare;
  const hot = r.temp > LIMITS.tempHigh;
  const highFlow = r.flow > r.flowSet * LIMITS.flowOver;
  const lowPressure = r.pressure < LIMITS.pressureLow;
  const highPressure = r.pressure > LIMITS.pressureHigh;
  if (r.purity < LIMITS.purityLow) return lowFlow || highFlow || hot ? "unknown" : "low-oxygen";
  if (lowFlow && lowPressure) return hot ? "blocked-filter" : "possible-leak";
  if (lowFlow && !hot && !highPressure) return "kinked-tube";
  if (lowFlow || highFlow || hot || lowPressure || highPressure) return "unknown";
  if (!r.knobHolds) return "broken-knob";
  return null;
}
