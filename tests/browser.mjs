// Drives the four running sites in real Chrome. Start them first with: npm start
// Set CHROME to the browser's path if it is not in the usual place, SHOTS to save pictures.
import assert from "node:assert/strict";
import { existsSync, mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 20000, args: ["--disable-popup-blocking", ...(process.env.CI ? ["--enable-unsafe-swiftshader"] : ["--enable-gpu", "--use-angle=default"])] });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const press = async (page, text) => {
  await page.waitForFunction((t) => [...document.querySelectorAll("button")].some((b) => b.textContent === t && b.offsetParent), { timeout: 12000, polling: 100 }, text);
  const button = await page.evaluateHandle((t) => [...document.querySelectorAll("button")].reverse().find((b) => b.textContent === t && b.offsetParent), text);
  await button.evaluate((b) => b.scrollIntoView({ block: "center" })); await page.bringToFront(); await button.click(); await pause(520); // a second click sooner than this is ignored on purpose
};
const title = (page) => page.$eval("#now-title", (n) => n.textContent);
const shot = async (page, name) => { if (SHOTS) { await page.bringToFront(); await pause(1800); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

async function visit(width = 1440, height = 900) {
  const context = await browser.createBrowserContext(); const page = await context.newPage();
  await page.setViewport({ width, height });
  page.partnerHits = []; page.errors = [];
  page.on("request", (r) => { if (new URL(r.url()).hostname === "localhost") page.partnerHits.push(r.url()); });
  page.on("pageerror", (e) => page.errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/fda\.gov|Failed to load resource/.test(m.text())) page.errors.push(m.text()); });
  await page.goto("http://127.0.0.1:8080/", { waitUntil: "load" });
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

const stories = {
  async "blocked filter: decline, ask, borrow, repair, back in use"() {
    const { context, page } = await visit();
    assert.equal(await title(page), "Puffy can't breathe in."); await shot(page, "1-sick");
    await press(page, "Start the repair"); await press(page, "Done"); await shot(page, "2-open"); await press(page, "Done");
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
    await press(page, "Check the readings"); assert.match(await page.$eval(".form-error", (n) => n.textContent), /Enter the name/);
    await press(page, "A good repair"); await page.type('[name="technician"]', "Dewi Test"); await shot(page, "9-check"); await press(page, "Check the readings");
    assert.equal(await title(page), "Puffy can breathe again."); await shot(page, "5-happy");
    await press(page, "Put back in use"); await press(page, "Put back in use");
    await page.waitForFunction(() => document.querySelector("#status").textContent === "Back in use", { timeout: 12000, polling: 100 });
    assert.match(await page.$eval(".record", (n) => n.textContent), /Inlet filter from Melati Hospital.*Dewi Test/); await shot(page, "10-record");
    assert.deepEqual(page.errors, []);
  },
  async "broken knob: the workshop makes it, and a cancelled window requests nothing"() {
    const { context, page } = await visit();
    await page.click("summary"); await press(page, "Loose knob");
    assert.equal(await title(page), "Puffy's knob is broken.");
    await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Done"); await press(page, "Find this part"); await press(page, "Ask them");
    await page.waitForFunction(() => document.querySelectorAll(".offers li").length === 3, { timeout: 12000, polling: 100 }); assert.match(await page.$eval(".offers li", (n) => n.textContent), /Tiga Workshop.*1 day/);
    await requestIn(context, page, "Tiga Workshop", false);
    await page.waitForFunction(() => /was cancelled/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 });
    await requestIn(context, page, "Tiga Workshop");
    await page.waitForFunction(() => /Reference TW-/.test(document.querySelector("#now").textContent), { timeout: 12000, polling: 100 }); await shot(page, "6-knob");
    assert.deepEqual(page.errors, []);
  },
  async "a repair that blows air but not oxygen is refused"() {
    const { page } = await visit();
    await page.click("summary"); await press(page, "Bent tube"); await press(page, "Start the repair"); await press(page, "Done"); await press(page, "Done");
    await press(page, "Air, but low oxygen"); await page.type('[name="technician"]', "Dewi Test"); await press(page, "Check the readings");
    assert.equal(await title(page), "Puffy blows air, but not enough oxygen.");
    assert.equal(await page.$eval("#status", (n) => n.textContent), "Out of use"); await shot(page, "11-refused"); assert.deepEqual(page.errors, []);
  },
  async "a double click, big text and a small window break nothing"() {
    const { context, page } = await visit(1280, 600);
    const start = await page.$("#now .main"); await start.click({ count: 2, delay: 40 }); await pause(700);
    assert.match(await page.$eval("#now .count", (n) => n.textContent), /Step 1 of/, "the safety step must still be waiting");
    await page.click("summary"); await pause(300);
    assert.equal(await page.$eval(".view", (n) => n.clientHeight), 532, "the 3D view keeps its size");
    // An order confirmed after the job changed must not lose its reference.
    await press(page, "Done"); await press(page, "Done"); await press(page, "Find this part"); await press(page, "Ask them");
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
  async "phone: no sideways scroll, and an engineer's fault stops the guide"() {
    const { page } = await visit(375, 812);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375); await shot(page, "7-phone");
    await page.click("summary"); await press(page, "Low oxygen"); await press(page, "See what to do"); await press(page, "Done");
    assert.match(await title(page), /Call a qualified engineer/); assert.equal(await page.$("#now .main"), null);
    await shot(page, "8-engineer"); assert.deepEqual(page.errors, []);
  },
};
const limit = (name, run) => Promise.race([run().then(() => console.log("PASS", name)), pause(45000).then(() => { throw new Error("took longer than 45 s"); })]);
const results = await Promise.allSettled(Object.entries(stories).map(([name, run]) => limit(name, run)));
results.forEach((r, i) => { if (r.reason) console.log("FAIL", Object.keys(stories)[i], r.reason.stack); });
await Promise.race([browser.close(), pause(3000)]);
process.exit(results.every((r) => r.status === "fulfilled") ? 0 : 1);
