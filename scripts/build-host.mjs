// Builds the four sites for public hosting into dist-host/, using the addresses in hosting.json.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.env.PUFFY_HOSTING || path.join(root, "hosting.json");
const origins = JSON.parse(await readFile(file, "utf8"));
const problems = [];
for (const id of ["puffy", "maker", "hospital", "workshop"]) {
  const value = origins[id];
  if (!value) { problems.push(`${id}: no address yet`); continue; }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || url.protocol !== "https:" || url.origin !== value) problems.push(`${id}: "${value}" must look like https://name.pages.dev, with nothing after it`);
  else if (/\..+\.pages\.dev$/.test(url.hostname)) problems.push(`${id}: ${value} is a preview address. Use the main one, name.pages.dev`);
}
const used = Object.values(origins).filter(Boolean);
if (new Set(used).size !== used.length) problems.push("Two sites share an address. Each needs its own");
if (problems.length) { console.error(`Fix hosting.json first. See docs/HOSTING.md.\n- ${problems.join("\n- ")}`); process.exit(1); }

process.env.PUFFY_ORIGINS = JSON.stringify(origins);
process.env.PUFFY_OUT ||= path.join(root, "dist-host");
await import("./build.mjs");
