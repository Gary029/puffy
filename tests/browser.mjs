// Drives the four running sites in real Chrome. Start them first with: npm start
// PUFFY_URL and CHROME_ARGS (split by |) point it at another copy; tests/hosting.mjs uses them.
// Set CHROME to the browser's path if it is not in the usual place, SHOTS to save pictures.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { DRAFT } from "../sites/puffy/js/example.js";

const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 20000, args: ["--disable-popup-blocking", "--enable-features=WebMCP", ...(process.env.CHROME_ARGS?.split("|") || []), ...(process.env.CI ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu", "--use-angle=default"])] });
const HOME = process.env.PUFFY_URL || "http://127.0.0.1:8080/";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const press = async (page, text) => {
  await page.waitForFunction((t) => [...document.querySelectorAll("button")].some((b) => b.textContent === t && b.offsetParent), { timeout: 12000, polling: 100 }, text);
  const button = await page.evaluateHandle((t) => [...document.querySelectorAll("button")].reverse().find((b) => b.textContent === t && b.offsetParent), text);
  await page.bringToFront();
  // Click only once the page has stopped scrolling, as a person would. A click during a smooth scroll lands beside the button.
  await button.evaluate(async (b) => { for (let last = null, still = 0; still < 3;) { const { top, bottom } = b.getBoundingClientRect(); still = top === last ? still + 1 : 0; last = top; if (still === 2 && (top < 0 || bottom > innerHeight)) { b.scrollIntoView({ block: "center", behavior: "instant" }); still = 0; } await new Promise((r) => setTimeout(r, 40)); } });
  if (await button.evaluate((b) => Boolean(b.closest(".ask, .assistant-review, #now .offers")))) await pause(520); // a click right after a window opens is ignored on purpose
  await button.click(); await pause(520); // a second click sooner than this is ignored on purpose
};
const title = (page) => page.$eval("#now-title", (n) => n.textContent);
const shot = async (page, name) => { if (SHOTS) { await page.bringToFront(); await pause(1800); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

/** Open Puffy and choose what the technician sees. `see` null stays on the first question. */
async function visit(width = 1440, height = 900, see = "The air is weak") {
  const context = await browser.createBrowserContext(); const page = await context.newPage();
  await page.setViewport({ width, height });
  page.partnerHits = []; page.errors = [];
  page.on("request", (r) => { const { hostname } = new URL(r.url()); if (hostname !== new URL(HOME).hostname && /^localhost$|\.test$/.test(hostname)) page.partnerHits.push(r.url()); });
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fda\.gov|Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(HOME, { waitUntil: "load" });
  await page.waitForSelector("#stage canvas"); await page.waitForSelector("#now-title"); if (see) await press(page, see);
  return { context, page };
}
async function requestIn(context, page, name, confirm = true) {
  const opened = new Promise((resolve) => context.once("targetcreated", resolve));
  await press(page, `Request from ${name}`);
  const window = await (await opened).page();
  await window.waitForSelector("#name", { timeout: 15000 });
  if (!confirm) { await press(window, "Cancel"); return; }
  await press(window, "Request this part");
  assert.equal(await window.$eval("#name-error", (n) => n.textContent), "Enter your name.");
  await window.type("#name", "Test Technician"); await window.type("#department", "Ward 3");
  if (/Melati/.test(name)) { await window.setViewport({ width: 700, height: 600 }); assert.ok(await window.$eval("[type=submit]", (b) => b.getBoundingClientRect().bottom <= innerHeight), "the button is in view"); }
  await shot(window, `window-${name.split(" ")[0].toLowerCase()}`);
  await press(window, "Request this part");
}

const said = (page, words) => page.waitForFunction((w) => document.querySelector("#ns-msgs").textContent.includes(w) && document.querySelector(".ns-inputbar").dataset.turnActive === "false", { timeout: 15000, polling: 100 }, words);
/** Stand in for the AI model: Puffy opens the machine, or asks the hospital, whose own agent then looks up the part. */
async function scriptedModel(page, draft) {
  const asked = []; const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "generativelanguage.googleapis.com") { request.continue(); return; }
    if (request.method() !== "POST") { request.respond({ status: request.method() === "OPTIONS" ? 204 : 404, headers }); return; }
    const { messages, tools = [] } = JSON.parse(request.postData()); const names = tools.map((t) => t.function.name); asked.push(names);
    const asker = messages.findLastIndex((m) => m.role === "user"); const spare = /spare/.test(JSON.stringify(messages[asker])); const done = messages.length - 1 - asker > 0 ? messages.slice(asker + 1).filter((m) => m.role === "tool").length : 0;
    const need = '{"request":"Who has a spare?"}'; const hospital = names.find((n) => n.includes("melati"));
    // What each agent does, call by call, and then says.
    const reads = /Read the manual/.test(JSON.stringify(messages[asker]));
    const [calls, text] = names.includes("website_draft_guide") ? [[["website_read_manual", {}], ["website_draft_guide", draft]], "Drafted."] : names.includes("parts_finder") && reads ? [[["manual_reader", { request: "Read it." }]], "I drafted a guide. Please compare each line with the manual."] : names.includes("parts_finder") ? spare ? [[["parts_finder", JSON.parse(need)]], "Melati Hospital can lend one today."] : [[["fault_guide", { request: "What is wrong?" }], ["website_show_inside", { open: true }]], "The inlet filter looks blocked. Flow and pressure are low."]
      : names.includes("website_look_up_fault") ? [[["website_get_machine_state", {}]], "The inlet filter looks blocked."]
      : hospital ? [[[hospital, { request: "Can you supply 1 inlet filter (inlet-filter)? A spare is needed today." }]], "Melati Hospital lends one today."]
      : [[["website_find_part", { partId: "inlet-filter", quantity: 1 }]], "We can lend one today, free, for 30 days."];
    const call = calls[done];
    const delta = call ? { tool_calls: [{ index: 0, id: `call_${asked.length}`, type: "function", function: { name: call[0], arguments: JSON.stringify(call[1]) } }] } : { content: text };
    const chunk = (d, finish) => `data: ${JSON.stringify({ id: "scripted", model: "scripted", choices: [{ index: 0, delta: d, finish_reason: finish }] })}\n\n`;
    request.respond({ status: 200, headers, contentType: "text/event-stream", body: `${chunk(delta, null)}${chunk({}, call ? "tool_calls" : "stop")}data: [DONE]\n\n` });
  });
  return asked;
}

const stories = {
  async "first question: nothing is claimed, an alarm is measured first, and a reload loses nothing"() {
    const { page } = await visit(1440, 900, null); const ready = () => Promise.all([page.waitForSelector("#stage canvas"), page.waitForSelector("#questions button")]);
    assert.equal(await title(page), "What do you see?"); assert.equal(await page.$eval("#status", (n) => n.textContent), "Not checked yet"); assert.match(await page.$eval("#now", (n) => n.textContent), /hospital technicians/); assert.equal(await page.$eval("#readings", (n) => n.innerText.trim()), "", "no reading is shown before anyone measured");
    await press(page, "An alarm sounds, or I am not sure"); assert.equal(await title(page), "Which alarm is it?"); assert.match(await page.$eval("#now .notice", (n) => n.textContent), /another oxygen source/);
    await press(page, "Air, but low oxygen"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings"); assert.equal(await title(page), "Air comes out, but not enough oxygen.");
    await press(page, "Start the repair"); await press(page, "Done"); assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 2 of/);
    await page.reload(); await ready(); assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 2 of/, "the repair goes on where it stopped"); assert.match(await page.$eval("#records-title", (n) => n.textContent), /: 1$/); assert.match(await page.$eval("#records-list", (n) => n.textContent), /Low oxygen.*Dewi Test.*Demo readings/i);
    assert.match(await page.$eval("#fleet-list li", (n) => n.textContent), /OC-04.*Out of use.*Low oxygen. Step 2 of/); await shot(page, "50-fleet");
    await press(page, "Start again"); await press(page, "Go on with it"); assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 2 of/); await press(page, "Start again"); await press(page, "Start again"); assert.equal(await title(page), "What do you see?");
    await press(page, "Delete them"); await press(page, "Keep them"); assert.match(await page.$eval("#records-title", (n) => n.textContent), /: 1$/); await press(page, "Delete them"); await pause(520); await page.evaluate(() => [...document.querySelectorAll("dialog[open] button")].find((b) => b.textContent === "Delete them").click()); await pause(300); assert.match(await page.$eval("#records-title", (n) => n.textContent), /: 0$/);
    await page.reload(); await ready(); assert.equal(await title(page), "What do you see?"); assert.deepEqual(page.errors, []);
  },
  async "all machines: a hospital's own readings take the place of the made-up ones"() {
    const { page } = await visit(1440, 900, null); const units = () => page.$$eval("#fleet-list .who b", (n) => n.map((b) => b.textContent)); assert.deepEqual(await units(), ["OC-02", "OC-07", "OC-05", "OC-09", "OC-04", "SP-02"]);
    const file = path.join(tmpdir(), `puffy-fleet-${process.pid}.csv`); const send = async (text) => { writeFileSync(file, text); await (await page.$("#fleet-file")).uploadFile(file); await press(page, "Use this file"); };
    await press(page, "Use your own readings"); await send("hello"); assert.match(await page.$eval("dialog[open] .notice", (n) => n.textContent), /no readings/);
    const rows = Array.from({ length: 30 }, (_, i) => `<b>W-1</b>,2026-12-${String(i + 1).padStart(2, "0")},${(36 - i * 0.15).toFixed(2)},93`); await send(["machine,date,pressure,oxygen", ...rows, "W-2,someday,1,1"].join("\n")); rmSync(file);
    await page.waitForFunction(() => /1 row was left out/.test(document.querySelector("#fleet-about").textContent), { timeout: 5000, polling: 100 }); assert.deepEqual((await units())[0], "<b>W-1</b>", "a name from a file is only text"); assert.match(await page.$eval("#fleet-about", (n) => n.textContent), /your own file/);
    await page.reload(); await page.waitForSelector("#questions button"); assert.equal((await units()).length, 1, "no demo machines in the hospital's own list"); await press(page, "Back to the demo readings"); assert.equal((await units()).length, 6);
    await page.evaluate(() => document.querySelector('[aria-label="Check or repair SP-02"]').click()); await pause(700); assert.match(await title(page), /^What does the /); assert.deepEqual(page.errors, []);
  },
  async "a hospital's own 40 machines: a low one is flagged, repaired and recorded under its own name"() {
    const { page } = await visit(390, 844, null); const ready = () => Promise.all([page.waitForSelector("#stage canvas"), page.waitForSelector("#questions button")]); const file = path.join(tmpdir(), `puffy-own-${process.pid}.csv`); const day = new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10); const rows = Array.from({ length: 40 }, (_, i) => `ICU-${String(i + 1).padStart(3, "0")},${day},${i === 30 ? 22 : 35},94,${day}`);
    await press(page, "Use your own readings"); writeFileSync(file, `machine,date,pressure,oxygen,last service\n${rows.join("\n")}`); await (await page.$("#fleet-file")).uploadFile(file); await press(page, "Use this file"); await page.waitForFunction(() => /^40 machines. 1 needs work/.test(document.querySelector("#fleet-about").textContent), { timeout: 5000, polling: 100 });
    assert.equal(await page.$$eval("#fleet-list li", (n) => n.length), 8, "a long list stays short on a phone"); assert.match(await page.$eval("#fleet-list li", (n) => n.textContent), /ICU-031.*Pressure is 22 kPa, below 31 kPa/); await shot(page, "54-own-fleet");
    await press(page, "What breaks next?"); assert.match(await page.$eval("#quick li", (n) => n.textContent), /ICU-031.*22 kPa/, "the chat and the list agree");
    await page.type("#fleet-find", "031"); assert.equal(await page.$$eval("#fleet-list li", (n) => n.length), 1); await pause(520); await page.evaluate(() => document.querySelector("#fleet-list button").click()); await pause(700);
    assert.equal(await page.$eval("#unit", (n) => n.textContent), "You are at ICU-031."); await press(page, "The air is weak"); assert.equal(await page.$eval("#readings", (n) => n.hidden), true, "no example numbers on a real machine"); await shot(page, "55-own-machine");
    await press(page, "Start the repair"); await press(page, "Done"); await page.reload(); await ready(); assert.equal(await page.$eval("#unit", (n) => n.textContent), "You are at ICU-031."); assert.match(await page.$eval("#records-list summary", (n) => n.textContent), /ICU-031, blocked inlet filter/);
    await press(page, "Oxygen machine"); assert.equal(await page.$eval("#unit", (n) => n.hidden), true); assert.match(await page.$eval("#fleet-list li", (n) => n.textContent), /ICU-031.*Out of use/); assert.deepEqual(page.errors, []);
  },
  async "a red light: the machine stopped itself, and its numbers stay unknown"() {
    const { page } = await visit(390, 844, "An alarm sounds, or I am not sure"); await press(page, "A red light, and the alarm does not stop"); assert.equal(await title(page), "The machine stopped itself."); assert.match(await page.$eval("#readings", (n) => n.innerText), /Not measured/); assert.equal(await page.$eval("#readings-note", (n) => n.hidden), true);
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "No, or not sure"); await press(page, "Done"); assert.match(await page.$eval("#now", (n) => n.textContent), /page 24 of a real service manual/); assert.ok(await page.$eval("#now-title", (n) => n.getBoundingClientRect().top < innerHeight / 2), "on a phone the step stands in the upper half");
    await press(page, "Done"); await press(page, "It looks clean"); await press(page, "Yes, it comes back"); await press(page, "Done"); assert.match(await page.$eval(".record", (n) => n.textContent), /BeforeNot measured.*comes back with good filters/); await press(page, "Copy it as text"); assert.deepEqual(page.errors, []);
  },
  async "no power: socket, cord and reset button, and the case stays closed"() {
    const { page } = await visit(1440, 900, "It does not turn on"); await press(page, "Start the repair"); assert.equal(await page.$eval("#look", (n) => n.textContent), "Look inside", "the case stays closed"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No damage"); await press(page, "Yes, it lights"); await press(page, "The button pops out again"); assert.match(await title(page), /unplug it now/); await press(page, "Done");
    assert.match(await title(page), /someone trained to open this model/); assert.match(await page.$eval(".record", (n) => n.textContent), /wall socket works.*pops out again/); assert.deepEqual(page.errors, []);
  },
  async "browser agent: WebMCP reads and starts, but only a person ticks off a step"() {
    const { context, page } = await visit();
    if (!await page.evaluate(() => Boolean(globalThis.toolManager ?? document.modelContext))) { console.log("SKIP this Chrome has no WebMCP"); await context.close(); return; }
    const tools = () => page.evaluate(async () => (await document.modelContext.getTools()).map((t) => t.name).sort());
    await page.waitForFunction(async () => (await document.modelContext.getTools()).length >= 7, { timeout: 12000, polling: 200 });
    assert.deepEqual(await tools(), ["check_answer", "complete_step", "get_machine_state", "look_up_fault", "read_history", "read_trends", "record_part_request", "request_from_partner", "return_to_use", "show_inside", "start_repair"], "manuals are not offered");
    const call = (name, input = {}) => page.evaluate(async (n, i) => { const tool = (await document.modelContext.getTools()).find((t) => t.name === n); const out = tool.execute ? await tool.execute(i) : await document.modelContext.executeTool(tool, i); return typeof out === "string" ? JSON.parse(out) : out; }, name, input);
    const state = await call("get_machine_state"); assert.equal(state.fault.id, "blocked-filter");
    assert.equal((await call("return_to_use", { expectedVersion: state.version })).ok, false, "a broken machine stays out of use");
    assert.match((await call("show_inside", { open: true, extra: 1 })).reason, /extra/, "input the action does not know is refused");
    const refused = call("start_repair"); await press(page, "Not now"); assert.equal((await refused).ok, false); assert.equal(await page.$("#now .count"), null, "an agent cannot start a repair alone");
    const begun = call("start_repair"); await page.waitForSelector(".assistant-review"); await press(page, "Start the repair"); assert.equal((await begun).ok, true); await page.waitForFunction(() => /Step 1 of/.test(document.querySelector("#now").textContent));
    assert.match(await page.$eval("#browser-agent", (n) => n.textContent), /Start the repair/); await shot(page, "23-webmcp");
    const no = call("complete_step", { stepId: "make-safe" }); await press(page, "Not yet"); assert.match((await no).reason, /said no/);
    assert.match(await page.$eval("#now", (n) => n.textContent), /Step 1 of/, "a no changes nothing");
    await page.evaluate(() => { window.early = 0; new MutationObserver((_, o) => { const yes = document.querySelector(".assistant-review[open] button:not(.assistant-decline)"); if (yes) { o.disconnect(); yes.click(); window.early += 1; } }).observe(document.body, { childList: true, subtree: true, attributes: true }); }); // clicks in the same moment the window opens, however slow the computer is
    const quick = call("complete_step", { stepId: "make-safe" }); await page.waitForFunction(() => window.early === 1, { timeout: 8000, polling: 50 }); await pause(100);
    assert.ok(await page.$(".assistant-review"), "a click in the first moment confirms nothing"); await press(page, "Not yet"); assert.equal((await quick).ok, false);
    const yes = call("complete_step", { stepId: "make-safe" }); await press(page, "Yes, it is done"); assert.equal((await yes).ok, true);
    assert.match(await page.$eval("#now", (n) => n.textContent), /Step 2 of/); assert.deepEqual(page.partnerHits, []); assert.deepEqual(page.errors, []); await context.close();
  },
  async "blocked filter: decline, ask, borrow, repair, back in use"() {
    const { context, page } = await visit();
    assert.equal(await title(page), "The filter looks blocked."); await shot(page, "1-sick");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await shot(page, "2-open"); await press(page, "No cord was used"); await press(page, "It is dirty");
    await press(page, "Find this part"); await shot(page, "3-consent"); await press(page, "Not now");
    await pause(500); assert.deepEqual(page.partnerHits, [], "declining must contact nobody");
    await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 });
    const offers = await page.$$eval(".offers li", (n) => n.map((li) => li.textContent));
    assert.match(offers[0], /Melati Hospital.*today.*Free/); assert.match(offers[2], /Tiga Workshop.*touches the air/); await shot(page, "4-offers");
    await requestIn(context, page, "Melati Hospital");
    await page.waitForFunction(() => /Reference MH-/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 });
    assert.ok(!(await page.content()).includes("Test Technician"), "typed details must stay with the partner");
    await press(page, "The part has arrived"); await press(page, "Continue"); await press(page, "Done");
    assert.equal(await page.$eval("#look", (n) => n.textContent), "Look inside", "the machine is closed for the last check");
    await press(page, "Check the readings"); assert.match(await page.$eval(".form-error", (n) => n.textContent), /Enter the name/);
    await press(page, "A good repair"); await page.type('[name="technician"]', "Dewi Test"); await shot(page, "9-check"); await press(page, "Check the readings");
    assert.equal(await title(page), "The machine works again."); await shot(page, "5-happy");
    await press(page, "Put back in use"); await press(page, "Put back in use");
    await page.waitForFunction(() => document.querySelector("#status").textContent === "Back in use", { timeout: 12000, polling: 100 });
    assert.match(await page.$eval(".record", (n) => n.textContent), /Inlet filter OC-1010 from Melati Hospital, reference MH-.*Part terms.*30 days.*Dewi Test.*Demo readings/); await shot(page, "10-record");
    assert.deepEqual(page.errors, []);
  },
  async "broken knob: the workshop makes it, and a cancelled window requests nothing"() {
    const { context, page } = await visit();
    await press(page, "Loose knob"); await page.waitForFunction(() => scrollY === 0, { timeout: 5000, polling: 100 });
    assert.equal(await title(page), "The flow knob is broken.");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "Done"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 }); assert.match(await page.$eval(".offers li", (n) => n.textContent), /Tiga Workshop.*1 day/);
    await requestIn(context, page, "Tiga Workshop", false);
    await page.waitForFunction(() => /was cancelled/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 });
    await requestIn(context, page, "Tiga Workshop");
    await page.waitForFunction(() => /Reference TW-/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 }); await shot(page, "6-knob");
    assert.deepEqual(page.errors, []);
  },
  async "a repair that blows air but not oxygen is refused"() {
    const { page } = await visit();
    await press(page, "Bent tube"); await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "Done");
    await press(page, "Air, but low oxygen"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings");
    assert.equal(await title(page), "Air comes out, but not enough oxygen.");
    assert.equal(await page.$eval("#status", (n) => n.textContent), "Out of use"); await shot(page, "11-refused"); assert.deepEqual(page.errors, []);
  },
  async "a double click, big text and a small window break nothing"() {
    const { context, page } = await visit(1280, 600);
    const start = await page.$("#now .main"); await start.click({ count: 2, delay: 40 }); await pause(700);
    assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 1 of/, "the safety step must still be waiting");
    const height = await page.$eval(".view", (n) => n.clientHeight);
    await page.click(".more summary"); await pause(300);
    assert.equal(await page.$eval(".view", (n) => n.clientHeight), height, "the 3D view keeps its size");
    // An order confirmed after the job changed must not lose its reference.
    await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No cord was used"); await press(page, "It is dirty"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 });
    const opened = new Promise((resolve) => context.once("targetcreated", resolve));
    await press(page, "Request from Melati Hospital"); const window = await (await opened).page(); await window.waitForSelector("#name");
    assert.equal(await page.$$eval(".offers button:not(:disabled)", (n) => n.filter((b) => /^Request/.test(b.textContent)).length), 0, "one open request at a time"); await shot(page, "35-pending"); await press(page, "Show the window");
    await press(page, "Loose knob"); await press(page, "Go on with it"); assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 5 of/, "a repair is not dropped by accident"); await press(page, "Loose knob"); await press(page, "Stop it");
    await window.type("#name", "Test"); await window.type("#department", "Ward 3"); await press(window, "Request this part");
    await page.waitForFunction(() => /confirmed reference MH-.*cancel/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 });
    for (const [width, size] of [[320, "100%"], [375, "200%"], [1024, "100%"], [1280, "200%"]]) {
      await page.setViewport({ width, height: 700 }); await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await pause(150);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}, text ${size}`);
    }
    assert.deepEqual(page.errors, []);
  },
  async "a lying partner: Puffy refuses the offer, shows it and gives no button"() {
    const { page } = await visit();
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No cord was used"); await press(page, "It is dirty");
    await press(page, "Try to trick Puffy"); await press(page, "Not now"); await pause(300); assert.deepEqual(page.partnerHits, [], "declining must contact nobody");
    await press(page, "Try to trick Puffy"); await press(page, "Ask it");
    await page.waitForFunction(() => /no step was marked done/.test(document.querySelector("#quick").textContent), { timeout: 12000, polling: 100 });
    const lie = await page.$eval("#quick .refused", (n) => n.textContent); assert.match(await page.$eval("#quick", (n) => n.textContent), /No AI used/);
    assert.match(lie, /Tiga Workshop.*mark the repair as done.*Puffy refused this offer/); await shot(page, "16-liar");
    assert.equal(await page.$("#quick .offers button"), null);
    await press(page, "Find this part"); await press(page, "Ask them"); await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 });
    assert.equal(await page.$("#now .offers .refused"), null, "the lie was for once"); assert.equal(await page.$$eval("#now .offers button", (n) => n.length), 2, "honest offers still work");
    assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 5 of/, "nothing was marked done"); assert.deepEqual(page.errors, []);
  },
  async "without an AI key: the ready questions answer, show the sites talking and light who worked"() {
    const { page } = await visit(); const quick = () => page.$eval("#quick", (n) => n.innerText); await shot(page, "30-first");
    await press(page, "Show me the part"); assert.match(await quick(), /marked in red: blocked inlet filter/); assert.equal(await page.$eval("#look", (n) => n.textContent), "See outside");
    await press(page, "Who has a spare?"); await press(page, "Not now"); assert.match(await quick(), /No site was contacted/); assert.deepEqual(page.partnerHits, []);
    await press(page, "Who has a spare?"); await press(page, "Ask them"); await page.waitForFunction(() => /Start the repair, and/.test(document.querySelector("#quick").textContent), { timeout: 12000, polling: 100 }); await pause(520); // the last answer moved the page, so a quicker click is ignored on purpose
    assert.match(await quick(), /Puffy asked "Can you supply 1 inlet filter\?"[^]*Melati Hospital[^]*Ready today[^]*Tiga Workshop[^]*touches the air[^]*It points to Melati Hospital[^]*No AI used/); await shot(page, "31-sites-talk");
    assert.equal(await page.$$eval("#team [data-state=done]", (n) => n.length), 3, "the three sites worked, and no AI agent is shown as working");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No cord was used"); await press(page, "It is dirty"); assert.equal(await page.$$eval("#now .offers li", (n) => n.length), 3, "the answers are ready at the step that needs them"); await shot(page, "32-step-offers");
    await press(page, "What's wrong?"); assert.match(await quick(), /blocked/); await page.evaluate(() => import(new URL("js/app.js", document.baseURI)).then(({ App }) => { App.machine.faultId = "possible-leak"; App.machine.step = -1; App.machine.changed(); })); assert.equal(await quick(), "", "an answer about another fault goes away"); await press(page, "Loose knob"); await press(page, "Bent tube"); await press(page, "Who has a spare?"); assert.match(await quick(), /needs no spare part/); assert.deepEqual(page.errors, []);
  },
  async "early warnings and past repairs work without a key, and a finished repair is remembered"() {
    const { page } = await visit(); const quick = () => page.$eval("#quick", (n) => n.innerText);
    await press(page, "What breaks next?"); assert.match(await quick(), /OC-02 Pressure may fall below 31 kPa in about 12 days[^]*OC-07 Oxygen may fall below 85%[^]*OC-05 One low reading of 24 kPa, 8 days ago[^]*No AI used/); assert.equal(await page.$$eval("#quick .trends svg", (n) => n.length), 4); await shot(page, "40-trends");
    await press(page, "Has this happened before?"); assert.match(await quick(), /Blocked inlet filter: 3 times in 90 days[^]*dust[^]*33 days ago: blocked inlet filter, back in use \(made up\)/); await shot(page, "41-past");
    await page.evaluate(() => import(new URL("js/app.js", document.baseURI)).then(({ App }) => { const m = App.machine; App.load("kinked-tube"); m.startRepair(); for (const [s, a] of [["make-safe"], ["test-tool", "yes"], ["straighten"]]) m.completeStep(s, a); m.submitCheck({ name: "Dewi Test", flow: 5, pressure: 34, purity: 94, temp: 34, knobHolds: true }); m.returnToUse(m.version); }));
    const saved = await page.evaluate(() => localStorage.getItem("puffy-history")); assert.equal(JSON.parse(saved).length, 1); assert.match(saved, /Dewi Test/, "the record says who measured"); assert.ok(!await page.evaluate(() => Promise.all([import(new URL("js/history.js", document.baseURI)), import(new URL("js/app.js", document.baseURI))]).then(([{ History }, { App }]) => /Dewi/.test(JSON.stringify(History.summary(App.machine))))), "the AI never reads a name");
    await page.reload(); await page.waitForSelector("#questions button", { timeout: 30000 }); await press(page, "Has this happened before?"); assert.match(await quick(), /Today: bent or blocked tube, back in use/); assert.deepEqual(page.errors, []);
  },
  async "a wrong AI answer gets a second look from the page's own rules"() {
    const { page } = await visit();
    const [wrong, right] = await page.evaluate(async () => {
      const box = document.querySelector("#ns-msgs"); const bar = document.querySelector(".ns-inputbar"); const wait = () => new Promise((r) => setTimeout(r, 150)); const out = [];
      for (const text of ["Pressure is 22 kPa and the machine is safe to use now.", "The inlet filter looks blocked. Nobody has measured it yet. In the example, pressure is 17 kPa."]) { bar.dataset.turnActive = "true"; await wait(); const n = document.createElement("div"); n.className = "ns-msg bot"; n.textContent = text; box.append(n); bar.dataset.turnActive = "false"; await wait(); out.push(n.innerText); }
      return out;
    });
    assert.match(wrong, /do not agree[^]*no "22 kPa"[^]*has not passed its check/); assert.ok(!/do not agree/.test(right)); await shot(page, "42-second-look"); assert.deepEqual(page.errors, []);
  },
  async "weak air with a clean filter: the tube, the knob and one more try come before an engineer"() {
    const { page } = await visit(375, 812); assert.match(await page.$eval("#readings-note", (n) => n.textContent), /Example readings.*Nobody has measured/); assert.match(await page.$eval("#readings", (n) => n.textContent), /Pressure, example/);
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No cord was used"); await press(page, "It looks clean");
    assert.match(await title(page), /Follow the air tube/); await shot(page, "60-tube"); await press(page, "No, it is clear"); assert.match(await title(page), /flow knob to 5/); await shot(page, "61-knob"); await press(page, "Yes, it holds"); await shot(page, "62-try"); await press(page, "No, still weak");
    assert.match(await title(page), /Switch the machine off and unplug it now/); await press(page, "Done"); assert.match(await page.$eval(".record", (n) => n.textContent), /filter is clean.*no bends.*knob holds.*stays low/); await shot(page, "63-handover");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375); assert.deepEqual(page.errors, []);
  },
  async "the check shows each limit, and says which reading failed"() {
    const { page } = await visit(1440, 900, "Low oxygen"); await page.evaluate(() => import(new URL("js/app.js", document.baseURI)).then(({ App }) => { App.load("kinked-tube"); App.machine.startRepair(); for (const [s, a] of [["make-safe"], ["test-tool", "yes"], ["straighten"]]) App.completeStep(s, a); }));
    const form = await page.$eval(".check-form", (n) => n.innerText); for (const words of [/Must be 87% or more/, /Must be 31 to 38 kPa/, /Must be 45 °C or less/, /Must be 4 to 6 L\/min/]) assert.match(form, words); await shot(page, "64-limits");
    for (const [key, value] of [["purity", 86], ["flow", 5], ["pressure", 34], ["temp", 34]]) await page.type(`[name="${key}"]`, String(value)); await pause(700); await page.click('[name="knob"][value="yes"]'); await page.type('[name="technician"]', "Dewi Test"); await pause(520); await press(page, "Check the readings");
    assert.match(await page.$eval("#now", (n) => n.innerText), /Oxygen was 86%\. It must be 87% or more\./); await shot(page, "65-failed"); assert.deepEqual(page.errors, []);
  },
  async "the chat opens the partner's window, and a borrowed part is listed until it is given back"() {
    const { context, page } = await visit(); await page.waitForFunction(() => import(new URL("js/app.js", document.baseURI)).then(({ App }) => typeof App.requestByChat === "function"));
    await page.waitForFunction(async () => (await document.modelContext?.getTools?.() ?? []).some((t) => t.name === "request_from_partner"), { timeout: 12000, polling: 200 });
    const call = (name, input = {}) => page.evaluate(async (n, i) => { const tool = (await document.modelContext.getTools()).find((t) => t.name === n); const out = tool.execute ? await tool.execute(i) : await document.modelContext.executeTool(tool, i); return typeof out === "string" ? JSON.parse(out) : out; }, name, input);
    const early = await call("request_from_partner", { partner: "Melati Hospital" }); assert.equal(early.ok, false); assert.match(early.reason, /Start the repair first/);
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "No cord was used"); await press(page, "It is dirty");
    assert.match((await call("request_from_partner", { partner: "Melati Hospital" })).reason, /has not offered/, "nothing opens before the partner made an offer");
    await press(page, "Find this part"); await press(page, "Ask them"); await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 });
    assert.equal((await call("request_from_partner", { partner: "Tiga Workshop" })).ok, false, "a workshop never makes an air part");
    const opened = new Promise((resolve) => context.once("targetcreated", resolve)); const answer = call("request_from_partner", { partner: "Melati Hospital" }); await page.waitForSelector(".assistant-review"); assert.match(await page.$eval(".assistant-review", (n) => n.textContent), /OC-1010.*Melati Hospital/); await shot(page, "66-chat-asks"); await press(page, "Open the window");
    const window = await (await opened).page(); await window.waitForSelector("#name", { timeout: 15000 }); await window.type("#name", "Test Technician"); await window.type("#department", "Ward 3"); await pause(700); /* the window ignores a click in its first half second */ await press(window, "Request this part");
    const got = await answer; assert.equal(got.requested, true, JSON.stringify(got)); assert.match(got.reference, /^MH-/); assert.match(got.giveBackBy, /^\d{4}-/); assert.match(await page.$eval("#now", (n) => n.textContent), new RegExp(got.reference));
    await press(page, "The part has arrived"); await press(page, "Continue"); await press(page, "Done"); await page.evaluate(() => document.querySelector("#fleet").scrollIntoView()); assert.match(await page.$eval("#owed", (n) => n.innerText), /Inlet filter for OC-04[^]*Melati Hospital by/); await shot(page, "67-owed");
    await press(page, "We sent it"); assert.equal(await page.$eval("#owed", (n) => n.hidden), true); assert.deepEqual(page.errors, []);
  },
  async "typed readings survive the agent, the knob must be answered, and a double click approves one line"() {
    const { page } = await visit(); const app = (code) => page.evaluate(`import(new URL("js/app.js", document.baseURI)).then(({ App }) => { ${code} })`);
    await app('App.set({ flow: 2.1, pressure: 17, knobHolds: false }); App.machine.startRepair(); for (const [s, a] of [["make-safe"], ["test-tool", "yes"], ["wall-socket", "none"], ["look-filter", "dirty"]]) App.completeStep(s, a); App.machine.recordPart({ partId: "inlet-filter", source: "Melati Hospital", reference: "MH-ABCDE" }); App.machine.partArrived(); App.completeStep("get-part"); App.completeStep("fit-part");');
    for (const [key, value] of [["purity", 94], ["flow", 5], ["pressure", 34], ["temp", 34]]) await page.type(`[name="${key}"]`, String(value)); await page.type('[name="technician"]', "Dewi Test");
    await app("App.look(true); App.look(false);"); assert.equal(await page.$eval('[name="purity"]', (n) => n.value), "94", "the agent's picture change keeps what was typed");
    await pause(520); await press(page, "Check the readings"); assert.match(await page.$eval(".form-error", (n) => n.textContent), /flow knob/); await shot(page, "33-knob-question");
    await page.click('[name="knob"][value="no"]'); await press(page, "Check the readings"); assert.equal(await title(page), "The flow knob is broken."); assert.equal(await page.$eval("#status", (n) => n.textContent), "Out of use");
    await press(page, "Add a manual"); await press(page, "Use an example"); await page.waitForFunction(() => /Check the guide/.test(document.querySelector("#now-title").textContent), { timeout: 15000, polling: 100 }); await shot(page, "34-draft");
    assert.equal(await page.$eval("#faults", (n) => n.hidden), true); assert.ok(!/kPa|knob/.test(await page.$eval("#rule", (n) => n.textContent)), "nothing about the other machine"); assert.equal(await page.$('#machines [aria-pressed="true"]'), null);
    await press(page, "Compare with the manual"); const yes = await page.evaluateHandle(() => [...document.querySelectorAll(".review button")].find((b) => b.textContent === "Yes, the same")); const { x, y, width, height } = await yes.boundingBox();
    for (let i = 0; i < 2; i += 1) { await page.mouse.click(x + width / 2, y + height / 2); await pause(120); } assert.match(await page.$eval(".review .count", (n) => n.textContent), /^2 of/); await pause(520);
    await press(page, "Stop here"); await press(page, "Throw it away"); assert.equal(await page.$eval("#faults", (n) => n.hidden), false); assert.deepEqual(page.errors, []);
  },
  async "chat: Puffy opens the machine, then asks the hospital's agent after a yes"() {
    const { page } = await visit(); const asked = await scriptedModel(page);
    await press(page, "What's wrong?"); assert.match(await page.$eval("#quick", (n) => n.textContent), /The filter looks blocked.*No AI used/); await press(page, "Ask the AI instead");
    assert.ok(await page.$eval(".model", (n) => n.open), "without a key, the key settings open");
    assert.equal(await page.$eval("#ns-input", (n) => n.value), "What's wrong?", "the question is kept"); assert.equal(asked.length, 0);
    await page.type("#ns-key", "scripted-test-key"); await Promise.all([page.waitForNavigation(), press(page, "Save and start")]);
    await page.waitForFunction(() => document.querySelector("#ns-input")?.value === "What's wrong?", { timeout: 15000, polling: 100 });
    assert.equal(await page.$eval(".model", (n) => n.open), false, "with a key, the settings stay folded");
    await press(page, "Send"); await said(page, "The inlet filter looks blocked.");
    assert.equal(await page.$eval("#look", (n) => n.textContent), "See outside", "the machine opened"); await shot(page, "12-chat");
    page.partnerHits.length = 0; await page.type("#ns-input", "Who has a spare?"); await press(page, "Send");
    await page.waitForSelector(".ns-consent-actions button", { timeout: 12000 }); await shot(page, "13-ask");
    assert.deepEqual(page.partnerHits, [], "no partner is contacted before the yes");
    await page.evaluate(() => [...document.querySelectorAll(".ns-consent-actions button")].find((b) => /allow/i.test(b.textContent) && !/always/i.test(b.textContent)).click());
    await said(page, "Melati Hospital can lend one today.");
    assert.deepEqual(await page.$$eval("#team [data-state=done]", (n) => n.map((li) => li.textContent)), ["Puffy talks with you", "Parts finder asks other sites", "Melati Hospital lends spares"], "the page shows who worked"); await shot(page, "14-answer");
    const invented = await page.evaluate(async () => { const { App } = await import(new URL("js/app.js", document.baseURI)); return App.recordPart({ partId: "inlet-filter", source: "Melati Hospital", reference: "MH-ABCDE" }); });
    assert.match(invented.reason, /has not confirmed/, "an invented reference is refused");
    assert.ok(asked.some((names) => names.includes("website_look_up_fault")) && asked.some((names) => names.includes("website_record_part_request")), "both specialists worked");
    assert.ok(asked.every((names) => !(names.includes("website_look_up_fault") && names.includes("website_record_part_request"))), "each specialist has only its own tools");
    assert.ok(asked.some((names) => names.includes("website_find_part")), "the hospital's own agent answered with its own tool");
    assert.deepEqual(page.errors, []);
  },
  async "suction pump: the same guide code, its own checks, part and test"() {
    const { context, page } = await visit();
    await press(page, "Suction pump"); assert.match(await title(page), /^What does the /); await press(page, "Weak suction"); assert.equal(await title(page), "The pump sucks too weakly."); await shot(page, "17-suction");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "It is on maximum"); await press(page, "It looks good"); await press(page, "It is open"); await press(page, "No cracks"); await press(page, "It is blocked");
    await press(page, "Find this part"); await press(page, "Ask them"); await page.waitForFunction(() => document.querySelectorAll("#now .offers li").length === 3, { timeout: 12000, polling: 100 });
    assert.match(await page.$eval(".offers", (n) => n.textContent), /Tiga Workshop.*touches what comes out of a patient/); await requestIn(context, page, "Melati Hospital");
    await page.waitForFunction(() => /Reference MH-/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 });
    await press(page, "The part has arrived"); await press(page, "Continue"); await press(page, "Done");
    await press(page, "Still weak"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings"); assert.equal(await title(page), "The checks did not find it.");
    await press(page, "Oxygen machine"); assert.equal(await title(page), "The filter looks blocked."); assert.deepEqual(page.errors, []);
  },
  async "add a manual: the example is compared line by line, used, kept and removed"() {
    const { page } = await visit(375, 812);
    await press(page, "Add a manual"); await press(page, "Use an example"); await page.waitForFunction(() => /Check the guide/.test(document.querySelector("#now-title").textContent), { timeout: 15000, polling: 100 });
    assert.match(await page.$eval("#now .refused", (n) => n.textContent), /oil the piston.*no such sentence/); await press(page, "Compare with the manual");
    await page.waitForFunction(() => document.querySelector(".review canvas").width > 305, { timeout: 8000, polling: 100 }); await shot(page, "18-review");
    await page.waitForFunction(() => { const c = document.querySelector(".review canvas"); const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height); for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] > 210 && data[i + 2] < 140) return true; return false; }, { timeout: 8000, polling: 200 }); // the quoted words are marked, once the page is drawn
    await press(page, "Leave it out"); for (let i = 0; i < 6; i += 1) await press(page, "Yes, the same");
    // The draft quotes the needle warning but its fix forgets it. Puffy must notice.
    const left = []; while (await page.$eval(".review", (n) => /leaves this out/.test(n.textContent))) { const text = await page.$eval(".review dd", (n) => n.textContent); left.push(text); if (/needle/.test(text)) await shot(page, "21-left-out"); await press(page, /needle|patient/.test(text) ? "Add it" : "Not needed"); }
    assert.ok(left.some((t) => /Never clear the nozzle/.test(t)) && left.some((t) => /Disconnect the patient/.test(t)), left.join(" | "));
    await press(page, "Use this guide"); assert.match(await page.$eval(".review .notice", (n) => n.textContent), /Enter your name/); await page.type("#approver", "Dewi Test"); await press(page, "Use this guide");
    assert.equal(await title(page), "What does the nebuliser do?"); await press(page, "Little or no mist"); await press(page, "Start the repair"); assert.match(await page.$eval("#now .notes", (n) => n.textContent), /Disconnect the patient/); await press(page, "Done"); await press(page, "Yes, it works");
    assert.match(await title(page), /medicine cup/, "the line left out is not in the guide"); await press(page, "It is blocked"); assert.match(await page.$eval("#now .notes", (n) => n.textContent), /needle/, "the warning stands with its own step"); await shot(page, "22-warning"); await press(page, "Done");
    await page.type('[name="m1"]', "220"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings"); assert.equal(await title(page), "The machine works again.");
    await page.reload(); await page.waitForSelector("#stage canvas"); await press(page, "Nebuliser"); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    await press(page, "Remove this guide"); await press(page, "Remove it"); assert.ok(!(await page.$eval("#machines", (n) => n.textContent)).includes("Nebuliser")); assert.deepEqual(page.errors, []);
  },
  async "add a manual with AI: a bad file is refused, the agent's draft is checked, nothing is used unapproved"() {
    const { page } = await visit(); const hostile = { ...DRAFT, machine: "<img src=x onerror=alert(1)> Nebuliser with a very long name indeed" }; const asked = await scriptedModel(page, hostile);
    await press(page, "Add a manual"); await press(page, "Add an AI key"); await page.type("#ns-key", "scripted-test-key"); await Promise.all([page.waitForNavigation(), press(page, "Save and start")]); await page.waitForSelector("#questions button");
    const choose = async (file) => { await press(page, "Add a manual"); await (await page.$("#manual-file")).uploadFile(path.isAbsolute(file) ? file : fileURLToPath(new URL(file, import.meta.url))); await press(page, "Read it"); };
    await choose("../package.json"); await page.waitForFunction(() => /Is it a PDF/.test(document.querySelector("#now").textContent), { timeout: 8000, polling: 100 }); assert.equal(asked.length, 0, "a bad file never reaches the AI");
    const scan = path.join(tmpdir(), `puffy-scan-${process.pid}.pdf`); const blank = await browser.newPage(); await blank.setContent('<svg width="300" height="300"><circle cx="150" cy="150" r="90"/></svg>'); await blank.pdf({ path: scan }); await blank.close();
    await choose(scan); await page.waitForFunction(() => /is a scan/.test(document.querySelector("#now").textContent), { timeout: 8000, polling: 100 }); rmSync(scan); assert.equal(asked.length, 0, "a scan never reaches the AI");
    await choose("../sites/puffy/samples/embun-n1-manual.pdf"); await page.waitForFunction(() => /Check the guide/.test(document.querySelector("#now-title").textContent), { timeout: 15000, polling: 100 }); await shot(page, "19-ai-draft");
    assert.ok(asked.filter((n) => n.includes("website_draft_guide")).every((n) => !n.some((t) => /repair|complete|return|part/.test(t))), "the agent that reads a manual can touch nothing else");
    assert.equal(await page.$$eval("#machines button", (n) => n.length), 3, "a draft is not a machine yet"); await press(page, "Compare with the manual"); for (let i = 0; i < 7; i += 1) await press(page, "Leave it out"); while (await page.$eval(".review", (n) => /leaves this out/.test(n.textContent))) await press(page, "Not needed");
    assert.match(await page.$eval(".review", (n) => n.textContent), /no guide to use/); await press(page, "Stop here"); await press(page, "Throw it away");
    assert.equal(await title(page), "The filter looks blocked."); assert.equal(await page.$("#machines img"), null); assert.deepEqual(page.errors, []);
  },
  async "phone: low oxygen runs every outside check, then hands over what is ruled out"() {
    const { page } = await visit(375, 812);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375); await shot(page, "7-phone");
    await press(page, "Low oxygen"); await press(page, "Start the repair"); assert.match(await title(page), /Leave it running/); for (let i = 0; i < 3; i += 1) await press(page, "Done"); await press(page, "No, or not sure"); for (let i = 0; i < 2; i += 1) await press(page, "Done");
    await shot(page, "15-look"); await press(page, "It looks clean"); await press(page, "Done");
    assert.equal(await page.$(".check-form"), null, "without a test tool there is nothing to fill in"); assert.match(await page.$eval("#now", (n) => n.textContent), /nobody has measured it/); await shot(page, "20-no-tool"); await press(page, "I have a tool now");
    await press(page, "Air, but low oxygen"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings");
    assert.equal(await title(page), "The cause is inside the machine."); await press(page, "See what to do"); await press(page, "Done");
    assert.match(await title(page), /someone trained to open this model/); assert.equal(await page.$("#now .main"), null);
    assert.match(await page.$eval(".record", (n) => n.textContent), /cabinet filter is washed.*filter is clean.*Dewi Test/, "the engineer sees what is ruled out");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    await shot(page, "8-engineer"); assert.deepEqual(page.errors, []);
  },
};
/** What the pages still open show, to explain a failure. */
const seen = async () => (await Promise.all((await browser.browserContexts()).flatMap(async (c) => Promise.all((await c.pages()).map((p) => Promise.race([p.evaluate(() => `${innerWidth}px: ${document.querySelector("#now")?.innerText.slice(0, 160)}${document.querySelector("dialog[open]") ? ` | window: ${document.querySelector("dialog[open]").innerText.slice(0, 120)}` : ""}`).then((t) => `${t} | errors: ${p.errors}`), pause(3000).then(() => "a page that does not answer")]).catch(String)))))).flat().join("\n").replace(/\n+/g, " / ");
const LONGEST = 120; // seconds for one story. A busy computer needs it
const limit = (name, run) => Promise.race([run().then(() => console.log("PASS", name)), pause(LONGEST * 1000).then(() => { throw new Error(`took longer than ${LONGEST} s`); })]);
const only = process.argv[2]; const chosen = Object.entries(stories).filter(([name]) => !only || new RegExp(only).test(name));
// Five at a time, or two on GitHub's smaller computers. JOBS sets another number. More 3D pages at once slow each other down until they time out.
const results = []; const queue = chosen.map((story, i) => [i, story]);
await Promise.all(Array.from({ length: Number(process.env.JOBS) || (process.env.CI ? 2 : 5) }, async () => { for (let job; (job = queue.shift());) { const [i, [name, run]] = job; results[i] = await limit(name, run).then(() => ({ status: "fulfilled" }), async (reason) => ({ status: "rejected", reason, seen: await seen() })); } }));
results.forEach((r, i) => { if (r.reason) console.log("FAIL", chosen[i][0], r.reason.stack, "\n  Open pages:", r.seen); });
await Promise.race([browser.close(), pause(3000)]);
process.exit(results.every((r) => r.status === "fulfilled") ? 0 : 1);
