// The example: a made-up manual (scripts/example-manual.mjs) and a draft we wrote in advance, not an AI's answer.
// One line is wrong on purpose, so people can see Puffy's checker refuse it.
export const FILE = "samples/embun-n1-manual.pdf";
export const TITLE = "Embun N1 nebuliser, a made-up manual";
const check = (partId, question, bad, good, fix, page, quote, engineer = false) => ({ partId, question, bad, good, fix, page, quote, engineer });

export const DRAFT = {
  machine: "Nebuliser", look: { case: "flat", wheels: false, handle: true },
  parts: [
    { id: "air-filter", name: "Air filter", shape: "filter", place: "top" }, { id: "air-tube", name: "Air tube", shape: "tube", place: "front" },
    { id: "power-switch", name: "Power switch", shape: "switch", place: "front" }, { id: "cup", name: "Medicine cup", shape: "jar", place: "side" },
    { id: "compressor", name: "Compressor", shape: "pump", place: "inside" }, { id: "motor", name: "Motor", shape: "motor", place: "inside" }, { id: "fan", name: "Cooling fan", shape: "fan", place: "inside" },
  ],
  problems: [
    { name: "Little or no mist", checks: [
      check("air-tube", "Is the air tube bent or loose?", "It is bent or loose", "It is straight and tight", "Straighten the tube and push both ends on firmly.", 2, "Air tube bent or loose. Straighten the tube and push both ends on firmly."),
      check("cup", "Is the small hole in the medicine cup blocked?", "It is blocked", "It is open", "Wash the cup in warm water and let it dry in the air.", 2, "Nozzle in the medicine cup blocked. Wash the cup in warm water and let it dry in the air. Never clear the nozzle with a needle."),
      check("air-filter", "Is the air filter grey or wet?", "It is grey or wet", "It is white and dry", "Replace the air filter. Do not wash it.", 2, "Air filter grey or wet. Replace the filter. Do not wash it."),
      check("compressor", "Is the compressor worn?", "It is worn", "It is fine", "Open the housing and oil the piston every 50 hours.", 2, "Open the housing and oil the piston every 50 hours."),
    ] },
    { name: "Does not start", checks: [
      check("power-switch", "Is the mains plug loose?", "It is loose", "It is tight", "Push the plug fully into the wall socket.", 2, "Mains plug loose. Push the plug fully into the wall socket."),
      check("motor", "Has the unit switched itself off because it was too hot?", "It feels hot", "It is cool", "Switch it off and let it cool for 30 minutes.", 2, "Unit too hot. The thermal switch has opened. Switch the unit off and let it cool for 30 minutes."),
      check("power-switch", "Is the fuse defective?", "It is defective", "It is fine", "Replace the fuse.", 2, "Fuse defective. The fuse may only be replaced by a qualified engineer.", true),
    ] },
  ],
  finalCheck: { how: "Connect a pressure gauge to the air outlet, close the outlet and run the unit for 1 minute.", measure: "Pressure", unit: "kPa", min: 180, max: 260, page: 3, quote: "Connect a pressure gauge to the air outlet, close the outlet and run the unit for 1 minute. The pressure must be between 180 and 260 kPa." },
};
