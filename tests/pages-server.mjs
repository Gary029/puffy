// Serves built sites the way Cloudflare Pages documents it: _headers rules, no .html in addresses, 404.html.
// It is our own copy of those rules, so check the live sites too.
// node tests/pages-server.mjs serves dist/ on the usual local ports.
import { readFile, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PORTS } from "../sites/sites.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".mjs": "application/javascript", ".json": "application/json", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const isFile = (f) => stat(f).then((s) => s.isFile(), () => false);

async function headersFor(folder, pathname) {
  const headers = new Map([["access-control-allow-origin", "*"], ["referrer-policy", "strict-origin-when-cross-origin"], ["x-content-type-options", "nosniff"], ["cache-control", "public, max-age=0, must-revalidate"]]);
  const custom = new Set(); let applies = false;
  for (const line of (await readFile(path.join(folder, "_headers"), "utf8")).split("\n")) {
    if (!line.trim()) continue;
    if (!/^\s/.test(line)) { const rule = line.trim(); applies = rule.endsWith("*") ? pathname.startsWith(rule.slice(0, -1)) : rule === pathname; continue; }
    if (!applies) continue;
    const entry = line.trim();
    if (entry.startsWith("! ")) { const name = entry.slice(2).toLowerCase(); headers.delete(name); custom.delete(name); continue; }
    const cut = entry.indexOf(":"); const name = entry.slice(0, cut).toLowerCase(); const value = entry.slice(cut + 1).trim();
    headers.set(name, custom.has(name) ? `${headers.get(name)}, ${value}` : value); custom.add(name);
  }
  return Object.fromEntries(headers);
}

/** Answers one request from a built site folder. */
export async function answer(folder, request, response) {
  const url = new URL(request.url, "http://site"); const name = decodeURIComponent(url.pathname);
  const headers = await headersFor(folder, name);
  const send = async (status, file) => { response.writeHead(status, { ...headers, "content-type": TYPES[path.extname(file)] || "application/octet-stream" }); response.end(request.method === "HEAD" ? undefined : await readFile(file)); };
  const full = path.join(folder, name);
  if (path.relative(folder, full).startsWith("..") || name === "/_headers") return send(404, path.join(folder, "404.html"));
  if (name.endsWith(".html") && await isFile(full)) { response.writeHead(308, { ...headers, location: name.replace(/(index)?\.html$/, "") + url.search }); return response.end(); }
  for (const file of name.endsWith("/") ? [path.join(full, "index.html")] : [full, `${full}.html`]) if (await isFile(file)) return send(200, file);
  return send(404, path.join(folder, "404.html"));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../dist");
  for (const [id, port] of Object.entries(PORTS)) http.createServer((q, s) => answer(path.join(dist, id), q, s).catch((e) => { s.writeHead(500); s.end(String(e)); })).listen(port, "127.0.0.1");
  console.log("Cloudflare-like copy of dist/ at http://127.0.0.1:8080/");
}
