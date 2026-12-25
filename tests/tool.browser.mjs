// Opens Machine Maker's example in real Chrome, served from its own folder. Build it first with: npm run build:tool
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "../dist-tool/machine-maker"); const TYPES = { ".html": "text/html", ".js": "text/javascript" };
const server = http.createServer(async (req, res) => {
  const file = path.join(root, new URL(req.url, "http://x").pathname.replace(/\/$/, "/index.html"));
  try { const body = await readFile(file); res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const browser = await puppeteer.launch({ executablePath, headless: true, args: process.env.CI ? ["--enable-unsafe-swiftshader"] : [] });
try {
  const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 820 }); const errors = [];
  page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/example/`); await page.waitForSelector("#stage canvas"); await page.waitForFunction(() => document.querySelectorAll("#parts button").length === 7);
  const press = (text) => page.evaluate((t) => [...document.querySelectorAll("button")].find((b) => b.textContent === t).click(), text);
  const label = () => page.waitForFunction(() => { const t = document.querySelector("#tag"); return !t.hidden && t.textContent; }, { timeout: 15000, polling: 100 }).then((h) => h.jsonValue());
  await press("Heating coil"); assert.equal(await label(), "Heating coil"); assert.equal(await page.$eval("#open", (b) => b.textContent), "Close it");
  await new Promise((r) => setTimeout(r, 1500)); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/machine-maker.png` });
  const hit = await page.evaluate(() => { const { view } = window.example; const box = view.renderer.domElement.getBoundingClientRect(); // the marked part can be seen and clicked, so nothing hides it
    for (let y = 0; y < box.height; y += 6) for (let x = 0; x < box.width; x += 6) if (view.partAt({ clientX: box.left + x, clientY: box.top + y })?.id === "heater") return true; return false; });
  assert.ok(hit, "the marked part is in sight");
  await press("Air compressor"); assert.equal(await page.$eval("#name", (n) => n.textContent), "Workshop air compressor"); await press("Safety valve"); assert.equal(await label(), "Safety valve");
  await press("Check the guide"); const result = await page.$eval("#result", (n) => n.innerText); assert.match(result, /Refused[\s\S]*2 drops of oil/); assert.match(result, /left out[\s\S]*Never use soap/);
  await page.$eval("#spec", (t) => { t.value = "{ not json"; }); await press("Draw it"); assert.match(await page.$eval("#error", (n) => n.textContent), /not valid JSON/);
  await page.evaluate(() => window.example.view.dispose()); assert.equal(await page.$("#stage canvas"), null); assert.deepEqual(errors, []);
  console.log("Machine Maker's example works in Chrome.");
} finally { await browser.close(); server.close(); }
