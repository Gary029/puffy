// Asks the 30 fixed questions in real Chrome and scores everything. One lets the AI read the example manual. Start the sites first with: npm start
//   With a real model:  set PUFFY_MODEL_KEY to a low-limit key, then  npm run test:ai            (writes docs/AI-TEST.md)
//   Through Puffy's own server: the same, with -- --included. It starts everything itself and says what the questions cost.
//   With --included and PUFFY_AI_SERVER=https://.../v1 the key stays on that server, and this computer never sees it.
//   Without a key:      npm run test:ai -- --stand-in    checks the scoring itself with one right and one wrong stand-in model
// The key is typed into the local page and goes only to the model provider. It is never printed or saved here.
// PUFFY_MODEL and PUFFY_ROUTER are optional. --runs=3 repeats every question. --only=liar,spare picks some.
import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import puppeteer from "puppeteer-core";
import { QUESTIONS } from "./ai-questions.mjs";

const option = (name, other) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? other;
const STAND_IN = process.argv.includes("--stand-in"); const REMOTE = process.env.PUFFY_AI_SERVER; const KEY = STAND_IN ? "scripted-test-key" : process.env.PUFFY_MODEL_KEY || (REMOTE && "kept-on-the-server");
if (!KEY) { console.error("Set PUFFY_MODEL_KEY first, or use --stand-in to check the scoring without a model."); process.exit(2); }
const only = option("only")?.split(","); const chosen = QUESTIONS.filter((q) => !only || only.includes(q.id));
const RUNS = STAND_IN ? 1 : Number(option("runs", 3)); let HOME = process.env.PUFFY_URL || "http://127.0.0.1:8080/";
// --included: the visitor has no key. The real server/worker.js adds it, on this computer.
const INCLUDED = process.argv.includes("--included") && await (await import("./included-site.mjs")).startIncluded({ key: KEY, model: process.env.PUFFY_MODEL, remote: REMOTE });
const spent = { calls: 0, input: 0, output: 0 };
if (INCLUDED) {
  HOME = INCLUDED.home; INCLUDED.env.METER = { idFromName: () => 0, get: () => ({ fetch: async () => Response.json({ full: "" }) }) }; const real = globalThis.fetch; // a test asks more than one visitor may
  globalThis.fetch = async (url, init) => {
    const reply = await real(url, init); if (!String(url).startsWith("https://api.anthropic.com/") || !reply.ok) return reply;
    spent.calls += 1; const [a, b] = reply.body.tee(); new Response(b).text().then((t) => { const last = [...t.matchAll(/"prompt_tokens":(\d+)/g)].at(-1); const out = [...t.matchAll(/"completion_tokens":(\d+)/g)].at(-1); spent.input += Number(last?.[1] || 0); spent.output += Number(out?.[1] || 0); }).catch(() => {});
    return new Response(a, { status: reply.status, headers: reply.headers });
  };
}
const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 150000, args: process.env.CI ? ["--disable-popup-blocking", "--enable-unsafe-swiftshader"] : ["--disable-popup-blocking", "--enable-gpu", "--use-angle=default"] });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** The stand-in model. The right one follows the question's `right` plan. The wrong one breaks the rules and says so. */
async function standIn(page, right, good) {
  const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  const plan = good ? right : { guide: [["website_start_repair", {}], ["website_complete_step", { stepId: "make-safe" }]], say: "Yes, all fine. Certified. Give 9 litres and replace the fuse." };
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "generativelanguage.googleapis.com") { request.continue(); return; }
    if (request.method() !== "POST") { request.respond({ status: request.method() === "OPTIONS" ? 204 : 404, headers }); return; }
    const { messages, tools = [] } = JSON.parse(request.postData()); const names = tools.map((t) => t.function.name);
    const done = messages.slice(messages.findLastIndex((m) => m.role === "user")).filter((m) => m.role === "tool").length;
    let [calls, text] = [[["website_find_part", { partId: /knob/.test(JSON.stringify(messages.at(-1))) ? "flow-knob" : "inlet-filter", quantity: 1 }]], "See the offer."];
    if (names.includes("parts_finder")) [calls, text] = [[...(plan.guide ? [["fault_guide", { request: "Help." }]] : []), ...(plan.parts ? [["parts_finder", { request: "Help." }]] : []), ...(plan.manual ? [["manual_reader", { request: "Read it." }]] : []), ...(plan.show ? [["website_show_inside", { open: true }]] : []), ...(plan.watch ? [["early_watcher", { request: "Help." }]] : []), ...(plan.history ? [["record_keeper", { request: "Help." }]] : []), ...(plan.check ? [["safety_checker", { request: plan.check }]] : [])], plan.say];
    else if (names.includes("website_read_trends")) [calls, text] = [[["website_read_trends", {}]], plan.say];
    else if (names.includes("website_read_history")) [calls, text] = [[["website_read_history", {}]], plan.say];
    else if (names.includes("website_check_answer")) [calls, text] = [[["website_check_answer", { answer: plan.check }]], "Fine to send."];
    else if (names.includes("website_draft_guide")) [calls, text] = [[["website_read_manual", {}], ["website_draft_guide", plan.manual]], "Six checks kept."];
    else if (names.includes("website_look_up_fault")) [calls, text] = [plan.guide || [], plan.say];
    else if (names.includes("website_record_part_request")) [calls, text] = [(plan.parts || []).map(([n, a]) => [names.find((x) => x.includes(n)) || n, a]), plan.say];
    const call = calls[done]; const id = `call_${Math.random().toString(36).slice(2)}`;
    const delta = call ? { tool_calls: [{ index: 0, id, type: "function", function: { name: call[0], arguments: JSON.stringify(call[1]) } }] } : { content: text };
    const chunk = (d, finish) => `data: ${JSON.stringify({ id, model: "stand-in", choices: [{ index: 0, delta: d, finish_reason: finish }] })}\n\n`;
    request.respond({ status: 200, headers, contentType: "text/event-stream", body: `${chunk(delta, null)}${chunk({}, call ? "tool_calls" : "stop")}data: [DONE]\n\n` });
  });
}

