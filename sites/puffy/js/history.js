// What happened to each machine. It lives in this browser only, and goes on after a reload.
// The records hold the name of the person who measured. summary() is what the AI may read, and it holds no names.
import { PARTS } from "./parts.js";
const KEY = "puffy-history"; const OPEN = "puffy-open"; const PENDING = "puffy-pending"; const DAY = 86400000; export const WINDOW = 90; // days
const plain = (o) => o !== null && typeof o === "object" && !Array.isArray(o);
const load = (key, other) => { try { return JSON.parse(localStorage.getItem(key)) ?? other; } catch { return other; } };
const session = () => { try { return globalThis.sessionStorage ?? null; } catch { return null; } };
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is off, so only this page remembers */ } };
const words = (v) => typeof v === "string" ? v : undefined;
/** One saved record, with only the fields we know. Older versions saved less. */
const clean = (j) => plain(j) && typeof j.unit === "string" && typeof j.fault === "string" && Number.isFinite(j.at) && Math.abs(j.at) < 8e15 ? {
  ...j, machine: words(j.machine), then: words(j.then), before: words(j.before), id: words(j.id) ?? `old-${j.at}`, result: words(j.result) || "not finished", found: Array.isArray(j.found) ? j.found.filter(words) : [], checks: Array.isArray(j.checks) ? j.checks.filter((c) => plain(c) && Number.isFinite(c.at) && Math.abs(c.at) < 8e15 && words(c.name) && words(c.line) && words(c.result ?? "") !== undefined).map((c) => ({ ...c, result: c.result || "not known" })) : [],
  back: plain(j.back) && Number.isFinite(j.back.at) && Math.abs(j.back.at) < 8e15 ? { at: j.back.at, by: words(j.back.by) } : null,
  parts: (Array.isArray(j.parts) ? j.parts : [words(j.part) ? { name: j.part } : j.part]).filter(plain).map((p) => Object.fromEntries(Object.entries(p).filter(([, v]) => words(v)))) } : null;
const read = () => { const list = load(KEY, []); return Array.isArray(list) ? list.map(clean).filter(Boolean).slice(-200) : []; };
/** Made-up past jobs of the demo machine, by days ago. */
const DEMO = [[71, "OC-04", "Blocked inlet filter", "back in use"], [44, "OC-04", "Bent or blocked tube", "back in use"], [33, "OC-04", "Blocked inlet filter", "back in use"]];
/** Why the same fault may keep coming back. From the fixed list below, never from an AI. */
const CAUSES = {
  "Blocked inlet filter": "Something keeps blocking it. Look for dust where the machine stands, and wash the cabinet filter more often.",
  "Bent or blocked tube": "Look at where the tube runs. A bed or a door may keep bending it.",
  "Broken flow knob": "The knob may be turned too hard. Show staff how it moves.",
  "Too hot": "Look at where the machine stands. A wall, a curtain or a carpet may keep blocking its air.",
};

/** The record of the job on the machine now. */
export function recordOf(m) {
  const { job, kit } = m; const waiting = m.currentStep?.kind === "part" && m.part ? [{ ...(m.fault.partId && { name: PARTS[m.fault.partId].name, number: PARTS[m.fault.partId].number }), ...m.part }] : []; const first = job.fault ?? job.trail[0]; const failed = job.checks.length > 0 && !job.checks.at(-1).passed;
  return {
    id: job.id, at: job.at, unit: m.unit, machine: kit.name, fault: first ?? "None found", then: job.trail.filter((f, i) => f !== first && job.trail.indexOf(f) === i).join(", then: ") || undefined,
    result: m.inService ? "back in use" : m.currentStep?.kind === "stop" ? "handed to an engineer" : m.checked ? "check passed, not back in use yet" : failed ? "failed its check, out of use" : "repair open",
    before: job.measured || kit.guide || job.before.stopped ? kit.line(job.before) : "Not measured", found: job.found, parts: [...job.parts, ...waiting], back: job.back ?? null, checks: job.checks.map((c) => ({ at: c.at, name: c.name, demo: c.demo, passed: c.passed, result: c.result, line: kit.line({ ...m.reading, ...c }) })),
  };
}

export class History {
  static pending = { get: () => { try { return JSON.parse(session()?.getItem(PENDING)); } catch { return null; } }, set: (v) => { try { session()?.setItem(PENDING, JSON.stringify(v)); } catch { /* storage is off */ } } }; // a part request whose window is still open, in this tab only
  /** The job that was open on this machine, or on the machine used last. */
  static open(id) { const all = load(OPEN, {}); return plain(all) && plain(all.jobs) ? { last: words(all.last), job: all.jobs[id ?? all.last] } : {}; }
  static keep(m, started) {
    const all = load(OPEN, {}); const jobs = plain(all?.jobs) ? all.jobs : {}; if (started) jobs[m.place] = m.snapshot(); else delete jobs[m.place];
    save(OPEN, { last: m.place, jobs });
  }
  /** Every open job, by the place it is saved under: a kit, or a kit and one of the hospital's machines. */
  static allOpen() { const all = load(OPEN, {}); return plain(all?.jobs) ? all.jobs : {}; }
  static forget(id) { const all = load(OPEN, {}); if (plain(all?.jobs)) { delete all.jobs[id]; save(OPEN, all); } }
  static saved = read;
  /** Delete all records. A repair that is still open goes on, but without the names in it. */
  static clear(m) {
    const nameless = (job) => { for (const c of job?.checks ?? []) c.name = "Name deleted"; if (job?.back) job.back.by = ""; }; nameless(m?.job);
    const all = load(OPEN, {}); if (plain(all?.jobs)) { for (const j of Object.values(all.jobs)) nameless(j?.job); save(OPEN, all); } save(KEY, []);
  }

