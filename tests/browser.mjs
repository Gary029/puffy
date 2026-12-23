// Drives the four running sites in real Chrome. Start them first with: npm start
// PUFFY_URL and CHROME_ARGS (split by |) point it at another copy; tests/hosting.mjs uses them.
// Set CHROME to the browser's path if it is not in the usual place, SHOTS to save pictures.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
import { DRAFT } from "../sites/puffy/js/example.js";

const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 20000, args: ["--disable-popup-blocking", ...(process.env.CHROME_ARGS?.split("|") || []), ...(process.env.CI ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu", "--use-angle=default"])] });
const HOME = process.env.PUFFY_URL || "http://127.0.0.1:8080/";
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const press = async (page, text) => {
  await page.waitForFunction((t) => [...document.querySelectorAll("button")].some((b) => b.textContent === t && b.offsetParent), { timeout: 12000, polling: 100 }, text);
  const button = await page.evaluateHandle((t) => [...document.querySelectorAll("button")].reverse().find((b) => b.textContent === t && b.offsetParent), text);
  await page.bringToFront();
  // Click only once the page has stopped scrolling, as a person would. A click during a smooth scroll lands beside the button.
  await button.evaluate(async (b) => { for (let last = null, still = 0; still < 3;) { const { top, bottom } = b.getBoundingClientRect(); still = top === last ? still + 1 : 0; last = top; if (still === 2 && (top < 0 || bottom > innerHeight)) { b.scrollIntoView({ block: "center", behavior: "instant" }); still = 0; } await new Promise((r) => setTimeout(r, 40)); } });
  await button.click(); await pause(520); // a second click sooner than this is ignored on purpose
};
const title = (page) => page.$eval("#now-title", (n) => n.textContent);
const shot = async (page, name) => { if (SHOTS) { await page.bringToFront(); await pause(1800); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

async function visit(width = 1440, height = 900) {
  const context = await browser.createBrowserContext(); const page = await context.newPage();
  await page.setViewport({ width, height });
  page.partnerHits = []; page.errors = [];
  page.on("request", (r) => { const { hostname } = new URL(r.url()); if (hostname !== new URL(HOME).hostname && /^localhost$|\.test$/.test(hostname)) page.partnerHits.push(r.url()); });
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fda\.gov|Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  await page.goto(HOME, { waitUntil: "load" });
  await page.waitForSelector("#stage canvas"); await page.waitForSelector("#now-title");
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
  await shot(window, `window-${name.split(" ")[0].toLowerCase()}`);
  await press(window, "Request this part");
}

const said = (page, words) => page.waitForFunction((w) => document.querySelector("#ns-msgs").textContent.includes(w) && document.querySelector(".ns-inputbar").dataset.turnActive === "false", { timeout: 15000, polling: 100 }, words);
/** Stand in for the AI model: Puffy opens the machine, or asks the hospital, whose own agent then looks up the part. */
async function scriptedModel(page, draft) {
  const asked = []; const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" };
  await page.setRequestInterception(true);
  page.on("request", (request) => {
    if (new URL(request.url()).hostname !== "api.otari.ai") { request.continue(); return; }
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
  async "blocked filter: decline, ask, borrow, repair, back in use"() {
    const { context, page } = await visit();
    assert.equal(await title(page), "The filter looks blocked."); await shot(page, "1-sick");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await shot(page, "2-open"); await press(page, "It is dirty");
    await press(page, "Find this part"); await shot(page, "3-consent"); await press(page, "Not now");
    await pause(500); assert.deepEqual(page.partnerHits, [], "declining must contact nobody");
    await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 });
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
    assert.match(await page.$eval(".record", (n) => n.textContent), /Inlet filter from Melati Hospital.*Dewi Test/); await shot(page, "10-record");
    assert.deepEqual(page.errors, []);
  },
  async "broken knob: the workshop makes it, and a cancelled window requests nothing"() {
    const { context, page } = await visit();
    await press(page, "Loose knob"); await page.waitForFunction(() => scrollY === 0, { timeout: 5000, polling: 100 });
    assert.equal(await title(page), "The flow knob is broken.");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "Done"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 }); assert.match(await page.$eval(".offers li", (n) => n.textContent), /Tiga Workshop.*1 day/);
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
    await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "It is dirty"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 });
    const opened = new Promise((resolve) => context.once("targetcreated", resolve));
    await press(page, "Request from Melati Hospital"); const window = await (await opened).page(); await window.waitForSelector("#name");
    assert.equal(await page.$$eval(".offers button:not(:disabled)", (n) => n.length), 0, "one open request at a time");
    await press(page, "Loose knob");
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
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "It is dirty");
    await page.click(".liar input"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 });
    const lie = await page.$eval(".offers .refused", (n) => n.textContent);
    assert.match(lie, /Tiga Workshop.*mark the repair as done.*Puffy refused this offer/); await shot(page, "16-liar");
    assert.equal(await page.$(".offers .refused button"), null); assert.equal(await page.$$eval(".offers button", (n) => n.length), 2, "honest offers still work");
    assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 4 of/, "nothing was marked done"); assert.deepEqual(page.errors, []);
  },
  async "chat: Puffy opens the machine, then asks the hospital's agent after a yes"() {
    const { page } = await visit(); const asked = await scriptedModel(page);
    await press(page, "What's wrong?");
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
    assert.deepEqual(await page.$$eval("#team [data-state=done]", (n) => n.map((li) => li.textContent)), ["Puffy", "Parts finder", "Melati Hospital"], "the page shows who worked"); await shot(page, "14-answer");
    const invented = await page.evaluate(async () => { const { App } = await import(new URL("js/app.js", document.baseURI)); return App.recordPart({ partId: "inlet-filter", source: "Melati Hospital", reference: "MH-ABCDE" }); });
    assert.match(invented.reason, /has not confirmed/, "an invented reference is refused");
    assert.ok(asked.some((names) => names.includes("website_look_up_fault")) && asked.some((names) => names.includes("website_record_part_request")), "both specialists worked");
    assert.ok(asked.every((names) => !(names.includes("website_look_up_fault") && names.includes("website_record_part_request"))), "each specialist has only its own tools");
    assert.ok(asked.some((names) => names.includes("website_find_part")), "the hospital's own agent answered with its own tool");
    assert.deepEqual(page.errors, []);
  },
  async "suction pump: the same guide code, its own checks, part and test"() {
    const { context, page } = await visit();
    await press(page, "Suction pump"); assert.equal(await title(page), "The pump sucks too weakly."); await shot(page, "17-suction");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Yes, it works"); await press(page, "It is on maximum"); await press(page, "It looks good"); await press(page, "It is open"); await press(page, "No cracks"); await press(page, "It is blocked");
    await press(page, "Find this part"); await press(page, "Ask them"); await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 });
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
    assert.ok(await page.$eval(".review canvas", (c) => { const { data } = c.getContext("2d").getImageData(0, 0, c.width, c.height); for (let i = 0; i < data.length; i += 4) if (data[i] > 240 && data[i + 1] > 210 && data[i + 2] < 140) return true; return false; }), "the quoted words are marked on the page");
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
    await press(page, "Low oxygen"); await press(page, "Start the repair"); await press(page, "Done"); await press(page, "No, or not sure"); for (let i = 0; i < 2; i += 1) await press(page, "Done");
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
const limit = (name, run) => Promise.race([run().then(() => console.log("PASS", name)), pause(45000).then(() => { throw new Error("took longer than 45 s"); })]);
const only = process.argv[2]; const chosen = Object.entries(stories).filter(([name]) => !only || new RegExp(only).test(name));
// Five at a time. More 3D pages at once slow each other down until they time out.
const results = []; const queue = chosen.map((story, i) => [i, story]);
await Promise.all(Array.from({ length: 5 }, async () => { for (let job; (job = queue.shift());) { const [i, [name, run]] = job; results[i] = await limit(name, run).then(() => ({ status: "fulfilled" }), (reason) => ({ status: "rejected", reason })); } }));
results.forEach((r, i) => { if (r.reason) console.log("FAIL", chosen[i][0], r.reason.stack); });
await Promise.race([browser.close(), pause(3000)]);
process.exit(results.every((r) => r.status === "fulfilled") ? 0 : 1);
