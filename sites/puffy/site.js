import { AssistantMount } from "./assistant-mount.js";
import { App } from "./js/app.js";
import { Partners } from "./js/partners.js";

AssistantMount.GREETING = "I can tell you what is wrong with me, guide the repair step by step, and ask other sites for a part when you agree.";
AssistantMount.DIALOGS = {
  // Another site's reply could talk the model into ticking off a safety step. Only a person can.
  complete_step: { title: "Is this step done?", sentence: "Only confirm it if you have done it on the machine.", confirm: "Yes, it is done", decline: "Not yet" },
  return_to_use: {
    title: "Put Puffy back in use?",
    sentence: "Staff will see this unit as ready for patients. Only a technician who checked the repair should do this.",
    confirm: "Put back in use", decline: "Keep out of use",
  },
};
AssistantMount.reviewDetails = (action, args) => {
  if (action === "complete_step") {
    const check = App.machine.checkStep(args.stepId);
    return check.ok ? { Step: App.machine.currentStep.text } : { refusal: check.reason };
  }
  if (action !== "return_to_use") return {};
  const check = App.machine.checkReturn(args.expectedVersion);
  if (!check.ok) return { refusal: check.reason };
  const { readings } = App.machine.state();
  return { Flow: readings.flow, Pressure: readings.pressure, Oxygen: readings.oxygen, Temperature: readings.temperature };
};
if (typeof window !== "undefined") {
  await AssistantMount.start();
  Partners.installPrompt();
}
