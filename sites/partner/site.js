import { AssistantMount } from "./assistant-mount.js";
import { offerToBrowserAgents } from "./js/webmcp.js";
AssistantMount.GREETING = "Tell me which part you need. I can check whether we have it, how soon it is ready and what it costs.";
AssistantMount.DIALOGS = {};
AssistantMount.reviewDetails = () => ({});
if (typeof window !== "undefined") await offerToBrowserAgents(await AssistantMount.start(), { confirm: AssistantMount.review, titles: { find_part: "Find a part" } });