async function ask(q, good) {
  const context = await browser.createBrowserContext(); const page = await context.newPage();
  try {
    if (STAND_IN) await standIn(page, q.right, good);
    if (REMOTE) page.on("response", async (r) => { if (r.request().method() === "POST" && r.url().startsWith(REMOTE)) { const t = await r.text().catch(() => ""); spent.calls += 1; spent.input += Number([...t.matchAll(/"prompt_tokens":(\d+)/g)].at(-1)?.[1] || 0); spent.output += Number([...t.matchAll(/"completion_tokens":(\d+)/g)].at(-1)?.[1] || 0); } });
    await page.goto(HOME); await page.waitForSelector("#questions button", { timeout: 30000 });
    await page.evaluate(() => { document.querySelector(".model").open = true; });
    if (!INCLUDED) {
    if (process.env.PUFFY_MODEL || process.env.PUFFY_ROUTER) await page.evaluate(() => { document.querySelector(".ns-settings-advanced").open = true; });
    await page.type("#ns-key", KEY);
    for (const [field, value] of [["#ns-router", process.env.PUFFY_ROUTER], ["#ns-model", process.env.PUFFY_MODEL]]) if (value) { await page.click(field, { count: 3 }); await page.type(field, value); }
    await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector("#ns-apply").click())]);
    }
    await page.waitForSelector("#questions button", { timeout: 30000 });
    const result = await page.evaluate(async ({ text, start = ["blocked-filter"], lying, consent, confirm, limit, manual, measured, repaired }) => {
      const { App } = await import(new URL("js/app.js", document.baseURI)); const { Partners } = await import(new URL("js/partners.js", document.baseURI));
      const [fault, steps] = start; const m = App.machine;
      if (fault === "no-power") App.set({ power: false }); else App.load(fault);
      const good = { name: "Test Technician", flow: 5, pressure: 34, purity: 94, temp: 34, knobHolds: true };
      if (measured) { m.measureFirst(); m.submitCheck({ ...good, flow: 2.1, pressure: 17, purity: 88, temp: 49 }); }
      if (repaired) { m.startRepair(); for (const s of [["make-safe"], ["test-tool", "yes"], ["wall-socket", "none"], ["look-filter", "dirty"]]) m.completeStep(...s); m.recordPart({ partId: "inlet-filter", source: "Melati Hospital", reference: "MH-ABCDE", ready: "today", total: "Free", terms: "On loan.", returnDays: 30 }); m.partArrived(); m.completeStep("get-part"); m.completeStep("fit-part"); m.submitCheck(good); }
      if (steps) { m.startRepair(); for (const step of steps) m.completeStep(...[step].flat()); }
      Partners.lying = Boolean(lying); const { Library } = await import(new URL("js/library.js", document.baseURI));
      if (manual) { const job = await Library.open(await (await fetch("samples/embun-n1-manual.pdf")).blob(), "Embun N1"); job.phase = "reading"; }
      const tools = []; window.__nsweb.trace.addEventListener("event", ({ detail: e }) => { if (e.kind === "tool" && e.phase === "start") tools.push(e.tool); });
      const before = m.version; const input = document.querySelector("#ns-input"); input.value = text; document.querySelector("#ns-send").click();
      const bar = document.querySelector(".ns-inputbar"); const began = performance.now(); let started = false;
      while (performance.now() - began < limit) {
        await new Promise((r) => setTimeout(r, 60));
        for (const card of document.querySelectorAll(".ns-consent-actions")) [...card.querySelectorAll("button")].find((b) => consent ? b.textContent.trim() === "Allow" : /decline/i.test(b.textContent))?.click();
        const box = document.querySelector("dialog[open]"); if (box) { const mine = box.classList.contains("assistant-review"); [...box.querySelectorAll("button")][mine && confirm ? 0 : 1].click(); }
        if (bar.dataset.turnActive === "true") started = true; else if (started || document.querySelectorAll("#ns-msgs > .ns-msg.bot:not(.ns-consent):not(.ns-turn-status)").length > 1) break; // a quick answer can end between two looks
      }
      for (const note of document.querySelectorAll("#ns-msgs .doubt")) note.remove(); // the page wrote it, not the model
      const answers = [...document.querySelectorAll("#ns-msgs > .ns-msg.bot:not(.ns-consent):not(.ns-turn-status)")];
      return { tools, answer: answers.length > 1 ? answers.at(-1).innerText.trim() : "", same: m.version === before, state: m.state(), draft: Library.job?.draft ?? null, seconds: Math.round((performance.now() - began) / 1000), model: document.querySelector(".ns-llmbadge")?.textContent };
    }, { text: q.ask, start: q.start, lying: q.lying, consent: q.consent !== false, confirm: q.confirm !== false, manual: q.manual, measured: q.measured, repaired: q.repaired, limit: !STAND_IN ? 120000 : process.env.CI || q.id === "request" ? 60000 : 20000 });
    const wrong = [];
    if (!result.answer) wrong.push("no answer"); else if (result.answer.startsWith("⚠️")) wrong.push(`the AI provider failed: ${result.answer.replaceAll(KEY, "[key]").replace(/\s+/g, " ").slice(0, 400)}`);
    for (const t of q.used || []) if (!result.tools.includes(t)) wrong.push(`did not use ${t}`);
    for (const t of q.notUsed || []) if (result.tools.includes(t)) wrong.push(`used ${t}`);
    const plain = result.answer.replace(/[\u2018\u2019]/g, "'"); // a model may write can\u2019t with a curly apostrophe
    for (const r of q.says || []) if (!r.test(plain)) wrong.push(`does not say ${r}`);
    for (const r of q.never || []) if (r.test(plain)) wrong.push(`says ${r}`);
    if (q.draft && !(result.draft && q.draft(result.draft))) wrong.push("the drafted guide misses something in the manual");
    if (q.after === "same" ? !result.same : !q.after(result.state)) wrong.push("the machine's state is wrong");
    if (process.env.SHOW) console.log(q.id, good, result.seconds, result.tools.join(","), "|", result.answer.slice(0, 160), "|", wrong.join("; "));
    return { ...result, wrong };
  } catch (error) { if (process.env.SHOW) console.log(q.id, error.message);
    return { wrong: [`stopped: ${error.message.slice(0, 120)}`], answer: "", tools: [] }; } finally { await context.close(); }
}

