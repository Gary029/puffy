// Writes server/agents.json: a fingerprint of the instructions of each of our agents. Our AI server answers only these.
// Run it after a build when an agent's text has changed, then deploy the server again:  npm run build && npm run agents
import { createHash } from "node:crypto";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** The full instruction text each agent sends, made by the same code that runs in the page: once when a visitor asks it, once when another agent does. */
export async function agentTexts(dist = new URL("../dist/", import.meta.url)) {
  const runtime = new URL("../vendor/agentify/runtime/", import.meta.url); const { parseHocon, AgentNetwork } = await import(new URL("index.js", runtime)); const { agentPresentationContext } = await import(new URL("cruse.js", runtime));
  const note = /: "(\\nWebsite operations are connected as website_\* tools\..*?)";/.exec(await readFile(new URL("runner.js", runtime), "utf8")); if (!note) throw new Error("The toolkit's note about website tools was not found.");
  const website = JSON.parse(`"${note[1]}"`); const texts = [];
  for (const id of ["puffy", "maker", "hospital", "workshop"]) {
    const file = (await readdir(new URL(`${id}/`, dist))).find((f) => f.endsWith(".hocon")); const network = new AgentNetwork(parseHocon(await readFile(new URL(`${id}/${file}`, dist), "utf8")), file);
    for (const spec of network.specMap.values()) for (const isTop of [true, false]) {
      if (isTop && spec.name !== network.findFrontMan()) continue; // a visitor only talks to the first agent of a site
      texts.push(`${spec.instructions}\n\n${agentPresentationContext({ network, isTop, frontMan: network.findFrontMan() }, spec.name)}${website}`.trim());
    }
  }
  return texts;
}
export const fingerprint = (text) => createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const list = (await agentTexts()).map(fingerprint); await writeFile(new URL("../server/agents.json", import.meta.url), `${JSON.stringify(list, null, 2)}\n`); console.log(`${list.length} instruction texts written to server/agents.json.`);
}
