// The list of all machines, worst first, and a hospital's own readings from a spreadsheet. Plain code, no AI.
import { FLEET, warningOf, watch } from "./watch.js";
import { History } from "./history.js";
import { OXYGEN } from "./rules.js";
const KEY = "puffy-fleet"; const DAY = 86400000; const LONGEST = 30; // days followed
export const EVERY = 180; // days between checks. A made-up hospital rule.
/** A cell as a number. null: empty. NaN: something is there, but it is no number Puffy can use. */
const num = (t) => { const s = String(t ?? "").trim(); if (!s || /^(?:-|n\/?a)$/i.test(s)) return null; const [, v] = /^(\d+(?:[.,]\d+)?)\s*(?:%|kpa)?$/i.exec(s) ?? []; return v === undefined ? NaN : Number(v.replace(",", ".")); };
/** A day, as days since 1970. 2026-12-30, or 30/12/2026 with the day first. A day that does not exist, or lies ahead, is null. */
const dayOf = (t) => {
  const s = String(t ?? "").trim(); const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(s); const own = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/.exec(s); if (!iso && !own) return null;
  const [y, m, d] = (iso ? iso.slice(1) : own.slice(1).reverse()).map(Number); const at = new Date(Date.UTC(y, m - 1, d)); return at.getUTCMonth() === m - 1 && at.getUTCDate() === d && y > 1999 && at.getTime() < Date.now() + DAY ? at.getTime() / DAY : null;
};

/**
 * Read a table of daily readings: a heading row, then one row for each machine and day.
 *
 * :param text: What the spreadsheet program saved as CSV. Commas, semicolons and tabs all work.
 * :return: {fleet, skipped}, in the form watch() reads.
 * :raises Error: In plain words, when the file cannot be used.
 */
export function fleetFrom(text) {
  const lines = String(text).replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim()); if (lines.length < 2) throw new Error("This file has no readings.");
  if (lines.length > 20000) throw new Error("This file is too long. Use the last 30 days only.");
  const mark = ["\t", ";", ","].find((c) => lines[0].includes(c)); if (!mark) throw new Error("The first row must name the columns: machine, date, pressure, oxygen.");
  const split = (l) => (l.match(new RegExp(`("(?:[^"]|"")*"|[^${mark}]*)(?:${mark}|$)`, "g")) ?? []).slice(0, 12).map((c) => c.replace(new RegExp(`${mark}$`), "").trim().replace(/^"|"$/g, "").replaceAll('""', '"'));
  const head = split(lines[0]).map((h) => h.toLowerCase()); const at = (...names) => head.findIndex((h) => names.some((n) => h.startsWith(n)));
  const col = { unit: at("machine", "unit", "asset"), date: at("date", "day"), pressure: at("pressure"), purity: at("oxygen", "purity", "o2"), checked: at("last check", "last service", "last inspection", "last maintenance", "last pm", "last calibration") };
  if (col.unit < 0 || col.date < 0 || (col.pressure < 0 && col.purity < 0)) throw new Error("The first row must name the columns: machine, date, pressure, oxygen.");
  const units = new Map(); let skipped = 0;
  for (const cells of lines.slice(1).map(split)) {
    const unit = cells[col.unit]?.replace(/[\u0000-\u001f|]/g, " ").trim().slice(0, 40); const day = dayOf(cells[col.date]);
    const pressure = num(cells[col.pressure]); const purity = num(cells[col.purity]);
    if (!unit || day === null || (pressure === null && purity === null) || [pressure, purity].some((v) => v !== null && !(v >= 0 && v <= 100))) { skipped += 1; continue; }
    const seen = units.get(unit) ?? { days: new Map(), checked: null }; const before = seen.days.get(day); const lower = (a, b) => a === null || a === undefined ? b : b === null ? a : Math.min(a, b); // two rows for one day: the worse value counts
    seen.days.set(day, { pressure: lower(before?.pressure, pressure), purity: lower(before?.purity, purity) }); const last = dayOf(cells[col.checked]); if (last !== null) seen.checked = last * DAY; units.set(unit, seen);
  }
  if (!units.size) throw new Error("No row could be read. Write dates as 2026-12-30 or 30/12/2026, and one number in each cell.");
  if (units.size > 300) throw new Error("This page follows at most 300 machines.");
  const fleet = [...units].map(([unit, { days, checked }]) => { const end = Math.max(...days.keys()); const list = (key) => Array.from({ length: LONGEST }, (_, i) => days.get(end - LONGEST + 1 + i)?.[key] ?? null); return { unit, own: true, end: end * DAY, checkedAt: checked, log: { pressure: list("pressure"), purity: list("purity") } }; });
  return { fleet, skipped };
}