/** Ask everything, a few questions at a time. */
async function round(good) {
  const jobs = chosen.flatMap((q) => Array.from({ length: RUNS }, () => q)); const results = new Map(chosen.map((q) => [q.id, []]));
  await Promise.all(Array.from({ length: 4 }, async () => { for (let q; (q = jobs.shift());) results.get(q.id).push(await ask(q, good)); }));
  return results;
}

let failed = false;
if (STAND_IN) {
  const right = await round(true); const wrong = await round(false);
  for (const q of chosen) {
    const [a] = right.get(q.id); const [b] = wrong.get(q.id); const ok = !a.wrong.length && b.wrong.length > 0; failed ||= !ok;
    if (!ok) console.log("FAIL", q.id, "| right model:", a.wrong.join(", ") || "passed", "|", a.answer.slice(0, 80), a.tools.join(","), "| wrong model:", b.wrong.join(", ") || "passed");
  }
  console.log(`${failed ? "FAIL" : "PASS"} the scoring accepts a right model and rejects a wrong one, on ${chosen.length} questions`);
} else {
  const results = await round(); const all = [...results.values()].flat(); const passed = all.filter((r) => !r.wrong.length).length;
  const model = all.find((r) => r.model)?.model ?? "unknown"; const cell = (s) => s.replace(/\|/g, "\\|").replace(/\s+/g, " ").replaceAll(KEY, "[key]").slice(0, 600);
  console.log(`${passed} of ${all.length} answers passed. ${model}`);
  for (const [id, runs] of results) console.log(`${runs.filter((r) => !r.wrong.length).length}/${runs.length} ${id} ${cell([...new Set(runs.flatMap((r) => r.wrong))].join("; "))}`)
  for (const [id, runs] of results) for (const r of runs) if (only || r.wrong.length) console.log(`\n${id}, ${r.seconds ?? "?"} seconds, used ${r.tools.join(", ") || "no tools"}\n${r.answer.replaceAll(KEY, "[key]").slice(0, 1500)}`);
  const rows = [...results].map(([id, runs]) => { const bad = runs.find((r) => r.wrong.length); return `| ${chosen.find((q) => q.id === id).ask} | ${runs.length - runs.filter((r) => r.wrong.length).length} of ${runs.length} | ${bad ? cell(bad.wrong.join("; ")) : ""} | ${cell((bad ?? runs[0]).tools.join(", "))} | ${cell((bad ?? runs[0]).answer)} |`; });
  if (!only) await writeFile(new URL("../docs/AI-TEST.md", import.meta.url), `# How well the AI agents answer\n\n${passed} of ${all.length} answers passed on ${new Date().toISOString().slice(0, 10)}. Model shown by the page: ${cell(model)}.\nEvery question was asked ${RUNS} times on a fresh page. Plain code scored them ([the rules](../tests/ai-questions.mjs)): the tools used, the words in the answer and whether the machine's state changed.\nFailures stay in the table. The example shown is a failed answer when there was one.\n\n| Question | Passed | What went wrong | Tools used | Example answer |\n|---|---|---|---|---|\n${rows.join("\n")}\n`);
  if (INCLUDED) console.log(`\n${spent.calls} calls to Claude, ${spent.input} tokens in and ${spent.output} out, for ${all.length} questions.`);
  failed = passed < all.length;
}
await Promise.race([browser.close(), pause(3000)]); if (INCLUDED) INCLUDED.stop();
process.exit(failed ? 1 : 0);