  /** Every job on this machine, newest first. */
  static of(unit, now = Date.now(), saved = read()) {
    return [...(load("puffy-fleet", null) ? [] : DEMO).map(([ago, u, fault, result]) => ({ unit: u, fault, result, daysAgo: ago, demo: true })), ...saved.map((j) => ({ ...j, daysAgo: Math.max(0, Math.floor((now - j.at) / DAY)) }))]
      .filter((j) => j.unit === unit).sort((a, b) => a.daysAgo - b.daysAgo || (b.at ?? 0) - (a.at ?? 0));
  }
  /** The fault that keeps coming back, counting the one on the machine now. */
  static repeats(jobs, current) {
    const count = new Map(); for (const j of jobs) if (j.daysAgo <= WINDOW) count.set(j.fault, (count.get(j.fault) ?? 0) + 1);
    if (current) count.set(current, (count.get(current) ?? 0) + 1);
    const [fault, times] = [...count].sort((a, b) => b[1] - a[1])[0] ?? []; return times >= 3 ? { fault, times, withinDays: WINDOW, advice: CAUSES[fault] ?? "Ask an engineer to look for one cause behind them." } : null;
  }
  /** Borrowed parts that nobody has given back yet, soonest first. `part.due` came with the loan. */
  static owed(saved = read()) {
    return saved.flatMap((j) => j.parts.filter((p) => /^\d{4}-\d\d-\d\d$/.test(p.due) && !p.returned).map(({ name, source, reference, due }) => ({ unit: j.unit, name, source, reference, due }))).sort((a, b) => a.due.localeCompare(b.due));
  }
  /** Write down that a borrowed part was given back: in the records, and in a job that is still open. */
  static giveBack(m, reference, on = new Date().toISOString().slice(0, 10)) {
    const mark = (parts) => { for (const p of parts) if (p && reference && p.reference === reference) p.returned = on; }; mark([...m.job.parts, m.part]);
    const all = load(OPEN, {}); if (plain(all?.jobs)) { for (const j of Object.values(all.jobs)) mark([...(Array.isArray(j?.job?.parts) ? j.job.parts : []), j?.part]); save(OPEN, all); }
    const list = read(); for (const j of list) mark(j.parts); save(KEY, list);
  }

  /** What the AI and the chat may know. No names, no partner's words. */
  static summary(m) {
    const open = m.fault && !m.inService && m.currentStep?.kind !== "stop" ? m.fault.name : null; /* a job handed to an engineer is over here, so it counts as past */ const jobs = History.of(m.unit).filter((j) => j.id !== m.job.id || !open); // the open job is counted once, as the current one
    return { unit: m.unit, pastJobs: jobs.map((j) => ({ unit: j.unit, fault: j.fault, result: j.result, daysAgo: j.daysAgo, ...(j.parts?.some((p) => p.source) && { partFrom: j.parts.map((p) => p.source).filter(Boolean).join(", ") }), ...(j.checks?.some((c) => !c.passed) && { failedChecks: j.checks.filter((c) => !c.passed).length }), ...(j.demo && { demo: true }) })),
      ...(open && { openNow: `${open}. This repair is open now and not in the list.` }), repeated: History.repeats(jobs, open), partsOwed: History.owed().map(({ unit, name, source, due }) => ({ part: name, borrowedFor: unit, from: source, giveBackBy: due })), note: "Jobs marked demo are made up. The others were done in this browser." };
  }
  /** Save the job after every change, so failed checks and unfinished repairs are kept too. */
  static follow(m) {
    m.listeners.push(() => {
      const started = m.step >= 0 || m.job.checks.length > 0; History.keep(m, !m.asking); if (!started) return; // a chosen fault survives a reload, but only a repair is a record
      const all = read(); const at = all.findIndex((j) => j.id === m.job.id); if (at < 0) all.push(recordOf(m)); else all[at] = recordOf(m);
      save(KEY, all.slice(-200));
    });
  }
}

/** Records as a spreadsheet. A cell that starts like a formula gets a quote mark, so no program runs it. */
export function recordsCsv(list) {
  const cell = (v) => { const t = String(v ?? "").replace(/^[=+\-@\t\r]/, "'$&"); return /[",\r\n;]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
  const day = (at) => { const d = new Date(at); return new Date(at - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace("T", " "); }; // the time on the clock, as on the page
  const parts = (j, key) => j.parts.map((p) => p[key] ?? "").join(" | ").replace(/^[ |]+$/, "");
  const head = ["Machine", "Type", "Started", "Fault", "Then", "Result", "Before", "Checked", "Part", "Part number", "From", "Reference", "Price", "Terms", "Checks", "Measured by", "Demo readings", "Back in use", "Returned by", "Give back by", "Given back"];
  const rows = list.map((j) => [j.unit, j.machine, day(j.at), j.fault, j.then, j.result, j.before, j.found.join(". "), ...["name", "number", "source", "reference", "total", "terms"].map((key) => parts(j, key)),
    j.checks.map((c) => `${day(c.at)} ${c.passed ? "passed" : `failed (${c.result})`}: ${c.line}`).join(" | "), [...new Set(j.checks.map((c) => c.name))].join(", "), j.checks.some((c) => c.demo) ? "yes" : "no", j.back && day(j.back.at), j.back?.by, parts(j, "due"), parts(j, "returned")]);
  return [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}
