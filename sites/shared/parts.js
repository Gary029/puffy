// The parts every site knows. The same ids are used on all four sites.
// airPath: true means the part touches the patient's air or fluids. No workshop may make it.
export const PARTS = {
  "inlet-filter": { name: "Inlet filter", airPath: true, touches: "the air a patient breathes" },
  "outlet-fitting": { name: "Oxygen outlet fitting", airPath: true, touches: "the air a patient breathes" },
  "suction-filter": { name: "Suction filter", airPath: true, touches: "what comes out of a patient" },
  "flow-knob": { name: "Flow knob", airPath: false },
};

export const PART_IDS = Object.keys(PARTS);
