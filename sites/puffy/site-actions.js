// What the agent can do on this page. Each action calls the method the page's buttons use.
import { App } from "./js/app.js";
import { FAULTS } from "./js/rules.js";
import { PART_IDS } from "./js/parts.js";
import { PARTNERS } from "./js/config.js";
import { lookUpFault } from "./js/fault-facts.js";

const none = { type: "object", properties: {}, additionalProperties: false };
const STEP_IDS = [...new Set(Object.values(FAULTS).flatMap((f) => f.steps.map((s) => s.id)))];

export function registerActions(actions) {
  actions.register({
    name: "get_machine_state", effect: "read", inputSchema: none,
    description: "Read Puffy's readings, the fault the site's rules found, the current repair step, any part request and the version. Call it before answering about this machine, and again in each turn that needs it: the technician can also use the page.",
    execute: () => App.machine.state(),
  });
  actions.register(lookUpFault());
  actions.register({
    name: "show_inside", effect: "write",
    description: "Only when the technician asks, open the 3D machine to show the faulty part, or close it. Changes only the picture.",
    inputSchema: { type: "object", additionalProperties: false, required: ["open"], properties: { open: { type: "boolean", description: "True to open, false to close." } } },
    execute: ({ open }) => App.look(open),
  });
  actions.register({
    name: "start_repair", effect: "write", inputSchema: none,
    description: "Only when the technician asks to start, begin the repair guide for the current fault. Returns the first step.",
    execute: () => { const result = App.machine.startRepair(); if (result.ok) App.look(true); return result; },
  });
  actions.register({
    name: "complete_step", effect: "irreversible",
    description: "Only when the technician says they have done the current step, mark it done. The browser asks the technician to confirm. The last check is not yours: the technician enters the measured readings on the page. Use the stepId from website_get_machine_state in this turn. The site refuses any other step. Returns the next step.",
    inputSchema: { type: "object", additionalProperties: false, required: ["stepId"], properties: { stepId: { type: "string", enum: STEP_IDS, description: "The current step's stepId." } } },
    execute: ({ stepId }) => App.machine.completeStep(stepId),
  });
  actions.register({
    name: "record_part_request", effect: "write",
    description: "Only when the technician asks for a part and a partner has returned a reference, save that reference on this page. Never make one up.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["partId", "source", "reference"],
      properties: {
        partId: { type: "string", enum: PART_IDS, description: "The part requested." },
        source: { type: "string", enum: PARTNERS.map((p) => p.name), description: "The partner that gave the reference." },
        reference: { type: "string", maxLength: 12, description: "The partner's exact reference, such as MH-ABCDE." },
      },
    },
    execute: (args) => App.machine.recordPart(args),
  });
  actions.register({
    name: "return_to_use", effect: "irreversible",
    description: "Put the repaired machine back in use for patients. In the turn you call it, first call website_get_machine_state and wait for its version. The site refuses while a fault remains. The browser asks the technician to confirm.",
    inputSchema: { type: "object", additionalProperties: false, required: ["expectedVersion"], properties: { expectedVersion: { type: "integer", minimum: 0, description: "The version read in this turn." } } },
    execute: ({ expectedVersion }) => App.machine.returnToUse(expectedVersion),
  });
}
