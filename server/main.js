// Runs worker.js on Google Cloud Run. One copy at most runs, so one counter in memory is enough.
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import worker, { LIMITS, Meter } from "./worker.js";

/** The daily counter, in memory. It starts again when the server has slept, so the spend limit on the key is the real limit on cost. */
export function meter() {
  const kept = new Map(); const one = new Meter({ storage: { get: async (k) => structuredClone(kept.get(k)), put: async (k, v) => { kept.set(k, structuredClone(v)); } } });
  let line = Promise.resolve(); // one call at a time, so two calls at once are never counted as one
  return { idFromName: (n) => n, get: () => ({ fetch: (url, init) => (line = line.then(() => one.fetch(new Request(url, init)))) }) };
}

/** One home has a huge number of IPv6 addresses, all with the same first half. They count as one visitor. */
export function visitor(address) {
  if (!address.includes(":") || address.includes(".")) return address;
  const [head, tail] = address.toLowerCase().split("::").map((h) => h.split(":").filter(Boolean)); const all = tail ? [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail] : head;
  return all.slice(0, 4).map((h) => h.replace(/^0+(?=.)/, "")).join(":");
}

export function serve(env, port, host) {
  const sites = String(env.SITE).split(",").map((o) => o.trim());
  const server = createServer({ requestTimeout: 30_000 }, async (q, s) => {
    try {
      // A stranger's text is not read at all, and a long one only until it is too long.
      const chunks = []; let size = 0; const read = q.method === "POST" && sites.includes(q.headers.origin);
      if (read) for await (const c of q.iterator({ destroyOnReturn: false })) { chunks.push(c); size += c.length; if (size > LIMITS.body * 4) break; }
      if (!read || size > LIMITS.body * 4) s.setHeader("Connection", "close");
      const stop = new AbortController(); s.on("close", () => stop.abort()); // the visitor left, so Claude can stop too
      // Google adds the real address last. Anything before it was written by the caller.
      const from = String(q.headers["x-forwarded-for"] || q.socket.remoteAddress).split(",").at(-1).trim();
      const headers = new Headers({ "X-Visitor": visitor(from) }); if (q.headers.origin) headers.set("Origin", q.headers.origin);
      const reply = await worker.fetch(new Request(`http://server${q.url}`, { method: q.method, headers, signal: stop.signal, body: ["GET", "HEAD"].includes(q.method) ? undefined : Buffer.concat(chunks) }), env);
      s.writeHead(reply.status, Object.fromEntries(reply.headers)); if (reply.body) Readable.fromWeb(reply.body).on("error", () => s.destroy()).pipe(s); else s.end();
    } catch { if (!s.headersSent) s.writeHead(500); s.end(); }
  });
  return new Promise((r) => server.listen(port, host, () => r(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { SITE, MODEL, OPEN_UNTIL, PORT = 8080 } = process.env; const ANTHROPIC_API_KEY = (process.env.ANTHROPIC_API_KEY || "").replace(/[^\x21-\x7e]/g, ""); // a pasted key can bring a line end with it
  if (Number(process.env.VISITOR_LIMIT) > 0) LIMITS.visitor = Number(process.env.VISITOR_LIMIT); // our own test asks more than one visitor may
  await serve({ SITE, MODEL, OPEN_UNTIL, ANTHROPIC_API_KEY, METER: meter() }, PORT); console.log(`Puffy's AI server is ready. ${ANTHROPIC_API_KEY ? ANTHROPIC_API_KEY.startsWith("sk-ant-") && ANTHROPIC_API_KEY.length > 80 ? "The key has the right form." : `The key looks wrong: ${ANTHROPIC_API_KEY.length} characters${ANTHROPIC_API_KEY.startsWith("sk-ant-") ? "" : ", and it does not start with sk-ant-"}.` : "It has no key."}`); // never the key itself
}
