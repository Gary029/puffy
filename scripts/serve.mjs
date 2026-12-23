// Serves the four built sites on this computer. Stop with Ctrl+C.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PORTS } from "../sites/sites.mjs";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const children = Object.entries(PORTS).map(([id, port]) => spawn(process.execPath, [path.join(root, "vendor/agentify/scripts/serve_site.mjs"), path.join(root, "dist", id), "--port", String(port), "--open-as", id === "puffy" ? "127.0.0.1" : "localhost"], { stdio: "inherit" }));
const stop = () => { for (const child of children) child.kill(); };
process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("exit", stop);
console.log("Open Puffy at http://127.0.0.1:8080/");
