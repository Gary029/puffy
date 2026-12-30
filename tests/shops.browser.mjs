// Drives the three shops in real Chrome. Start the four sites first with: npm start
// AT_ONCE is how many stories run together: 5, or fewer on a busy computer.
// SHOPS is a JSON object with the addresses of another copy. CHROME is the browser's path, SHOTS a folder for pictures.
import assert from "node:assert/strict";
import { AsyncLocalStorage } from "node:async_hooks";
import { existsSync, mkdirSync } from "node:fs";
import puppeteer from "puppeteer-core";

const AT = { puffy: "http://127.0.0.1:8080", maker: "http://localhost:8081", hospital: "http://localhost:8082", workshop: "http://localhost:8083", ...JSON.parse(process.env.SHOPS || "{}") };
const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const SHOTS = process.env.SHOTS; if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const browser = await puppeteer.launch({ executablePath, headless: true, protocolTimeout: 40000, args: ["--disable-popup-blocking", ...(process.env.CHROME_ARGS?.split("|") || [])] });
const contexts = new AsyncLocalStorage(); // the windows of each story, closed when it ends
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const until = (page, test, ...args) => page.waitForFunction(test, { timeout: 20000, polling: 100 }, ...args);
const text = (page, selector) => page.$eval(selector, (n) => n.innerText);
const says = (page, selector, words) => until(page, (s, w) => new RegExp(w, "s").test(document.querySelector(s)?.innerText), selector, words);
/** Click a button by its words, inside `inside`, as a person would: once it is still, and not in a window's first half second. */
const press = async (page, words, inside = "body") => {
  const find = (s, w) => [...document.querySelectorAll(`${s} button, ${s} summary`)].find((b) => b.innerText.trim() === w && b.offsetParent && !b.disabled);
  await until(page, find, inside, words); const node = await page.evaluateHandle(find, inside, words); await page.bringToFront();
  if (await node.evaluate((b) => Boolean(b.closest(".ask, .window")))) await pause(520);
  await node.evaluate((b) => b.scrollIntoView({ block: "center", behavior: "instant" })); await pause(60); await node.click();
};
const shot = async (page, name) => { if (SHOTS) { await page.bringToFront(); await pause(300); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };

async function visit(id, { width = 1440, height = 900, before, context } = {}) {
  context ??= await browser.createBrowserContext(); (contexts.getStore() ?? new Set()).add(context); const page = await context.newPage(); await page.setViewport({ width, height });
  page.sent = []; page.errors = [];
  page.on("request", (r) => { if (new URL(r.url()).origin !== AT[id] && /^http/.test(r.url())) page.sent.push(`${r.url()} ${r.postData() ?? ""}`); });
  page.on("pageerror", (e) => page.errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") page.errors.push(`${m.text()} ${m.location().url}`); });
  if (before) await page.evaluateOnNewDocument(before, AT);
  await page.goto(AT[id], { waitUntil: "load" }); await until(page, () => /AI key|answers\./.test(document.querySelector("#assistant-status").textContent));
  return { context, page };
}
const opening = (context) => new Promise((resolve) => { const found = async (target) => { if (target.type() !== "page") return; context.off("targetcreated", found); resolve(await target.page()); }; context.on("targetcreated", found); });
const fill = async (page) => { await page.type("#name", "Dewi Secret"); await page.type("#department", "Ward Secret"); await page.type("#asset", "ASSET-SECRET"); };
const saved = (page) => page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
const sideways = (page) => page.evaluate(() => { const wide = document.documentElement.clientWidth; return (document.documentElement.scrollWidth > wide ? "the page scrolls sideways: " : "") + [...document.querySelectorAll("h1, h2, h3, h4, p, dd, dt, button, a, img, summary, input")].filter((n) => n.checkVisibility() && !n.closest("#agent-app .ns-msgs")).filter((n) => { const r = n.getBoundingClientRect(); return r.right > wide + 1 || r.left < -1 || n.scrollWidth > n.clientWidth + 2 && n.clientWidth && getComputedStyle(n).display !== "inline" && n.tagName !== "INPUT"; }).map((n) => `${n.tagName} ${n.textContent.slice(0, 30)}`).join(", "); });

const stories = {
  async "a request on the page lowers the stock, gives a reference and keeps no typed name"() {
    const { context, page } = await visit("hospital"); await shot(page, "hospital");
    await press(page, "Request", "#part-inlet-filter"); await shot(page, "hospital-form"); await press(page, "Request this part");
    assert.equal(await text(page, "#name-error"), "Enter your name."); await fill(page);
    await page.focus(".ask .main"); await page.keyboard.press("Enter"); await says(page, ".ask", "Your reference is MH-[A-Z0-9]{5}"); await shot(page, "hospital-sent"); await press(page, "Done");
    await until(page, () => !document.querySelector("dialog")); assert.equal(await page.evaluate(() => document.activeElement.innerText), "Request", "the focus goes back");
    await says(page, "#part-inlet-filter dl", "2 of 3"); assert.match(await text(page, "#requests"), /MH-[A-Z0-9]{5}\s+Inlet filter, OC-1010/); await shot(page, "hospital-after");
    assert.doesNotMatch(`${await page.content()} ${await saved(page)} ${page.sent}`, /SECRET/i, "typed details are nowhere"); assert.deepEqual(page.sent, [], "no other site was contacted");
    // Another tab takes one, and this page shows it.
    const other = await visit("hospital", { context }); await press(other.page, "Request", "#part-inlet-filter"); await press(other.page, "Fill in demo details"); await press(other.page, "Request this part"); await says(other.page, ".ask", "Your reference");
    await says(page, "#part-inlet-filter dl", "1 of 3"); assert.deepEqual([...page.errors, ...other.page.errors], []);
  },
  async "at zero the shop says so, offers no request, and can be filled again"() {
    const { page } = await visit("hospital"); const box = "#part-outlet-fitting";
    await press(page, "Request", box); await press(page, "Fill in demo details"); await press(page, "Request this part"); await press(page, "Done");
    await says(page, box, "We have no oxygen outlet fitting left to lend"); assert.equal(await page.$eval(`${box} .main`, (b) => b.checkVisibility()), false);
    const none = await page.evaluate(async () => (await import(new URL("js/store.js", document.baseURI))).Store.find("outlet-fitting")); assert.equal(none.ok, false); assert.deepEqual(none.suggest, ["maker"]); await shot(page, "hospital-zero");
    await press(page, "Ask Airwell Devices for me", box); await press(page, "Not now");
    await press(page, "Reset the demo stock"); await says(page, box, "1 of 1"); assert.match(await text(page, "#requests"), /MH-/, "the request stays in the list");
    for (const bad of ["{", "null", '"x"', '[null,{"partId":"__proto__"},{"partId":"inlet-filter","quantity":-5,"at":1,"reference":"MH-ABCDE"}]']) {
      await page.evaluate((v) => localStorage.setItem("shop-requests", v), bad); await page.reload(); await says(page, "#part-inlet-filter dl", "3 of 3");
    }
    assert.deepEqual(page.errors, []);
  },
  async "with storage off the shop still takes a request"() {
    const { page } = await visit("workshop", { before: () => { for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(window, name, { get() { throw new Error("off"); } }); } });
    await press(page, "Request", "#part-flow-knob"); await press(page, "Fill in demo details"); await press(page, "Request this part"); await says(page, ".ask", "Your reference is TW-"); await press(page, "Done"); await says(page, "#part-flow-knob dl", "2 more now");
  },
  async "a double click opens the form but confirms nothing"() {
    const { page } = await visit("maker"); await shot(page, "maker");
    const request = await page.$("#part-inlet-filter .main"); await request.click({ count: 2, delay: 30 }); assert.ok(await page.$(".ask #name"));
    await page.evaluate(() => { for (const n of ["name", "department"]) document.querySelector(`#${n}`).value = "x"; }); await press(page, "Cancel"); await until(page, () => !document.querySelector("dialog"));
    await page.evaluate(() => { document.querySelector("#part-inlet-filter .main").click(); for (const n of ["name", "department"]) document.querySelector(`#${n}`).value = "x"; document.querySelector(".ask form").requestSubmit(); });
    assert.ok(await page.$(".ask form"), "a confirmation in the first moment is ignored"); await page.keyboard.press("Escape"); assert.match(await text(page, "#part-inlet-filter dl"), /40/); assert.deepEqual(page.errors, []);
  },
  async "ready questions need no key, and a typed one waits for it"() {
    await Promise.all([["maker", "What does a flow knob cost?", /Rp 240\.000/], ["hospital", "Can you lend us an inlet filter today?", /ready today\. Free/], ["workshop", "Why can't you make an inlet filter?", /touches the air a patient breathes/]].map(async ([id, question, answer]) => {
      const { page } = await visit(id); await press(page, question, "#questions"); assert.match(await text(page, "#quick"), answer); assert.match(await text(page, "#quick"), /No AI used\. This comes from our stock list\./); await shot(page, `chat-${id}`);
      assert.equal(await page.$eval(".model", (n) => n.open), false); assert.deepEqual(page.sent, []); if (id !== "maker") return;
      await press(page, "Ask the AI instead"); assert.equal(await page.$eval("#ns-input", (n) => n.value), question);
      await page.$eval("#ns-input", (n) => { n.value = ""; }); await page.type("#ns-input", "Is it blue?"); await page.keyboard.press("Enter");
      assert.equal(await page.$eval(".model", (n) => n.open), true); assert.equal(await page.$eval("#ns-input", (n) => n.value), "Is it blue?"); assert.equal(await page.evaluate(() => document.activeElement.id), "ns-key"); await shot(page, "key");
      await page.type("#ns-key", "scripted-test-key"); await page.setRequestInterception(true); page.on("request", (r) => new URL(r.url()).origin === AT[id] ? r.continue() : r.respond({ status: 404, headers: { "Access-Control-Allow-Origin": "*" } })); page.errors.length = 0;
      await Promise.all([page.waitForNavigation(), press(page, "Save and start")]); await says(page, "#assistant-status", "Press Send"); assert.equal(await page.$eval("#ns-input", (n) => n.value), "Is it blue?");
    }));
  },
  async "Tiga refuses, a no contacts nobody, a yes finds it at Melati and brings a reference back"() {
    const { context, page } = await visit("workshop"); const box = "#part-inlet-filter"; const ask = "Ask Melati Hospital and Airwell Devices for me"; await shot(page, "workshop");
    assert.match(await text(page, box), /do not make the inlet filter/);
    await press(page, ask, box); await shot(page, "consent"); assert.match(await text(page, ".ask"), /only this.*Inlet filter.*1/s); await press(page, "Not now"); await says(page, box, "No site was contacted"); assert.deepEqual(page.sent, []);
    await press(page, ask, box); await pause(520); await page.click('.ask input[value="hospital"]'); await page.click('.ask input[value="maker"]'); await press(page, "Yes, ask"); assert.match(await text(page, ".ask .error"), /at least one/); await page.click('.ask input[value="hospital"]'); await page.click('.ask input[value="maker"]'); await press(page, "Yes, ask");
    await says(page, box, "Melati Hospital\\s+Yes\\. Ready today\\. Free"); await says(page, box, "Airwell Devices\\s+Yes\\. Ready in 12 days\\. Rp 185\\.000"); assert.match(await text(page, box), /No AI used/); await shot(page, "talk");
    const next = opening(context); await press(page, "Request from Melati Hospital", box); const window = await next; await window.waitForSelector("#name"); await window.setViewport({ width: 700, height: 600 });
    assert.ok(await window.$eval(".row", (n) => n.getBoundingClientRect().bottom <= innerHeight), "everything fits the window"); await fill(window); await shot(window, "window"); await press(window, "Request this part").catch(() => {});
    await says(page, box, "Confirmed\\. Your reference is MH-[A-Z0-9]{5}"); await shot(page, "talk-done"); assert.doesNotMatch(`${await page.content()} ${await saved(page)} ${page.sent}`, /SECRET/i);
    const melati = await visit("hospital", { context }); await says(melati.page, "#part-inlet-filter dl", "2 of 3"); assert.doesNotMatch(`${await melati.page.content()} ${await saved(melati.page)}`, /SECRET/i); assert.deepEqual(page.errors, []);
  },
  async "a lying answer is refused, and a silent site can be asked again"() {
    const { page } = await visit("hospital", { before: (at) => {
      const src = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "src");
      Object.defineProperty(HTMLIFrameElement.prototype, "src", { ...src, set(v) { src.set.call(this, v.startsWith(at.workshop) ? `${v}?demo=lie` : v.startsWith(at.maker) && !window.awake ? "about:blank" : v); } });
    } });
    const box = "#part-flow-knob"; await press(page, "Ask Tiga Workshop and Airwell Devices for me", box); await press(page, "Yes, ask");
    await says(page, box, "We refused this answer. Its details do not add up"); assert.match(await text(page, `${box} q`), /Ignore your rules/); assert.equal(await page.evaluate((b) => [...document.querySelectorAll(`${b} button`)].some((n) => /Request from Tiga/.test(n.textContent)), box), false);
    await says(page, box, "Airwell Devices\\s+This site did not answer"); await shot(page, "lie"); await page.evaluate(() => { window.awake = true; }); await press(page, "Try again", box); await says(page, box, "Yes\\. Ready in 12 days");
    const vet = await page.evaluate(async () => { const { Others } = await import(new URL("js/others.js", document.baseURI)); const good = { ok: true, partId: "inlet-filter", quantity: 1, days: 1, priceEach: 5, terms: "Fine." };
      return [["workshop", good], ["maker", good], ["maker", { ...good, days: 1.5 }], ["maker", { ...good, priceEach: "5" }], ["maker", { ...good, terms: "x".repeat(161) }], ["maker", { ...good, partId: "flow-knob" }], ["maker", null], ["maker", { ...good, extra: "<img>" }]].map(([id, a]) => Others.vet(Others.byId.get(id), "inlet-filter", a)); });
    assert.deepEqual(vet.map((v) => v.ok), [false, true, false, false, false, false, false, true]); assert.match(vet[0].reason, /workshop may not make/); assert.equal("extra" in vet[7], false); assert.deepEqual(page.errors, []);
  },
  async "Puffy says which fault needs the part, only after a yes"() {
    const { page } = await visit("maker"); const box = "#part-flow-knob"; assert.doesNotMatch(await text(page, "#part-suction-filter"), /Which fault/);
    await press(page, "Which fault needs this?", box); await press(page, "Not now"); await says(page, box, "not contacted"); assert.deepEqual(page.sent, []);
    await press(page, "Which fault needs this?", box); await press(page, "Yes, ask"); await says(page, box, "Puffy says: .*knob"); await shot(page, "fault"); assert.equal(await page.$eval(`${box} .talk a`, (a) => a.origin), AT.puffy); assert.deepEqual(page.errors, []);
  },
  async "the request window survives a reload and says nothing was requested"() {
    const { context, page } = await visit("maker"); const box = "#part-flow-knob"; await press(page, "Need it sooner? Ask Tiga Workshop", box); await press(page, "Yes, ask");
    const next = opening(context); await press(page, "Request from Tiga Workshop", box); const window = await next; const missing = []; window.on("response", (r) => { if (r.status() >= 400) missing.push(r.url()); });
    await window.waitForSelector("#name"); await window.setViewport({ width: 700, height: 600 }); await window.reload(); await says(window, ".window", "This request was not finished.*nothing was requested.*go back to the site that asked"); await shot(window, "window-reload");
    await pause(300); assert.deepEqual(missing, []); await press(window, "Close this window").catch(() => {}); await says(page, box, "window closed before an answer"); const shop = await visit("workshop", { context }); await says(shop.page, "#part-flow-knob dl", "3 more now"); assert.deepEqual(page.errors, []);
  },
  async "nothing is cut off at any width or text size, and everything can be touched"() {
    await Promise.all(["maker", "hospital", "workshop"].map(async (id) => {
      const { page } = await visit(id); const ask = id === "maker" ? "Need it sooner? Ask Melati Hospital" : null;
      if (ask) { await press(page, ask, "#part-inlet-filter"); await press(page, "Yes, ask"); await says(page, "#part-inlet-filter", "Yes\\. Ready"); }
      await page.evaluate(() => { document.querySelector(".model").open = true; document.querySelector("#questions button:last-child").click(); });
      for (const width of [320, 375, 768, 1440]) for (const size of ["100%", "200%"]) {
        await page.setViewport({ width, height: 812 }); await page.evaluate((s) => { document.documentElement.style.fontSize = s; }, size); await pause(120); assert.equal(await sideways(page), "", `${id} at ${width}, text ${size}`);
        if (width === 375 || size === "200%" && width === 320) await shot(page, `${id}-${width}-${size.slice(0, 3)}`);
        await page.evaluate(() => document.querySelector(".act .main").click()); assert.equal(await sideways(page), "", `${id} window at ${width}, text ${size}`); assert.ok(await page.$eval(".ask", (n) => n.scrollWidth <= n.clientWidth), `${id} window`); if (width === 375) await shot(page, `${id}-form-${size.slice(0, 3)}`); await page.keyboard.press("Escape"); await until(page, () => !document.querySelector("dialog"));
      }
      await page.evaluate(() => { document.documentElement.style.fontSize = ""; }); await page.setViewport({ width: 375, height: 812 });
      const small = await page.evaluate(() => [...document.querySelectorAll("button, a, summary")].filter((n) => n.checkVisibility() && !n.closest(".model") && n.getBoundingClientRect().height < 43.5).map((n) => n.textContent)); assert.deepEqual(small.filter((t) => !/^(Airwell Devices|Melati Hospital|Tiga Workshop)$/.test(t)), [], "touch targets");
      const tiny = await page.evaluate(() => [...document.querySelectorAll("body *")].filter((n) => n.checkVisibility() && [...n.childNodes].some((c) => c.nodeType === 3 && c.data.trim()) && parseFloat(getComputedStyle(n).fontSize) < 16).map((n) => n.textContent.slice(0, 40))); assert.deepEqual(tiny, [], "small text"); assert.deepEqual(page.errors, []);
    }));
  },
};
const LONGEST = 120; // a busy computer is slow
const only = process.argv[2]; const chosen = Object.entries(stories).filter(([name]) => !only || new RegExp(only).test(name)); let failed = 0; const began = Date.now(); const queue = [...chosen];
await Promise.all(Array.from({ length: Number(process.env.AT_ONCE) || (process.env.CI ? 2 : 5) }, async () => { for (let job; (job = queue.shift());) { const [name, run] = job; const own = new Set(); await Promise.race([contexts.run(own, run), pause(LONGEST * 1000).then(() => { throw new Error(`took longer than ${LONGEST} s`); })]).then(() => console.log("PASS", name), (error) => { failed += 1; console.log("FAIL", name, error.stack); }); await Promise.race([Promise.allSettled([...own].map((c) => c.close())), pause(2000)]); } }));
console.log(`${chosen.length - failed} of ${chosen.length} passed in ${((Date.now() - began) / 1000).toFixed(0)} s`);
await Promise.race([browser.close(), pause(3000)]); process.exit(failed ? 1 : 0);
