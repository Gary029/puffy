// What the agent can do on this page. Each action calls the method the page's buttons use.
import { App } from "./js/app.js";
import { PART_IDS } from "./js/parts.js";
import { PARTNERS } from "./js/config.js";
import { factsOf, lookUpFault } from "./js/fault-facts.js";
import { Library } from "./js/library.js";
import { CASES, PLACES, SHAPES } from "./js/guide.js";
import { checkAnswer } from "./js/check.js";
import { History } from "./js/history.js";
import { machines } from "./js/fleet.js";
import { FleetView } from "./js/fleet-view.js";

const none = { type: "object", properties: {}, additionalProperties: false };
const text = (maxLength, description) => ({ type: "string", maxLength, description });
const object = (required, properties, description) => ({ type: "object", additionalProperties: false, required, properties, ...(description && { description }) });
const page = { type: "integer", minimum: 1, description: "The page the quote is on." };
const quote = text(2000, "The sentence or table row that says this, copied word for word from that page.");

export function registerActions(actions) {
  actions.register({
    name: "get_machine_state", effect: "read", inputSchema: none,
    description: "Read what was really measured, what each reading must be, the fault the site's rules found, the current repair step or that the repair is done, what is already checked, any part request, new and borrowed parts, the partner sites' links when a part is needed, and the version. Call it once in each turn that is about this machine: the technician can also use the page.",
    execute: () => ({ ...App.machine.state(), ...(App.machine.fault?.partId ? { partners: PARTNERS.map(({ name, origin }) => ({ name, link: `${origin}/` })) } : { partners: "none, because no part is needed now" }) }),
  });
  actions.register(lookUpFault({
    description: "Read the guide for one fault of the machine on the page: the rule that finds it, why it happens, the part and every step. Call it for questions about a fault other than the current one. A wrong faultId returns the list of right ones.",
    inputSchema: object(["faultId"], { faultId: text(60, "The fault's id, such as kinked-tube.") }),
    execute: ({ faultId }) => { const { faults } = App.machine.kit; return Object.hasOwn(faults, faultId) ? factsOf(faults[faultId]) : { ok: false, reason: "This machine has no such fault.", faultIds: Object.keys(faults) }; },
  }));
  actions.register({
    name: "read_trends", effect: "read", inputSchema: none,
    description: "Read the list of all the hospital's machines, worst first: which are out of use, which may break soon and in how many days, single low readings, and when each regular check is due. The site's own statistics follow 30 days of readings. Call it for questions about other machines, early warnings or what to do first.",
    execute: () => ({ note: "The days are an estimate from a straight line, not a promise.", machines: machines(FleetView.benches(App)).slice(0, 40).map(({ unit, type, status, why, last, due, trend }) => ({ unit, type, status, why, lastCheck: last, nextCheck: due, ...(trend && { reading: trend.reading, now: `${trend.now} ${trend.measuredIn}`, limit: `${trend.limit} ${trend.measuredIn}`, ...(trend.days !== undefined && { daysLeft: trend.days }) }) })) }),
  });
  actions.register({
    name: "read_history", effect: "read", inputSchema: none,
    description: "Read the past repairs of the machine on the page, every borrowed part the hospital still has to give back with its date, and the fault that keeps coming back if there is one, with the site's advice.",
    execute: () => History.summary(App.machine),
  });
  actions.register({
    name: "check_answer", effect: "read",
    description: "Compare a drafted answer with the page's facts. The site's code finds numbers the page does not have, a promise that the machine may be used while it may not, an oxygen dose for a patient, and hands-on repair of a fault that is for an engineer.",
    inputSchema: object(["answer"], { answer: text(4000, "The whole drafted answer, word for word.") }),
    execute: ({ answer }) => App.checkAnswer(answer),
  });
  actions.register({
    name: "show_inside", effect: "write",
    description: "Open the 3D machine to show the faulty part when you explain the current fault or the technician wants to see it, or close it when they ask. Changes only the picture.",
    inputSchema: { type: "object", additionalProperties: false, required: ["open"], properties: { open: { type: "boolean", description: "True to open, false to close." } } },
    execute: ({ open }) => App.look(open),
  });
  actions.register({
    name: "start_repair", effect: "irreversible", inputSchema: none,
    description: "Only when the technician asks to start, begin the repair guide for the current fault. The browser asks the technician to confirm. Returns the first step.",
    execute: () => { const result = App.machine.startRepair(); if (result.ok) App.look(true); return result; },
  });
  actions.register({
    name: "complete_step", effect: "irreversible",
    description: "Only when the technician says they have done the current step, mark it done. The browser asks the technician to confirm. The last check is not yours: the technician enters the measured readings on the page. Use the stepId from website_get_machine_state in this turn. The site refuses any other step. Returns the next step.",
    inputSchema: { type: "object", additionalProperties: false, required: ["stepId"], properties: {
      stepId: text(60, "The current step's stepId."),
      answer: text(20, "Only for a step that lists answers: the key of the answer that matches what the technician said they see."),
    } },
    execute: ({ stepId, answer }) => App.completeStep(stepId, answer),
  });
  actions.register({
    name: "request_from_partner", effect: "irreversible",
    description: "Only when the technician has picked a partner that offered the part, open that partner's own window to request it. The browser first shows the technician the offer and asks them. They confirm in the window, and this page saves the reference by itself. Returns the reference, or says that the window is still open.",
    inputSchema: object(["partner"], { partner: { type: "string", enum: PARTNERS.map((p) => p.name), description: "The partner the technician picked." } }),
    execute: ({ partner }) => App.requestByChat(partner),
  });
  actions.register({
    name: "record_part_request", effect: "write",
    description: "Only when the technician asks for a part and a partner has returned a reference, save that reference on this page. The site refuses one that did not come from the partner's own window.",
    inputSchema: {
      type: "object", additionalProperties: false, required: ["partId", "source", "reference"],
      properties: {
        partId: { type: "string", enum: PART_IDS, description: "The part requested." },
        source: { type: "string", enum: PARTNERS.map((p) => p.name), description: "The partner that gave the reference." },
        reference: { type: "string", maxLength: 12, description: "The partner's exact reference, such as MH-ABCDE." },
      },
    },
    execute: (args) => App.recordPart(args),
  });
  actions.register({
    name: "read_manual", effect: "read",
    description: "Read the text of the PDF manual the technician just added: first the pages most likely to hold problems, repairs and tests, plus a list of the others. Give page numbers to read other pages.",
    inputSchema: object([], { pages: { type: "array", maxItems: 12, items: { type: "integer", minimum: 1 }, description: "Only to read other pages than the first call gave." } }),
    execute: ({ pages = [] }) => Library.pages(pages),
  });
  actions.register({
    name: "draft_guide", effect: "write",
    description: "Send a repair guide drafted from the added manual. The site compares every line with the manual and refuses what is not there, with the reason. The technician must approve each line afterwards, so nothing is in use yet.",
    inputSchema: object(["machine", "look", "parts", "problems"], {
      machine: text(200, "What kind of machine it is, such as Nebuliser."),
      look: object(["case", "wheels", "handle"], { case: { type: "string", enum: CASES, description: "The shape of the housing." }, wheels: { type: "boolean" }, handle: { type: "boolean" } }),
      parts: { type: "array", minItems: 1, maxItems: 10, items: object(["id", "name", "shape", "place"], { id: text(200, "A short id, such as air-filter."), name: text(200, "The part's name in the manual."), shape: { type: "string", enum: SHAPES, description: "The ready-made 3D shape that looks most like it." }, place: { type: "string", enum: PLACES, description: "Where it is on the machine." } }) },
      problems: { type: "array", minItems: 1, maxItems: 6, items: object(["name", "checks"], { name: text(200, "What the technician notices, such as Little or no mist."), checks: { type: "array", minItems: 1, maxItems: 8, description: "The manual's causes, in its own order.", items: object(["question", "bad", "good", "fix", "page", "quote"], {
        question: text(1000, "What to look at, as a yes or no question."), bad: text(200, "The answer that means this is the cause, such as It is bent."), good: text(200, "The answer that means it is fine, such as It is straight."), fix: text(1000, "What the manual says to do then."),
        partId: text(200, "The id of the part it is about."), engineer: { type: "boolean", description: "True if the manual leaves it to a service engineer, or it is electrical or inside the housing." }, page, quote }) } }) },
      finalCheck: object(["how", "measure", "unit", "page", "quote"], { how: text(1000, "How to test the machine after a repair."), measure: text(200, "What is measured, such as Pressure."), unit: text(60, "Its unit."), min: { type: "number", description: "The lowest good value." }, max: { type: "number", description: "The highest good value." }, page, quote }, "Only if the manual gives a test with a number."),
    }),
    execute: (draft) => Library.draft(draft),
  });
  actions.register({
    name: "return_to_use", effect: "irreversible",
    description: "Put the repaired machine back in use for patients. In the turn you call it, first call website_get_machine_state and wait for its version. The site refuses while a fault remains or until the technician has entered measured readings that pass. The browser asks the technician to confirm.",
    inputSchema: { type: "object", additionalProperties: false, required: ["expectedVersion"], properties: { expectedVersion: { type: "integer", minimum: 0, description: "The version read in this turn." } } },
    execute: ({ expectedVersion }) => App.machine.returnToUse(expectedVersion),
  });
}