export const own = {
  get() { try { const f = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(f) && f.length && f.every((m) => typeof m.unit === "string" && [m.log.pressure, m.log.purity].every((l) => Array.isArray(l) && l.length === LONGEST && l.every((v) => v === null || Number.isFinite(v)))) ? f : null; } catch { return null; } },
  set(fleet) { try { if (fleet) localStorage.setItem(KEY, JSON.stringify(fleet)); else localStorage.removeItem(KEY); return true; } catch { return false; } },
};
/** The machines whose readings are followed: the hospital's own, or the made-up ones. */
export const fleetNow = () => own.get() ?? FLEET;

const DEMO_KITS = ["OC-04", "SP-02"];
const HOW = ["Out of use", "Look at it soon", "Keep an eye on it", "No warning"];
const date = (at) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
/**
 * Every machine, worst first.
 *
 * :param benches: [{kit, unit?, state}], the machines with a guide or an open repair. Each other machine gets the oxygen guide.
 * :return: [{unit, type, level, status, why, last, due, late, kitId?, trend?}]. level 0 is the worst.
 */
export function machines(benches, now = Date.now()) {
  const mine = own.get(); const followed = watch(mine ?? FLEET); const inFile = new Set(followed.map((r) => r.unit)); const made = new Set([...DEMO_KITS, ...FLEET.map((f) => f.unit)]);
  const all = new Map(followed.map((r) => [r.unit, { unit: r.unit, kit: OXYGEN, state: null, trend: r }]));
  for (const { kit, unit = kit.unit, state } of benches) if (!mine || inFile.has(unit) || !made.has(unit)) all.set(unit, { trend: all.get(unit)?.trend, unit, kit, state }); // the hospital's own list holds no demo machines
  return [...all.values()].map(({ unit, kit, state, trend }) => {
    const jobs = History.of(unit, now); const passed = jobs.find((j) => j.result === "back in use" && !(mine && j.checks?.at(-1)?.demo)); const open = state && !/^(back in use|waiting for)/.test(state.status) ? state : null; const left = !open && jobs[0] && jobs[0].result !== "back in use" ? jobs[0] : null; // stopped before it was finished
    const passedAt = passed ? passed.at ? passed.checks?.at(-1)?.at ?? passed.at : now - passed.daysAgo * DAY : null; const checkedAt = trend ? trend.checkedAt ?? (trend.checked === undefined ? null : now - trend.checked * DAY) : unit === "SP-02" ? now - 60 * DAY : null;
    const at = passedAt === null ? checkedAt : Math.max(passedAt, checkedAt ?? 0); const last = at ? date(at) : "not known"; const due = at ? date(at + EVERY * DAY) : "now"; const late = !at || at + EVERY * DAY < now;
    const mended = Boolean(trend && passed?.at && passedAt - new Date(passedAt).getTimezoneOffset() * 60000 >= (trend.end ?? 0)); // it passed a check on the day of the last reading or later, so those readings say nothing about it now
    const warned = trend && !mended ? trend.days !== undefined ? 1 : trend.odd || trend.trend === "too few readings" ? 2 : 3 : 3; const level = open || left ? 0 : Math.min(warned, late ? 2 : 3);
    const step = open?.repair?.currentStep; const lateText = late ? at ? " Its regular check is late." : " Nobody entered its last check." : "";
    const why = left ? `${left.fault}. The last repair ended with: ${left.result}.` : open ? `${open.fault?.name ?? (/^check passed/.test(open.status) ? "Check passed, not back in use yet" : "An alarm or an unknown problem. Nobody has measured it yet")}.${step ? ` Step ${step.number} of ${step.of}.` : ""}`
      : `${mended ? "Repaired, and it passed its check since the last reading in the list." : trend ? `${warningOf(trend)}${trend.days === undefined ? "" : ` ${trend.first}`}` : "Nothing reported."}${lateText}`;
    return { unit, type: kit.name, level, status: HOW[level], why, last, due, late, kitId: kit.id, ...(trend && { trend }), order: trend?.days ?? (level === 0 ? 0 : 1e6) };
  }).sort((a, b) => a.level - b.level || a.order - b.order || a.unit.localeCompare(b.unit));
}

/** An example file, so nobody has to guess the columns. */
export function exampleCsv(now = Date.now()) {
  const day = (i) => new Date(now - (29 - i) * DAY).toISOString().slice(0, 10);
  return ["machine,date,pressure,oxygen,last check", ...FLEET.flatMap((m) => m.log.pressure.map((p, i) => [m.unit, day(i), p ?? "", m.log.purity[i] ?? "", new Date(now - m.checked * DAY).toISOString().slice(0, 10)].join(",")))].join("\r\n");
}
