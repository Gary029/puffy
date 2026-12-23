import { squash } from "./guide.js";

const USEFUL = /troubleshoot|trouble shooting|fault|malfunction|problem|symptom|cause|remedy|corrective|does not|insufficient|check|inspect|clean|replace|test|specification|technical data|range|tolerance/gi;

/** One PDF manual, opened in this browser. The file itself never leaves the page. */
export class Manual {
  constructor(title, opened, doc, pages) { Object.assign(this, { title, opened, doc, pages }); }

  static async open(file, title = file.name) {
    if (file.size > 40e6) throw new Error("This file is larger than 40 MB. Try only the pages about problems and tests.");
    const pdf = await import("../vendor/pdf/pdf.js");
    pdf.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdf/pdf.worker.js", import.meta.url).href;
    const opened = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, verbosity: 0 }); let doc;
    try { doc = await opened.promise; }
    catch (error) { throw new Error(error?.name === "PasswordException" ? "This PDF has a password. Use a copy without one." : "Puffy could not open this file. Is it a PDF?"); }
    if (doc.numPages > 300) { opened.destroy(); throw new Error("This manual has more than 300 pages. Try only the pages about problems and tests."); }
    const pages = [];
    for (let n = 1; n <= doc.numPages; n += 1) { const { items } = await (await doc.getPage(n)).getTextContent(); pages.push(items.map((i) => i.str + (i.hasEOL ? "\n" : "")).join(" ").replace(/[ \t]+/g, " ").trim()); }
    if (squash(pages.join("")).length < 300) { opened.destroy(); throw new Error("This manual is a scan, a picture of the pages, so Puffy cannot read its words. Use a PDF whose text you can select."); }
    return new Manual(title.replace(/\.pdf$/i, "").slice(0, 80), opened, doc, pages);
  }

  /** The pages worth reading first, within a limit, in the manual's own order. Or exactly the pages asked for. */
  static pick(pages, wanted = [], limit = 24000) {
    const score = (t) => { const found = t.match(USEFUL) || []; return new Set(found.map((w) => w.toLowerCase())).size * 3 + Math.min(found.length, 30); };
    const order = wanted.length ? wanted.filter((n) => pages[n - 1] !== undefined) : pages.map((t, i) => ({ n: i + 1, s: score(t) })).sort((a, b) => b.s - a.s).map(({ n }) => n);
    const chosen = []; let left = limit;
    for (const n of new Set(order)) { if (left < 200) break; const text = pages[n - 1].slice(0, left); if (!text) continue; chosen.push({ page: n, text }); left -= text.length; }
    const have = new Set(chosen.map((c) => c.page));
    return { pages: chosen.sort((a, b) => a.page - b.page), others: pages.map((t, i) => ({ page: i + 1, startsWith: t.slice(0, 60).replace(/\s+/g, " ") })).filter((p) => !have.has(p.page)).slice(0, 60) };
  }

  /** Draw a page and mark the quoted sentence on it. */
  async draw(canvas, n, quote, width) {
    const page = await this.doc.getPage(n); const base = page.getViewport({ scale: 1 }); const sharp = Math.min(devicePixelRatio || 1, 2);
    const viewport = page.getViewport({ scale: Math.min(4, (width / base.width) * sharp) });
    canvas.width = viewport.width; canvas.height = viewport.height; const g = canvas.getContext("2d");
    this.task?.cancel(); this.task = page.render({ canvas, viewport });
    try { await this.task.promise; } catch (error) { if (error?.name === "RenderingCancelledException") return null; throw error; }
    const { items } = await page.getTextContent(); let text = ""; const owner = [];
    items.forEach((item, i) => { const s = squash(item.str); text += s; for (let k = 0; k < s.length; k += 1) owner.push(i); });
    let start = text.indexOf(squash(quote)); let size = squash(quote).length;
    if (start < 0) for (size = Math.floor(size * 0.9); size > 8 && start < 0; size -= 4) start = text.endsWith(squash(quote).slice(0, size)) ? text.length - size : -1; // it runs on to the next page
    if (start < 0) return null;
    g.globalCompositeOperation = "multiply"; g.fillStyle = "#ffe27a"; let top = Infinity;
    for (const i of new Set(owner.slice(start, start + size))) {
      const { transform: [a, b, , , x, y], width: w, height: h } = items[i]; const tall = h || Math.hypot(a, b);
      const [x1, y1, x2, y2] = [...viewport.convertToViewportPoint(x, y - tall * 0.25), ...viewport.convertToViewportPoint(x + w, y + tall)];
      g.fillRect(Math.min(x1, x2) - 2, Math.min(y1, y2), Math.abs(x2 - x1) + 4, Math.abs(y2 - y1)); top = Math.min(top, y1, y2);
    }
    g.globalCompositeOperation = "source-over";
    return top / canvas.height; // where to scroll to
  }

  close() { this.task?.cancel(); this.opened.destroy(); }
}
