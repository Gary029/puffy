// The parts every site knows. The same ids are used on all four sites.
// airPath: true means the part touches the air a patient breathes. No workshop may make it.
export const PARTS = {
  "inlet-filter": { name: "Inlet filter", airPath: true },
  "outlet-fitting": { name: "Oxygen outlet fitting", airPath: true },
  "flow-knob": { name: "Flow knob", airPath: false },
};

export const PART_IDS = Object.keys(PARTS);
