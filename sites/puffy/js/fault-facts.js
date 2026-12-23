import { FAULTS } from "./rules.js";
import { PARTS } from "./parts.js";

/** One fault, in words an agent can pass on. */
export const factsOf = ({ name, rule, why, engineer, partId, steps }) => ({ name, rule, why, needsEngineer: engineer, part: partId && { partId, ...PARTS[partId] }, steps: steps.map((s) => s.text), note: "A demo guide. For a real machine, follow its own service manual." });

/** A read of the public repair guide. The page and other agent sites both use it. */
export const lookUpFault = (extra = {}) => ({
  name: "look_up_fault", effect: "read",
  description: "Read the public guide for one fault: the rule that finds it, why it happens, the part and every step. Call it for questions about a fault other than the current one.",
  inputSchema: { type: "object", additionalProperties: false, required: ["faultId"], properties: { faultId: { type: "string", enum: Object.keys(FAULTS), description: "The fault." } } },
  execute: ({ faultId }) => factsOf(FAULTS[faultId]),
  ...extra,
});
