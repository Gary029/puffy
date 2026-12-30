// Puts the four built sites on Firebase Hosting through its REST API, so there is no tool to install.
//   npm run build:host && npm run deploy            needs gcloud, signed in to the account that owns the project
//   npm run deploy -- --dry-run                     shows what would go online and sends nothing
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PROJECT = "puffy-repair"; const API = "https://firebasehosting.googleapis.com/v1beta1";
const DRY = process.argv.includes("--dry-run"); const account = process.env.PUFFY_ACCOUNT; if (account && !/^[\w.+@-]+$/.test(account)) throw new Error("PUFFY_ACCOUNT must be an email address.");
const token = DRY ? "" : execSync(`gcloud auth print-access-token${account ? ` --account=${account}` : ""}`, { stdio: ["ignore", "pipe", "inherit"] }).toString().trim();
const auth = { Authorization: `Bearer ${token}`, "x-goog-user-project": PROJECT };

async function call(method, url, body) {
  const response = await fetch(url.startsWith("http") ? url : `${API}/${url}`, { method, headers: { ...auth, "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status} ${(await response.text()).slice(0, 400)}`);
  return response.json();
}

/** Turn our _headers file into Firebase's rules. A later rule wins over an earlier one, so "! Name" lines are not needed. */
export function headerRules(text) {
  const rules = [];
  for (const line of text.split("\n").filter((l) => l.trim())) {
    if (!line.startsWith(" ")) rules.push({ glob: line === "/*" ? "**" : line.trim(), headers: {} });
    else if (!line.trim().startsWith("!")) { const [, name, value] = /^\s+([^:]+):\s*(.*)$/.exec(line); rules.at(-1).headers[name] = value; }
  }
  rules[0].headers["Cache-Control"] = "no-cache"; // a new version shows at once, and no page mixes old and new files
  return rules;
}

async function deploy(id, origin) {
  const folder = path.join(root, "dist-host", id); const site = new URL(origin).hostname.replace(/\.web\.app$/, "");
  const names = (await readdir(folder, { recursive: true, withFileTypes: true })).filter((f) => f.isFile()).map((f) => path.relative(folder, path.join(f.parentPath, f.name)).replaceAll("\\", "/")).filter((f) => f !== "_headers");
  const files = {}; const bodies = new Map();
  for (const name of names) { const zipped = gzipSync(await readFile(path.join(folder, name)), { level: 9 }); const hash = createHash("sha256").update(zipped).digest("hex"); files[`/${name}`] = hash; bodies.set(hash, zipped); }
  const config = { headers: headerRules(await readFile(path.join(folder, "_headers"), "utf8")) };
  if (DRY) { console.log(`${site}: ${names.length} files, ${config.headers.length} header rules`); return; }
  const { name: version } = await call("POST", `sites/${site}/versions`, { config });
  const { uploadRequiredHashes: missing = [], uploadUrl } = await call("POST", `${version}:populateFiles`, { files });
  const queue = [...missing];
  await Promise.all(Array.from({ length: 8 }, async () => { for (let hash; (hash = queue.pop());) { const r = await fetch(`${uploadUrl}/${hash}`, { method: "POST", headers: { ...auth, "Content-Type": "application/octet-stream" }, body: bodies.get(hash) }); if (!r.ok) throw new Error(`${site}: upload failed, ${r.status}`); } }));
  await call("PATCH", `${version}?update_mask=status`, { status: "FINALIZED" });
  await call("POST", `sites/${site}/releases?versionName=${version}`, {});
  console.log(`${site}: ${names.length} files online at ${origin}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const origins = JSON.parse(await readFile(path.join(root, "hosting.json"), "utf8"));
  // The partners first, so Puffy never asks a site that is not there yet.
  for (const id of ["maker", "hospital", "workshop", "puffy"]) await deploy(id, origins[id]);
}
