// Puffy with its own AI, all on this computer: the built page, and the real server in server/ behind a local address.
import { execFile, spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { meter, serve } from "../server/main.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export async function startIncluded({ key, model = "claude-haiku-5-5", port = 8094, remote }) {
  const site = `http://127.0.0.1:${port}`; const partners = { maker: port + 2, hospital: port + 3, workshop: port + 4 };
  const origins = { puffy: site, ...Object.fromEntries(Object.entries(partners).map(([id, p]) => [id, `http://localhost:${p}`])) }; const aiPort = port + 1; const out = mkdtempSync(path.join(tmpdir(), "puffy-ai-"));
  await promisify(execFile)(process.execPath, [path.join(root, "scripts/build.mjs")], { env: { ...process.env, PUFFY_OUT: out, PUFFY_ORIGINS: JSON.stringify(origins), PUFFY_AI: JSON.stringify({ on: true, url: remote || `http://127.0.0.1:${aiPort}/v1`, model }) } });
  const env = { SITE: Object.values(origins).join(","), MODEL: model, ANTHROPIC_API_KEY: key, METER: meter() };
  const server = remote ? null : await serve(env, aiPort, "127.0.0.1"); // remote: a server that already runs and has the key
  const pages = Object.entries({ puffy: port, ...partners }).map(([id, p]) => spawn(process.execPath, [path.join(root, "vendor/agentify/scripts/serve_site.mjs"), path.join(out, id), "--port", String(p), "--open-as", id === "puffy" ? "127.0.0.1" : "localhost"], { stdio: "ignore" }));
  for (let i = 0; i < 50; i++) { try { await Promise.all(Object.values(origins).map((o) => fetch(o))); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  return { home: `${site}/`, site, api: `http://127.0.0.1:${aiPort}/v1/chat/completions`, env, stop() { for (const p of pages) p.kill(); server?.closeAllConnections(); server?.close(); rmSync(out, { recursive: true, force: true }); } };
}
