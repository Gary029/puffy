// Draws the list of all machines and the past repairs. The rules behind it are in fleet.js and history.js.
import { exampleCsv, fleetFrom, machines, own } from "./fleet.js";
import { History, recordsCsv } from "./history.js";
import { Library } from "./library.js";
import { $, Clicks, el } from "./dom.js";

/** One reading of the last 30 days as a small line. The dashed line is its limit. */
export function sparkline({ values, limit, unit, reading, days }) {
  const seen = values.filter(Number.isFinite); const low = Math.min(limit, ...seen) - 0.5; const high = Math.max(...seen, limit) + 0.5; const y = (v) => 38 - ((v - low) / (high - low)) * 34;
  const NS = "http://www.w3.org/2000/svg"; const svg = document.createElementNS(NS, "svg"); const add = (tag, a) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(a)) n.setAttribute(k, v); svg.append(n); };
  for (const [k, v] of Object.entries({ viewBox: "0 0 120 42", width: 120, height: 42, role: "img", "aria-label": `${unit}, ${reading.toLowerCase()} over 30 days` })) svg.setAttribute(k, v);
  add("line", { x1: 0, x2: 120, y1: y(limit), y2: y(limit), class: "limit" });
  add("polyline", { points: values.map((v, i) => Number.isFinite(v) ? `${(i / (values.length - 1)) * 120},${y(v).toFixed(1)}` : "").join(" ").trim(), class: days === undefined ? "calm" : "warn" }); return svg;
}

const when = (at) => new Date(at).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** 2027-01-30 as 30 Jan 2027. */
const dayOf = (day) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** A repair record as a list of facts. */
export function recordView(r) {
  return el("dl", { className: "record", "aria-label": "Repair record" }, ...recordRows(r).flatMap(([k, v]) => [el("dt", { textContent: k }), el("dd", { textContent: v })]));
}
export const recordText = (r) => recordRows(r).map(([k, v]) => `${k}: ${v}`).join("\n");
function recordRows(r) {
  const parts = r.parts.map((p) => [`${[p.name, p.number].filter(Boolean).join(" ")}${p.source ? ` from ${p.source}` : ""}`, p.reference && `reference ${p.reference}`, p.total].filter(Boolean).join(", ")); const n = (word, i) => r.parts.length > 1 ? `${word}, ${i + 1}` : word;
  return [["Machine", r.unit === r.machine ? r.unit : `${r.unit}, ${(r.machine ?? "").toLowerCase()}`], ["Fault", [r.fault, r.then].filter(Boolean).join(", then: ")], ["Before", r.before], ...(parts.length ? r.parts.flatMap((p, i) => [[n("Part", i), parts[i]], [n("Part terms", i), p.terms], [n("Give back", i), p.due && (p.returned ? `sent on ${dayOf(p.returned)}` : `send a new one by ${dayOf(p.due)}`)]]) : [["Part", "None"]]),
    ...(r.found.length ? [["Checked", r.found.map((t) => t.replace(/\.$/, "")).join(". ")]] : []),
    ...r.checks.map((c, i) => [r.checks.length > 1 ? `Measured, ${i + 1}` : "Measured", `${c.passed ? "Passed" : `Failed: ${c.result.toLowerCase()}`}. ${c.line}. By ${c.name}, ${when(c.at)}${c.demo ? ". Demo readings, not a real measurement" : ""}`]),
    ["Result", r.result[0].toUpperCase() + r.result.slice(1)], ["Back in use", r.back && `${when(r.back.at)}, by ${r.back.by || "someone who gave no name"}`], ["Started", when(r.at)]].filter(([, v]) => v);
}

