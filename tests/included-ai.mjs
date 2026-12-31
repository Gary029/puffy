// The AI that comes with the page, in a real browser, through the real server/worker.js. Claude is played by this file, so it costs nothing.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { startIncluded } from "./included-site.mjs";

const claude = { mode: "right", calls: [] }; const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("https://api.anthropic.com/")) return real(url, init);
  const body = JSON.parse(init.body); claude.calls.push(body);
  const mine = JSON.stringify(body.messages.findLast((m) => m.role === "user")); if (/PROVIDER DOWN/.test(mine)) return new Response('{"error":{"message":"private words"}}', { status: 400 });
  const answered = body.messages.at(-1).role === "tool"; const tool = body.tools?.find((t) => /get_machine_state/.test(t.function.name))?.function.name;
  const delta = tool && !answered ? { tool_calls: [{ index: 0, id: "toolu_1", type: "function", function: { name: tool, arguments: "{}" } }] } : { content: "The inlet filter is blocked." };
  return new Response(`data: ${JSON.stringify({ model: body.model, choices: [{ index: 0, delta, finish_reason: null }] })}\n\ndata: ${JSON.stringify({ choices: [{ index: 0, delta: {}, finish_reason: delta.content ? "stop" : "tool_calls" }] })}\n\ndata: [DONE]\n\n`);
};
const on = await startIncluded({ key: "stand-in-key" });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync), headless: true });
async function visit() {
  const context = await browser.createBrowserContext(); const page = await context.newPage(); await page.setViewport({ width: 1280, height: 900 }); page.asked = []; page.errors = [];
  page.on("pageerror", (e) => page.errors.push(String(e))); page.on("request", (r) => { if (r.url() === on.api && r.method() === "POST") page.asked.push(r); });
  await page.goto(on.home); await page.waitForSelector("#questions button"); return page;
}
const ask = async (page, text) => { await page.type("#ns-input", text); await page.click("#ns-send"); };
const chat = (page, words) => page.waitForFunction((w) => new RegExp(w).test(document.querySelector("#ns-msgs").innerText), { timeout: 15000 }, words);

const stories = {
  async "a visitor with no key types a question and gets an answer"() {
    const page = await visit(); assert.match(await page.$eval("#assistant-status", (n) => n.textContent), /Claude.*Leave out names and patient details/); assert.equal(await page.$eval(".model > summary", (n) => n.textContent), "Use your own AI key"); assert.equal(await page.$eval(".model", (n) => n.open), false);
    await ask(page, "What is wrong?"); await chat(page, "The inlet filter is blocked"); assert.equal(page.asked.length, 2); assert.ok(page.asked.every((r) => !r.headers().authorization), "the page has no key to send"); assert.ok(claude.calls.every((c) => c.model === "claude-haiku-5-5")); assert.deepEqual(page.errors, []);
  },
  async "ready questions use no AI"() {
    const page = await visit(); await page.evaluate(() => [...document.querySelectorAll("#questions button")].find((b) => b.textContent === "What's wrong?").click());
    await page.waitForFunction(() => /No AI used/.test(document.querySelector("#quick").textContent)); assert.equal(page.asked.length, 0);
  },
  async "a hospital's own manual can be read without a key, and says where the words go"() {
    const page = await visit(); const press = (t) => page.evaluate((w) => [...document.querySelectorAll("button")].find((b) => b.textContent === w && b.offsetParent).click(), t); await press("Add a manual"); await page.waitForSelector("#manual-file");
    const words = await page.$eval("dialog[open]", (n) => n.innerText); assert.doesNotMatch(words, /needs an AI key/); assert.match(words, /go to Claude.*Puffy's own server/);
    await new Promise((r) => setTimeout(r, 600)); await (await page.$("#manual-file")).uploadFile("sites/puffy/samples/embun-n1-manual.pdf"); await press("Read it"); for (let i = 0; i < 60 && !page.asked.length; i += 1) await new Promise((r) => setTimeout(r, 200)); assert.ok(page.asked.length, "the manual goes to the included AI"); assert.deepEqual(page.errors, []);
  },
  async "when Claude refuses, the visitor gets plain words and not the provider's"() {
    const page = await visit(); await ask(page, "PROVIDER DOWN"); await chat(page, "not answering now"); assert.doesNotMatch(await page.$eval("#ns-msgs", (n) => n.innerText), /private words/);
  },
  async "a visitor's own key goes to Anthropic, never to Puffy's server"() {
    const page = await visit(); await page.evaluate(() => { document.querySelector(".model").open = true; }); await page.type("#ns-key", "sk-ant-scripted-test-key"); await Promise.all([page.waitForNavigation(), page.evaluate(() => document.querySelector("#ns-apply").click())]); await page.waitForSelector("#questions button");
    const hosts = []; await page.setRequestInterception(true); page.on("request", (r) => { if (r.url().includes("anthropic.com")) { hosts.push(r.url()); r.respond({ status: 401, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" }, body: "{}" }); } else r.continue(); });
    await ask(page, "What is wrong?"); await page.waitForFunction(() => /⚠️/.test(document.querySelector("#ns-msgs").innerText), { timeout: 15000 }); assert.ok(hosts.length); assert.equal(page.asked.length, 0);
  },
};
let failed = 0;
try { await Promise.all(Object.entries(stories).map(async ([name, run]) => { try { await run(); console.log(`PASS ${name}`); } catch (e) { failed += 1; console.log(`FAIL ${name}\n  ${String(e.stack).split("\n").slice(0, 6).join("\n  ")}`); } })); } finally { await browser.close(); on.stop(); }
process.exit(failed ? 1 : 0);
