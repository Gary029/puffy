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
  purityLow: 85, // percent oxygen. Below this the real machine warns
  purityGood: 87, // percent oxygen. What a measured machine must reach
};

export const HEALTHY = {
  power: true, flowSet: 5, flow: 5, pressure: 34, purity: 94, temp: 34, knobHolds: true,
};

/** What a technician can see before measuring anything. `see` is the button on the first screen, `label` the short name in the list of examples. */
export const SCENARIOS = {
  "no-power": { label: "No power", see: "It does not turn on", reading: { ...HEALTHY, power: false, flow: 0, pressure: 0, purity: 21, temp: 22 } },
  "blocked-filter": { label: "Weak air", see: "The air is weak", reading: { ...HEALTHY, flow: 2.1, pressure: 17, temp: 49, purity: 88 } },
  "low-oxygen": { label: "Low oxygen", see: "The oxygen is too low", reading: { ...HEALTHY, purity: 72 } },
  "red-alarm": { label: "Red light", alarm: true, see: "A red light, and the alarm does not stop", reading: { ...HEALTHY, flow: 0, pressure: 0, purity: 21, stopped: true } },
  "too-hot": { label: "Too hot", see: "It gets hot", reading: { ...HEALTHY, temp: 52 } },
  "broken-knob": { label: "Loose knob", see: "The flow knob slips", reading: { ...HEALTHY, knobHolds: false } },
  "kinked-tube": { label: "Bent tube", see: "The tube is bent", reading: { ...HEALTHY, flow: 1.6, pressure: 35 } },
};

const CITE = (page) => `Follows page ${page} of a real service manual.`;
// The patient always comes first: another oxygen source, and only then the machine.
const SAFE = { id: "make-safe", kind: "do", text: "Move the patient to another oxygen source. Then switch the machine off, unplug it and hang a \"do not use\" tag on it." };
const SAFE_RUNNING = { ...SAFE, text: "Move the patient to another oxygen source and hang a \"do not use\" tag on the machine. Leave it running for the next check." };
const TEST = { id: "check-again", kind: "test", text: "Plug the machine straight into a wall socket. Run it for 30 minutes at 5 L/min, then measure at the outlet. Measure the heat on the case, beside the air vent.", cite: CITE(19) };
const OFF = { id: "switch-off", kind: "do", text: "Switch the machine off and unplug it now. Do not plug it in again.", cite: CITE(23), found: "It is switched off and unplugged" };
const NO_CORD = { id: "wall-socket", kind: "do", text: "Look at how the machine was plugged in. Leave out any extension cord: the voltage drops in it, and the pump gets weak.", cite: CITE(19), found: "No extension cord is used" };
const CORD = { id: "wall-socket", kind: "look", text: "Was it on an extension cord? If so, plug it straight into the wall, switch it on and feel the air. Then unplug it again.", cite: CITE(18), answers: {
  none: { label: "No cord was used", found: "No extension cord is used" }, weak: { label: "There was one. Still weak", found: "The air is also weak without the extension cord" }, strong: { label: "There was one. Now it is strong", found: "It was weak on an extension cord and strong on a wall socket", goto: "check-again", again: true } } };
const WASH = { id: "wash-filter", kind: "do", text: "Take the cabinet filter off the back. Wash it in warm soapy water, rinse it, dry it fully and put it back.", cite: CITE(24), found: "The cabinet filter is washed" };
const STRAIGHTEN = { id: "straighten", kind: "do", text: "Follow the tube from end to end. Straighten any bend and empty any water.", cite: CITE(20), found: "The tube has no bends or water in it" };
const FIT = { id: "fit-part", kind: "do", text: "Push the new filter into its rubber seat and put the panel back.", cite: CITE(26), found: "A new inlet filter is in" };
const NEW_FILTER = { id: "get-part", kind: "part", text: "Pull the old filter out and get a new one. Never run the machine without one.", cite: CITE(26) };
/** A step that asks what the technician sees. The answer decides where the guide goes next: a later step, or another fault. */
const LOOK = (clean) => ({ id: "look-filter", kind: "look", text: "Take the filter panel off the back. How does the inlet filter look?", cite: CITE(26), answers: {
  dirty: { label: "It is dirty", found: "The inlet filter was dirty" }, clean: { label: "It looks clean", found: "The inlet filter is clean", ...clean } } });
