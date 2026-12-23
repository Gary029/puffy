// The second machine: a synthetic suction pump, written in the same format an added manual gives.
// The checks, their order and the test value follow the troubleshooting section of a real hospital pump's manual:
// Medela Basic, instructions for use 200.6325, 2024 (docs/REAL-MACHINE.md). The words are ours. The readings are made up.
const cite = { page: 1, quote: "" };
const check = (id, partId, question, bad, good, fix, more = {}) => ({ id, partId, question, bad, good, fix, engineer: false, source: cite, ...more });

export const SUCTION = {
  id: "suction", name: "Suction pump", unit: "SP-02", start: "weak-suction",
  manual: { title: "Medela Basic, instructions for use (2024)", url: "https://medela.com/200-surgical-and-woundcare/solutions/professional-vacuum-solutions/surgical-airway-suction/dominant-flex/pdfs/200-6325-2024-01-d-ifu-basic-musa-490x350mm-en-low.pdf" },
  tool: "Do you have a vacuum gauge you trust? The one on the pump counts if it rests at zero.",
  look: { case: "box", wheels: true, handle: true },
  parts: [
    { id: "gauge", name: "Vacuum gauge", shape: "gauge", place: "front" },
    { id: "regulator", name: "Vacuum regulator", shape: "knob", place: "front" },
    { id: "power", name: "On/off button", shape: "switch", place: "front" },
    { id: "jar", name: "Suction jar and lid", shape: "jar", place: "side" },
    { id: "filter", name: "Suction filter", shape: "filter", place: "top" },
    { id: "overflow", name: "Overflow valve", shape: "valve", place: "side" },
    { id: "tubing", name: "Tubing", shape: "tube", place: "front" },
    { id: "pump", name: "Vacuum pump", shape: "pump", place: "inside" },
    { id: "motor", name: "Motor", shape: "motor", place: "inside" },
    { id: "board", name: "Circuit board", shape: "board", place: "inside" },
  ],
  problems: [
    {
      id: "weak-suction", safe: "Move the patient to another suction pump. Put gloves on, unplug this one and hang a \"do not use\" tag on it.", name: "Weak suction", headline: "The pump sucks too weakly.", reading: { m1: 38 },
      why: "Most often the cause is outside the pump: a setting, a leak or a blocked filter.",
      rule: "The vacuum is below 77 kPa. The checks follow the order in the pump's manual.",
      checks: [
        check("regulator", "regulator", "Is the vacuum regulator turned down?", "It is turned down", "It is on maximum", "Turn the regulator to the right, to maximum."),
        check("tubing", "tubing", "Look along the tubing. Is it cracked or loose anywhere?", "It is cracked or loose", "It looks good", "Replace cracked tubing and push every connection tight."),
        check("overflow", "overflow", "Look at the overflow valve under the lid. Has it closed?", "It has closed", "It is open", "Empty the safety jar, then pull the valve gently down until it is open."),
        check("jar", "jar", "Does the jar or its lid have a crack?", "It has a crack", "No cracks", "Replace the cracked jar or lid and close both clamps."),
        check("filter", "filter", "Is the suction filter blocked or wet?", "It is blocked", "It is dry and clear", "Fit the new filter with its arrow pointing the way the air flows.", { supply: "suction-filter", supplyText: "Take the old filter off and get a new one. Never run the pump without one." }),
      ],
    },
    {
      id: "wont-start", safe: "Move the patient to another suction pump and hang a \"do not use\" tag on this one. Leave it plugged in for the next two checks.", name: "Does not start", headline: "The pump does not start.",
      why: "Check the button and the plug first. The fuse is a job for an engineer.",
      rule: "The motor does not run. The checks follow the order in the pump's manual.",
      checks: [
        check("button", "power", "Look at the light on the on/off button. Is it off?", "It is off", "It is lit", "Press the on/off button once."),
        check("plug", "power", "Is the plug loose, at the wall or at the pump?", "It is loose", "Both ends are tight", "Push the plug fully in at both ends."),
      ],
    },
  ],
  test: {
    how: "Plug it in, turn the regulator to maximum and close the end of the tube with your gloved thumb. Read the gauge.", source: cite,
    // The manual gives 90 kPa at sea level, 15% more or less. It is less high up in the mountains.
    measures: [{ key: "m1", label: "Vacuum", unit: "kPa", min: 77, max: 101 }],
  },
  demos: [["A good repair", { m1: 88 }], ["Still weak", { m1: 52 }]],
};
