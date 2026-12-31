// Builds for four https addresses, serves them on this computer by Cloudflare Pages' rules, then runs the browser stories there.
// Without the AI that comes with the page: test:included covers that one.
// Needs Chrome and openssl (Git for Windows includes it). Nothing leaves this computer except the page's own openFDA request.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { answer } from "./pages-server.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const work = await mkdtemp(path.join(os.tmpdir(), "puffy-host-")); const out = path.join(work, "out");
const origins = { puffy: "https://puffy-site.test", maker: "https://airwell-site.test", hospital: "https://melati-site.test", workshop: "https://tiga-site.test" };
const folders = Object.fromEntries(Object.entries(origins).map(([id, o]) => [new URL(o).hostname, path.join(out, id)]));
let server; let code = 1;
try {
  await writeFile(path.join(work, "hosting.json"), JSON.stringify(origins));
  execFileSync(process.execPath, [path.join(root, "scripts/build-host.mjs")], { env: { ...process.env, PUFFY_HOSTING: path.join(work, "hosting.json"), PUFFY_OUT: out, PUFFY_AI: '{"on":false}' }, stdio: ["ignore", "ignore", "inherit"] });
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=puffy-site.test", "-keyout", "key.pem", "-out", "cert.pem"], { cwd: work, stdio: "ignore", env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
  server = https.createServer({ key: await readFile(path.join(work, "key.pem")), cert: await readFile(path.join(work, "cert.pem")) }, (q, s) => { const folder = folders[q.headers.host.split(":")[0]]; if (!folder) { s.writeHead(421); return s.end(); } answer(folder, q, s).catch((e) => { s.writeHead(500); s.end(String(e)); }); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const get = (host, name) => new Promise((resolve, reject) => https.get({ host: "127.0.0.1", port, path: name, headers: { host }, rejectUnauthorized: false }, (r) => { r.resume(); r.on("end", () => resolve(r)); }).on("error", reject));

  for (const [host, folder] of Object.entries(folders)) {
    const worker = await get(host, "/runtime/sandbox-worker.js");
    assert.equal(worker.headers["content-security-policy"], "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'", "the sandbox gets only its own policy");
    assert.equal((await get(host, "/no-such-file.json")).statusCode, 404, "a missing file is not the home page");
    for (const file of ["agent-manifest.json", "agent-mcp.json", "links.json", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json"]) { const r = await get(host, `/${file}`); assert.equal(r.statusCode, 200, file); assert.equal(r.headers["access-control-allow-origin"], "*", file); }
    for (const line of (await readFile(path.join(folder, "_headers"), "utf8")).split("\n")) assert.ok(line.length <= 2000, "Cloudflare allows 2,000 characters a line");
    for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
      const file = path.join(entry.parentPath, entry.name);
      if (!entry.isFile() || /[\\/](runtime|vendor|fonts)[\\/]/.test(file)) continue;
      assert.doesNotMatch(await readFile(file, "utf8"), /localhost|127\.0\.0\.1/, `${file} still points at this computer`);
    }
  }
  console.log("PASS hosting build: headers, missing files and addresses");
  const child = spawn(process.execPath, [path.join(root, "tests/browser.mjs"), ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, PUFFY_URL: `${origins.puffy}/`, CHROME_ARGS: `--host-resolver-rules=MAP *.test 127.0.0.1:${port}|--ignore-certificate-errors` } });
  code = await new Promise((r) => child.on("exit", r));
} finally { server?.closeAllConnections(); server?.close(); await rm(work, { recursive: true, force: true }); }
process.exit(code);