// A clean filter is not the end: the tube, the knob and one more try come before an engineer. All are outside the case. Tube before knob is our own order.
const LOOK_TUBE = { id: "look-tube", kind: "look", shows: "tube", label: "Air tube", text: "Follow the air tube from end to end. Is it bent, or is there water in it?", cite: CITE(20), answers: {
  clear: { label: "No, it is clear", found: "The tube has no bends or water in it" }, bent: { label: "Yes. I fixed it", found: "The tube was bent or had water in it, and that is fixed" } } };
const LOOK_KNOB = { id: "look-knob", kind: "look", shows: "knob", label: "Flow knob", text: "Turn the flow knob to 5. Does it hold there?", answers: {
  holds: { label: "Yes, it holds", found: "The flow knob holds its setting" }, slips: { label: "No, it slips", found: "The flow knob slips", fault: "broken-knob" } } };
const TRY_AGAIN = { id: "feel-air", kind: "look", shows: "outlet", label: "Outlet", text: "Put the filter and the panel back. Plug the machine straight into the wall, switch it on and look at the flow meter. Does it reach 5 L/min?", answers: {
  strong: { label: "Yes, it does now", found: "The flow reaches 5 L/min again" }, weak: { label: "No, still weak", found: "The flow stays low with a clean filter, a clear tube and a good knob", fault: "possible-leak" } } };
const TOOL = { id: "test-tool", kind: "look", text: "Do you have a working oxygen analyser and pressure gauge?", answers: HAS_TOOL };
const HAND_OVER = [SAFE, { id: "call-engineer", kind: "stop", text: "Hand it to someone trained to open this model. This part is not one to do from a guide." }];
const HAND_OVER_NOW = [SAFE, OFF, HAND_OVER[1]]; // it was plugged in for the last check

