// The small server between our four pages and Claude. It keeps the AI key secret, so a visitor needs none.
// main.js runs it on Google Cloud Run. The key comes from Secret Manager and is never in this repository.
import AGENTS from "./agents.json" with { type: "json" }; // made by scripts/agent-list.mjs
const CLAUDE = "https://api.anthropic.com/v1/chat/completions";
export const LIMITS = { visitor: 120, everyone: 800, body: 200_000, messages: 80, tools: 40, answer: 8000, visitorText: 3_000_000, everyoneText: 15_000_000 }; // calls a day, characters, tokens, and characters a day. One question is about 3 to 12 calls of about 7,000 to 16,000 characters.

/** Counts today's calls. One counter for the whole site, so the daily limit holds wherever a visitor is. */
export class Meter {
  constructor(state) { this.storage = state.storage; }
  async fetch(request) {
    const { day, who, back, size = 0 } = await request.json(); let today = await this.storage.get("today");
    if (today?.day !== day) today = { day, total: 0, text: 0, by: {}, textBy: {} };
    if (back) { if (today.by[who]) { today.total -= 1; today.by[who] -= 1; today.text -= size; today.textBy[who] -= size; await this.storage.put("today", today); } return Response.json({ full: "" }); } // Claude did not answer, so the call does not count
    const mine = today.by[who] || 0; const text = today.textBy[who] || 0;
    const full = today.total >= LIMITS.everyone || today.text + size > LIMITS.everyoneText ? "everyone" : mine >= LIMITS.visitor || text + size > LIMITS.visitorText ? "visitor" : "";
    if (!full) { today.total += 1; today.by[who] = mine + 1; today.text += size; today.textBy[who] = text + size; await this.storage.put("today", today); }
    return Response.json({ full });
  }
}

/** A tool call that was cut off is not JSON, and Claude then refuses the whole chat. The page has already told the agent that the call failed. */
const whole = (args) => { try { JSON.parse(args); return args; } catch { return "{}"; } };

/** Only the fields a chat needs, so nobody can pick another model, a longer answer or a paid extra. Returns null when the request is not a chat. */
export function clean(input, model) {
  const { messages, tools } = input || {}; const text = (c) => c == null || typeof c === "string" || (Array.isArray(c) && c.every((p) => p?.type === "text" && typeof p.text === "string"));
  if (!Array.isArray(messages) || !messages.length || messages.length > LIMITS.messages) return null;
  if (!messages.every((m) => ["system", "developer", "user", "assistant", "tool"].includes(m?.role) && text(m.content))) return null;
  if (tools !== undefined && (!Array.isArray(tools) || tools.length > LIMITS.tools || !tools.every((t) => t?.type === "function" && typeof t.function?.name === "string"))) return null;
  return {
    model, stream: true, stream_options: { include_usage: true }, max_tokens: LIMITS.answer,
    messages: messages.map(({ role, content, tool_calls, tool_call_id }) => ({ role, content: content ?? "", ...(tool_calls?.length ? { tool_calls: tool_calls.map(({ id, function: f }) => ({ id, type: "function", function: { name: f?.name, arguments: whole(f?.arguments) } })) } : {}), ...(tool_call_id ? { tool_call_id } : {}) })),
    ...(tools?.length ? { tools: tools.map(({ function: f }) => ({ type: "function", function: { name: f.name, description: f.description, parameters: f.parameters } })), tool_choice: "auto" } : {}),
  };
}

/** A program can pretend to be our page, but it cannot bring its own instructions: the first message must be the exact text of one of our agents, and there is no second one. */
export async function ours(messages) {
  const [first, ...rest] = messages; if (first.role !== "system" || typeof first.content !== "string" || rest.some((m) => ["system", "developer"].includes(m.role))) return false;
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(first.content.replaceAll("\r\n", "\n"))); return AGENTS.includes([...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join(""));
}

/** The visitor's address is never stored: only a short code made from it, which changes every day. */
async function code(day, address) { const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day} ${address}`)); return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join(""); }

export default {
  async fetch(request, env) {
    const from = request.headers.get("Origin"); const sites = String(env.SITE).split(",").map((s) => s.trim()).filter(Boolean); // SITE: our own pages, with commas between them
    const cors = { "Access-Control-Allow-Origin": from, Vary: "Origin" }; // only sent after the check below
    // The toolkit shows a plain-text refusal to the visitor as it is.
    const refuse = (status, words) => new Response(`${words} The buttons still work, or add your own AI key under "Use your own AI key".`, { status, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } });
    if (!from || !sites.includes(from)) return new Response("This address only answers Puffy and its three partner sites.", { status: 403 });
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "86400" } });
    if (request.method !== "POST" || new URL(request.url).pathname !== "/v1/chat/completions") return refuse(404, "There is nothing here.");
    if (!env.ANTHROPIC_API_KEY || (env.OPEN_UNTIL && !(Date.now() <= Date.parse(env.OPEN_UNTIL)))) return refuse(503, "Puffy's own AI is switched off.");
    const raw = await request.text(); if (raw.length > LIMITS.body) return refuse(413, "That is too long for Puffy's own AI.");
    let body = null; try { body = clean(JSON.parse(raw), env.MODEL); } catch { /* not JSON */ }
    if (!body) return refuse(400, "Puffy's own AI could not read that.");
    if (!(await ours(body.messages))) return refuse(403, "Puffy's own AI only answers Puffy's own agents. Reload the page and try again.");
    const day = new Date().toISOString().slice(0, 10); const who = await code(day, request.headers.get("X-Visitor") || "unknown");
    const count = async (back) => (await (await env.METER.get(env.METER.idFromName("puffy")).fetch("https://meter/", { method: "POST", body: JSON.stringify({ day, who, back, size: raw.length }) })).json()).full; const full = await count();
    if (full) return refuse(429, full === "visitor" ? "You have used today's share of Puffy's own AI." : "Puffy's own AI is used up for today. Everyone who visits shares it.");
    let reply; try { reply = await fetch(CLAUDE, { method: "POST", signal: request.signal, headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.ANTHROPIC_API_KEY}` }, body: JSON.stringify(body) }); } catch { if (!request.signal.aborted) await count(true); return refuse(502, "Puffy could not reach its AI. Try again in a minute."); }
    if (reply.ok) return new Response(reply.body, { headers: { ...cors, "Content-Type": "text/event-stream", "Cache-Control": "no-store" } });
    await count(true);
    console.warn(`Claude answered ${reply.status}: ${(await reply.text()).slice(0, 300)}`); // for the owner's log only
    return refuse(502, reply.status === 429 || reply.status === 529 ? "Puffy's AI is busy. Try again in a minute." : "Puffy's own AI is not answering now.");
  },
};
