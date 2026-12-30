// The parts every site knows. The same ids are used on all four sites.
// The numbers are made up, like the machines.
// airPath: true means the part touches the patient's air or fluids. No workshop may make it.
export const PARTS = {
  "inlet-filter": { name: "Inlet filter", number: "OC-1010", fits: "OC-series oxygen machines", airPath: true, touches: "the air a patient breathes" },
  "outlet-fitting": { name: "Oxygen outlet fitting", number: "OC-1042", fits: "OC-series oxygen machines", airPath: true, touches: "the air a patient breathes" },
  "suction-filter": { name: "Suction filter", number: "SP-2004", fits: "SP-series suction pumps", airPath: true, touches: "what comes out of a patient" },
  "flow-knob": { name: "Flow knob", number: "OC-1077", fits: "OC-series oxygen machines", airPath: false },
};

export const PART_IDS = Object.keys(PARTS);