function download(name, text) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${text}`], { type: "text/csv;charset=utf-8" })); el("a", { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/** A saved place back into its guide and its machine. */
export const placeOf = (place) => { const [id, unit] = String(place).split("|"); const kit = Library.get(id); return { kit, unit: unit ?? kit?.unit }; };
const FEW = 8; // rows shown before "Show all"

export class FleetView {
  static find = ""; static whole = false; static past = false;
  /** The machines Puffy has a guide for, with the state of each open job. */
  static benches(app) {
    const now = app.machine; const places = new Map(Library.kits.map((kit) => [kit.id, { kit, unit: kit.unit }]));
    for (const place of Object.keys(History.allOpen())) { const at = placeOf(place); if (at.kit) places.set(place, at); }
    places.delete(now.place); return [...[...places].map(([place, at]) => ({ ...at, state: FleetView.saved(place, at, now) })), { kit: now.kit, unit: now.unit, state: now.asking ? null : now.state() }];
  }
  static saved(place, { kit, unit }, now) { const { job } = History.open(place); if (!job) return null; const m = new now.constructor("", kit); m.unit = unit; return m.restore(job).ok ? m.state() : null; }

  static draw(app) {
    const list = machines(FleetView.benches(app)); const mine = own.get(); const worst = list.filter((r) => r.level < 2).length;
    $("#fleet-about").textContent = `${list.length} machines. ${worst === 0 ? "None needs work now." : worst === 1 ? "1 needs work." : `${worst} need work.`} ${mine ? `The readings are from your own file, up to ${new Date(Math.max(...mine.map((m) => m.end))).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}, and the file stays in this browser.` : "The readings and dates are made up."} The dashed line is the limit, over the last 30 days.`;
    const found = list.filter((r) => r.unit.toLowerCase().includes(FleetView.find)); const shown = FleetView.whole || FleetView.find ? found : found.slice(0, FEW);
    $("#fleet-search").hidden = list.length <= FEW; const more = $("#fleet-more"); more.hidden = Boolean(FleetView.find) || list.length <= FEW; more.textContent = FleetView.whole ? "Show fewer" : `Show all ${list.length} machines`;
    $("#fleet-none").hidden = found.length > 0;
    $("#fleet-list").replaceChildren(...shown.map((r) => el("li", { "data-level": r.level },
      el("p", { className: "who" }, el("b", { textContent: r.unit }), r.type === r.unit ? "" : ` ${r.type}`),
      el("p", { className: "what" }, el("strong", { textContent: r.status }), ` ${r.why} `, el("button", { type: "button", className: "link", textContent: r.level === 0 ? "Go on with it" : "Check or repair it", "aria-label": `${r.level === 0 ? "Go on with" : "Check or repair"} ${r.unit}`, onclick: () => app.use(r.kitId, false, r.unit) })),
      r.trend ? sparkline(r.trend) : el("span", {}),
      el("p", { className: "dates" }, `Last check: ${r.last}. `, r.late ? el("strong", { textContent: r.due === "now" ? "Next: not planned" : `Was due: ${r.due}` }) : `Next: ${r.due}`))));
    $("#fleet-demo").hidden = !mine;
    const owed = History.owed(); const today = new Date().toISOString().slice(0, 10); $("#owed").hidden = !owed.length;
    $("#owed-list").replaceChildren(...owed.map((o) => el("li", {}, el("p", {}, el("b", { textContent: `${o.name} for ${o.unit}.` }), ` Send a new one to ${o.source} by `, el("strong", { textContent: dayOf(o.due) }), `.${o.due < today ? " This is late." : ""} Reference ${o.reference}.`),
      el("button", { type: "button", className: "link", textContent: "We sent it", "aria-label": `We sent the ${o.name.toLowerCase()} to ${o.source}`, onclick: () => { History.giveBack(app.machine, o.reference); FleetView.draw(app); $("#records-title").focus(); } }))));
    const saved = History.saved().reverse(); $("#records-title").textContent = `Repairs saved in this browser: ${saved.length}`; $("#records-tools").hidden = !saved.length;
    $("#records-list").replaceChildren(...(saved.length ? (FleetView.past ? saved : saved.slice(0, FEW)).map((r) => el("details", {}, el("summary", { textContent: `${when(r.at)}: ${r.unit}, ${r.fault.toLowerCase()}, ${r.result}` }), recordView(r))) : [el("p", { textContent: "None yet. Puffy saves a repair from its first step, also when a check fails." })]));
    $("#records-more").hidden = saved.length <= FEW; $("#records-more").textContent = FleetView.past ? "Show fewer" : `Show all ${saved.length} repairs`;
  }

  static start(app) {
    $("#fleet-find").oninput = (e) => { FleetView.find = e.target.value.trim().toLowerCase(); FleetView.draw(app); };
    $("#fleet-more").onclick = () => { FleetView.whole = !FleetView.whole; FleetView.draw(app); }; $("#records-more").onclick = () => { FleetView.past = !FleetView.past; FleetView.draw(app); };
    $("#fleet-own").onclick = () => FleetView.add(app);
    $("#fleet-demo").onclick = () => { own.set(null); FleetView.draw(app); $("#fleet-title").focus(); };
    $("#records-save").onclick = () => download("puffy-repairs.csv", recordsCsv(History.saved()));
    $("#records-delete").onclick = async () => { if (await app.dialog("Delete the saved repairs?", [el("p", { textContent: "Every repair saved in this browser is deleted, also the names in it. This cannot be undone. A repair that is still open goes on, without the names. Save the spreadsheet first if you need the records." })], "Delete them", "Keep them")) { History.clear(app.machine); FleetView.draw(app); $("#records-title").focus(); } };
  }

  /** The hospital's own readings, from a spreadsheet. The file stays in the browser. The AI gets names and the latest readings when someone asks it about the machines. */
  static add(app) {
    const box = el("dialog", { className: "ask" }); box.setAttribute("aria-labelledby", "own-title"); const file = el("input", { type: "file", accept: ".csv,text/csv", id: "fleet-file" }); const error = el("p", { className: "notice", role: "alert", hidden: true });
    const fail = (text) => { error.textContent = text; error.hidden = false; };
    const read = async () => {
      if (!file.files[0]) { fail("Choose a file first."); return; }
      try { const { fleet, skipped } = fleetFrom(await file.files[0].text()); if (!own.set(fleet)) { fail("This browser does not let the page keep the file."); return; } box.close(); FleetView.draw(app); if (skipped) $("#fleet-about").textContent += ` ${skipped} ${skipped === 1 ? "row was" : "rows were"} left out, because the date or a number could not be read.`; $("#fleet-title").focus(); } catch (e) { fail(e.message); }
    };
    box.append(el("h2", { id: "own-title", tabIndex: -1, autofocus: true, textContent: "Use your own readings" }),
      el("p", { textContent: "Save your spreadsheet as CSV, with one row for each machine and day: machine, date, pressure in kPa, oxygen in %. Write dates as 2026-12-30 or 30/12/2026, day first. A column \"last check\" or \"last service\" is optional. The guide and the limits fit one 5 L/min oxygen machine, so compare them with your own manual. The file stays in this browser. If you ask the AI about your machines, it gets their names and latest readings." }),
      el("label", { className: "file" }, "CSV file", file), error,
      el("div", { className: "row" }, el("button", { type: "button", className: "main", textContent: "Use this file", onclick: read }), el("button", { type: "button", className: "plain", textContent: "Get an example file", onclick: () => download("puffy-readings-example.csv", exampleCsv()) }), el("button", { type: "button", className: "plain", textContent: "Not now", onclick: () => box.close() })));
    box.addEventListener("close", () => box.remove()); document.body.append(box); box.showModal(); Clicks.moved();
  }
}
