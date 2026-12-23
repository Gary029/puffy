// Writes the made-up example manual, sites/puffy/samples/embun-n1-manual.pdf. Run it again only when the text changes.
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";
const executablePath = process.env.CHROME || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(existsSync);
const row = (cause, fix) => `<tr><td>${cause}</td><td>${fix}</td></tr>`;
const table = (rows) => `<table><tr><th>Cause</th><th>What to do</th></tr>${rows.join("")}</table>`;
const html = `<!doctype html><title>Embun N1 service manual</title><style>
@page { size: A5; margin: 16mm 14mm; } body { font: 10.5pt/1.45 Arial, sans-serif; color: #111; } section { break-after: page; } section:last-child { break-after: auto; }
h1 { font-size: 22pt; margin: 0 0 4mm; } h2 { font-size: 14pt; margin: 0 0 3mm; } h3 { font-size: 11pt; margin: 6mm 0 2mm; } table { width: 100%; border-collapse: collapse; } td, th { border: 1px solid #888; padding: 2mm; text-align: left; vertical-align: top; width: 50%; } .made { border: 1px solid #111; padding: 3mm; }</style>
<section><h1>Embun N1</h1><p>Compressor nebuliser. Service manual.</p><p class="made">This manual and this machine are made up for the Puffy demo. Do not use it to repair anything.</p>
<h3>Main parts</h3><p>Housing with carrying handle. Compressor with motor. Cooling fan. Air filter in the top cover. Power switch. Air outlet with air tube. Medicine cup in the holder on the side.</p>
<h3>Before any work</h3><p>Disconnect the patient. Switch the unit off and pull the mains plug.</p></section>
<section><h2>Troubleshooting</h2><h3>Little or no mist</h3>${table([row("Air tube bent or loose.", "Straighten the tube and push both ends on firmly."), row("Nozzle in the medicine cup blocked.", "Wash the cup in warm water and let it dry in the air. Never clear the nozzle with a needle."), row("Air filter grey or wet.", "Replace the filter. Do not wash it.")])}
<h3>Unit does not start</h3>${table([row("Mains plug loose.", "Push the plug fully into the wall socket."), row("Unit too hot. The thermal switch has opened.", "Switch the unit off and let it cool for 30 minutes."), row("Fuse defective.", "The fuse may only be replaced by a qualified engineer.")])}</section>
<section><h2>Test after every repair</h2><p>Connect a pressure gauge to the air outlet, close the outlet and run the unit for 1 minute. The pressure must be between 180 and 260 kPa.</p><p>If the pressure is outside this range, do not return the unit to use.</p><h3>Technical data</h3><p>Air flow 6 L/min. Noise 55 dB. Weight 1.8 kg.</p></section>`;
const browser = await puppeteer.launch({ executablePath, headless: true }); const page = await browser.newPage(); await page.setContent(html);
mkdirSync(new URL("../sites/puffy/samples/", import.meta.url), { recursive: true });
await page.pdf({ path: fileURLToPath(new URL("../sites/puffy/samples/embun-n1-manual.pdf", import.meta.url)), preferCSSPageSize: true }); await browser.close();