export const FAULTS = {
  "no-power": {
    name: "No power", headline: "The machine does not turn on.", shows: null, partId: null, engineer: false,
    rule: "The machine is not getting power.",
    why: "Often the cause is outside the machine: the socket, the cord or the reset button. Never open the case. The inside carries mains voltage.",
    steps: [
      SAFE, TOOL,
      { id: "look-cord", kind: "look", text: "Look at the power cord and the plug from end to end. Are they whole?", cite: CITE(16), answers: {
        whole: { label: "No damage", found: "The power cord and plug are whole" }, damaged: { label: "Frayed or broken", found: "The power cord or plug is damaged. Do not plug it in", fault: "power-inside" } } },
      { id: "look-socket", kind: "look", text: "Plug a lamp into the same wall socket. Does it light?", cite: CITE(16), answers: {
        works: { label: "Yes, it lights", found: "The wall socket works", goto: "look-reset" }, dead: { label: "No, it stays dark", found: "The first wall socket has no power" } } },
      { id: "other-socket", kind: "do", text: "Take the machine to a socket that works. Do not use an extension cord. Report the dead socket to the building's electrician.", found: "It was moved to a socket that works" },
      { id: "look-reset", kind: "look", text: "Press the reset button on the machine once. Plug it straight into the wall and switch it on. What happens?", cite: CITE(16), answers: {
        starts: { label: "It starts", found: "It starts after one press of the reset button" }, dead: { label: "Nothing", found: "It stays off with a good cord and a good socket", fault: "power-inside" }, trips: { label: "The button pops out again", found: "The reset button pops out again. Do not press it a second time", fault: "power-inside" } } },
      { ...TEST, text: TEST.text.replace("30 minutes", "2 hours"), cite: CITE(16) }, // the button may pop out late
    ],
  },
  "power-inside": {
    name: "Power fault inside", headline: "The power fault is in the cord or inside.", shows: "compressor", label: "Mains voltage inside", partId: null, engineer: true, steps: HAND_OVER_NOW,
    rule: "The cord is damaged, or the machine stays off or trips again on a socket that works.",
    why: "What is left carries mains voltage, so only an engineer may work on it.",
  },
  // The real machine stops its pump and turns on a red light when the pressure or the oxygen is far too low. Its manual lists the filters first for both.
  "red-alarm": {
    name: "Stopped by its alarm", headline: "The machine stopped itself.", shows: "filter", label: "Check the filters first", partId: "inlet-filter", engineer: false,
    rule: "A red light and an alarm that does not stop mean that the pressure or the oxygen is far too low.",
    why: "It does this to protect the patient. Dirty filters are the first cause to rule out.",
    steps: [SAFE, TOOL, NO_CORD, WASH, LOOK({ goto: "restart" }), NEW_FILTER, FIT,
      { id: "restart", kind: "look", text: "Plug it straight into the wall and switch it on. Does the red light come back?", cite: CITE(18), answers: {
        gone: { label: "No, it keeps running", found: "It runs again without the red light" }, back: { label: "Yes, it comes back", found: "The red light comes back with good filters", fault: "stopped-inside" } } },
      TEST],
  },
  "stopped-inside": {
    name: "Stops again", headline: "It stops again with good filters.", shows: "compressor", label: "Pump, valves or circuit board", partId: null, engineer: true, steps: HAND_OVER_NOW,
    rule: "The red light comes back after every outside check.",
    why: "What is left is a leak, the pump, a valve or the circuit board. Someone trained on this model has to open it.",
  },
  "too-hot": {
    name: "Too hot", headline: "The machine gets too hot.", shows: null, partId: null, engineer: false,
    rule: `Heat is above ${LIMITS.tempHigh} °C while everything else is normal.`,
    why: "It cannot get rid of its warm air. A wall, a curtain, a thick carpet or a dirty cabinet filter can block it.",
    steps: [SAFE, TOOL,
      { id: "make-space", kind: "do", text: "Stand the machine on a hard floor, at least 8 cm from any wall, curtain or furniture.", cite: CITE(21), found: "It stands free on a hard floor" },
      WASH, TEST],
  },
  "heat-inside": {
    name: "Heat from inside", headline: "Something inside makes it too hot.", shows: "compressor", label: "Fan, heat exchanger or pump", partId: null, engineer: true, steps: HAND_OVER,
    rule: `Heat is still above ${LIMITS.tempHigh} °C with free air around it and a clean cabinet filter.`,
    why: "What is left is the fan, the heat exchanger, the pump or the mains voltage. Someone trained on this model has to open it.",
  },
  // The order follows the manual's list for low oxygen: first everything a technician can check without removing the cabinet.
  "low-oxygen": {
    name: "Low oxygen", headline: "Air comes out, but not enough oxygen.", shows: "filter", label: "Check the filters first", partId: "inlet-filter", engineer: false,
    rule: `Oxygen is too low while the air still flows. Below ${LIMITS.purityLow}% the machine should warn, and after a repair it must reach ${LIMITS.purityGood}%.`,
    why: "The machine sounds and feels normal, so this fault is easy to miss. Start with the checks that need no tools.",
    steps: [
      SAFE_RUNNING, // the flow meter shows nothing on a machine that is off
      { id: "flow-setting", kind: "do", text: "Look at the flow meter while the machine runs. If it is above 5 L/min, turn it back to 5.", cite: CITE(20), found: "The flow is not set above 5 L/min" },
      { id: "unplug", kind: "do", text: "Now switch the machine off and unplug it." },
      TOOL, NO_CORD, WASH,
      LOOK({ goto: "straighten" }), NEW_FILTER, FIT, STRAIGHTEN, TEST,
    ],
  },
  "oxygen-inside": {
    name: "Cause inside the machine", headline: "The cause is inside the machine.", shows: "sieves", label: "Pump, leaks, fan or sieve beds", partId: null, engineer: true, steps: HAND_OVER,
    rule: "Oxygen is still too low after every outside check.",
    why: "What is left is the outlet filter, the muffler, the pump, a leak, the fan, the sieve beds or the circuit board. Someone trained on this model has to open it.",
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
    steps: [SAFE, TOOL, CORD, LOOK({ goto: "look-tube" }), NEW_FILTER, { ...FIT, goto: "check-again" }, LOOK_TUBE, LOOK_KNOB, TRY_AGAIN, TEST],
  },
  "possible-leak": {
    name: "Possible leak", headline: "The machine may be leaking air.", shows: "outlet", partId: null, engineer: true, steps: HAND_OVER_NOW,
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
  if (!r.power) return tried.includes("no-power") ? "power-inside" : "no-power";
  if (r.stopped) return "red-alarm"; // the technician saw the red light. A stopped machine gives nothing to measure
  const filterDone = tried.includes("blocked-filter") || tried.includes("red-alarm");
  const lowFlow = r.flow < r.flowSet * LIMITS.flowShare;
  const hot = r.temp > LIMITS.tempHigh;
  const highFlow = r.flow > r.flowSet * LIMITS.flowOver;
  const lowPressure = r.pressure < LIMITS.pressureLow;
  const highPressure = r.pressure > LIMITS.pressureHigh;
  if (lowFlow && lowPressure) return filterDone ? "possible-leak" : "blocked-filter";
  if (r.purity < (r.measured ? LIMITS.purityGood : LIMITS.purityLow)) return lowFlow || highFlow || hot || lowPressure || highPressure ? "unknown" : tried.includes("low-oxygen") || tried.includes("red-alarm") ? "oxygen-inside" : "low-oxygen";
  if (lowFlow && !hot && !highPressure && !tried.includes("kinked-tube")) return "kinked-tube";
  if (hot && !lowFlow && !highFlow && !lowPressure && !highPressure) return tried.includes("too-hot") ? "heat-inside" : "too-hot";
  if (lowFlow || highFlow || hot || lowPressure || highPressure) return "unknown";
  if (!r.knobHolds) return "broken-knob";
  return null;
}

const RANGES = { flow: [0, 8], pressure: [0, 100], purity: [21, 96], temp: [10, 80] };
/** The oxygen machine, in the form Machine and the page work with. guide.js makes the same form from a manual. */
export const OXYGEN = {
  id: "oxygen", name: "Oxygen machine", unit: "OC-04", faults: FAULTS, scenarios: SCENARIOS, ask: "What do you see?", diagnose,
  start: { ...HEALTHY, seen: false }, // nobody has said or measured anything yet
  measures: [["purity", "Oxygen", "%"], ["flow", "Air flow", "L/min"], ["pressure", "Pressure", "kPa"], ["temp", "Heat", "°C"]].map(([key, label, unit]) => ({ key, label, unit, from: RANGES[key][0], to: RANGES[key][1] })),
  asksKnob: true, // after every repair: a knob nobody looked at must not count as a good one
  judge: (values, { knobHolds }) => ({ ...HEALTHY, ...values, knobHolds: knobHolds === true, measured: true }),
  readings: (r) => r.stopped ? "The machine stopped itself, so there is nothing to measure." : ({ power: r.power ? "on" : "off", flow: `${r.flow} L/min of ${r.flowSet} set`, pressure: `${r.pressure} kPa`, oxygen: `${r.purity}%`, temperature: `${r.temp} °C`, flowKnob: r.knobHolds ? "holds its setting" : "slips" }),
  rows: (r, lowest = r.measured ? LIMITS.purityGood : LIMITS.purityLow) => [
    { name: "Air flow", value: `${r.flow} L/min`, bad: r.flow < r.flowSet * LIMITS.flowShare || r.flow > r.flowSet * LIMITS.flowOver, but: `set to ${r.flowSet}`, normal: `${r.flowSet * LIMITS.flowShare} to ${r.flowSet * LIMITS.flowOver}`, limit: `${r.flowSet * LIMITS.flowShare} L/min to ${r.flowSet * LIMITS.flowOver} L/min` },
    { name: "Pressure", value: `${r.pressure} kPa`, bad: r.pressure < LIMITS.pressureLow || r.pressure > LIMITS.pressureHigh, normal: `${LIMITS.pressureLow} to ${LIMITS.pressureHigh}`, limit: `${LIMITS.pressureLow} kPa to ${LIMITS.pressureHigh} kPa` },
    { name: "Oxygen", value: `${r.purity}%`, bad: r.purity < lowest, normal: `${lowest} or more`, limit: `${lowest}% or more` },
    { name: "Heat", value: `${r.temp} °C`, bad: r.temp > LIMITS.tempHigh, normal: `${LIMITS.tempHigh} or less`, limit: `${LIMITS.tempHigh} °C or less` },
  ].map((row) => r.seen === false || r.stopped ? { ...row, bad: false, unknown: true } : row),
  line: (r) => r.stopped ? "Not measured" : `${r.purity}% oxygen, ${r.flow} L/min, ${r.pressure} kPa, ${r.temp} °C`,
  hint: "Use an oxygen analyser. A machine can blow normally and still give too little oxygen.",
  demos: [["A good repair", HEALTHY], ["Air, but low oxygen", { ...HEALTHY, purity: 72 }]], healthy: "Every reading is in range, and the knob holds its setting.",
};
