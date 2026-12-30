// The AI that comes with the page: Claude, through the small server in server/, which keeps the key. `AI` is null while it is off.
import { AI } from "./config.js";

export const IncludedAI = {
  available: Boolean(AI),
  NOTE: "Ask anything about this machine. Claude, an AI made by Anthropic, answers. Leave out names and patient details.",
};
