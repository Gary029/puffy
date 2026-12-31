// Asks each partner's own agent one question on its own site, with a real model. The key stays on the server: set PUFFY_AI_SERVER=https://.../v1
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import { startIncluded } from "./included-site.mjs";

if (!process.env.PUFFY_AI_SERVER) { console.error("Set PUFFY_AI_SERVER first."); process.exit(2); }
const SHOPS = [["Airwell Devices", 8096, "Do you have an inlet filter for the OC-04? How soon and what price?", [/12 days/i, /185[.,]?000/]], ["Melati Hospital", 8097, "Can you lend us an inlet filter today?", [/today/i, /30 days/i]], ["Tiga Workshop", 8098, "Can you make an inlet filter for an oxygen machine?", [/not|cannot|can't|don't/i, /air|patient|breath/i]]];
const site = await startIncluded({ key: "kept-on-the-server", remote: process.env.PUFFY_AI_SERVER });
const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--enable-gpu", "--use-angle=default"] }); let failed = 0;
await Promise.all(SHOPS.map(async ([name, port, text, says]) => {
  const page = await (await browser.createBrowserContext()).newPage(); let r;
  try {
    await page.goto(`http://localhost:${port}/`); await page.waitForSelector("#questions button", { timeout: 30000 }); await page.waitForFunction(() => window.__nsweb && document.querySelector("#ns-input"), { timeout: 30000 });
    r = await page.evaluate(async (text) => {
      const tools = []; window.__nsweb.trace.addEventListener("event", ({ detail: e }) => { if (e.kind === "tool" && e.phase === "start") tools.push(e.tool); });
      const pick = () => [...document.querySelectorAll("#ns-msgs > .ns-msg.bot:not(.ns-consent):not(.ns-turn-status)")]; const before = pick().length;
      document.querySelector("#ns-input").value = text; document.querySelector("#ns-send").click(); const bar = document.querySelector(".ns-inputbar"); const began = performance.now(); let started = false;
      while (performance.now() - began < 90000) {
        await new Promise((r) => setTimeout(r, 60)); for (const c of document.querySelectorAll(".ns-consent-actions")) [...c.querySelectorAll("button")].find((b) => b.textContent.trim() === "Allow")?.click();
        if (bar.dataset.turnActive === "true") started = true; else if (started) break;
      }
      const now = pick(); return { tools, answer: now.length > before ? now.at(-1).innerText.trim().replace(/\s+/g, " ") : "" };
    }, text);
  } catch (e) { r = { tools: [], answer: "", error: e.message }; }
  const ok = r.answer && !r.answer.startsWith("⚠️") && r.tools.length && says.every((s) => s.test(r.answer)); failed += !ok;
  console.log(`${ok ? "PASS" : "FAIL"} ${name} | used ${r.tools.join(", ") || "no tools"} | ${r.error ?? r.answer.slice(0, 500)}`);
}));
await browser.close(); site.stop(); process.exit(failed ? 1 : 0);
