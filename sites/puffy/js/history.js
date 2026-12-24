// What happened to each machine before. It lives in this browser and holds no names of people.
const KEY = "puffy-history"; const DAY = 86400000; export const WINDOW = 90; // days
const read = () => { try { const list = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(list) ? list.filter((j) => j && typeof j.unit === "string" && typeof j.fault === "string" && Number.isFinite(j.at)).slice(-100) : []; } catch { return []; } };
/** Made-up past jobs of the demo machine, by days ago. */
const DEMO = [[71, "OC-04", "Blocked inlet filter", "back in use"], [44, "OC-04", "Bent or blocked tube", "back in use"], [33, "OC-04", "Blocked inlet filter", "back in use"]];
/** Why the same fault may keep coming back. From the fixed list below, never from an AI. */
const CAUSES = {
  "Blocked inlet filter": "Something keeps blocking it. Look for dust where the machine stands, and wash the cabinet filter more often.",
  "Bent or blocked tube": "Look at where the tube runs. A bed or a door may keep bending it.",
  "Broken flow knob": "The knob may be turned too hard. Show staff how it moves.",
};

export class History {
  static last = null;
  /** Every job on this machine, newest first. */
  static of(unit, now = Date.now(), saved = read()) {
    return [...DEMO.map(([ago, u, fault, result]) => ({ unit: u, fault, result, daysAgo: ago, demo: true })), ...saved.map((j) => ({ unit: j.unit, fault: j.fault, result: j.result, part: j.part ?? undefined, daysAgo: Math.max(0, Math.floor((now - j.at) / DAY)) }))]
      .filter((j) => j.unit === unit).sort((a, b) => a.daysAgo - b.daysAgo);
  }
  /** The fault that keeps coming back, counting the one on the machine now. */
  static repeats(jobs, current) {
    const count = new Map(); for (const j of jobs) if (j.daysAgo <= WINDOW) count.set(j.fault, (count.get(j.fault) ?? 0) + 1);
    if (current) count.set(current, (count.get(current) ?? 0) + 1);
    const [fault, times] = [...count].sort((a, b) => b[1] - a[1])[0] ?? []; return times >= 3 ? { fault, times, withinDays: WINDOW, advice: CAUSES[fault] ?? "Ask an engineer to look for one cause behind them." } : null;
  }
  static summary(m) {
    const jobs = History.of(m.kit.unit); const open = m.fault && !m.inService ? m.fault.name : null;
    return { unit: m.kit.unit, pastJobs: jobs, repeated: History.repeats(jobs, open), note: "Jobs marked demo are made up. The others were done in this browser." };
  }
  /** Save a job once, when the machine is back in use or handed to an engineer. */
  static follow(m) {
    m.listeners.push(() => {
      const result = m.inService ? "back in use" : m.currentStep?.kind === "stop" ? "handed to an engineer" : null; if (!result || History.last === m.job || !m.job.fault) return;
      History.last = m.job; try { localStorage.setItem(KEY, JSON.stringify([...read(), { unit: m.kit.unit, fault: m.job.fault, result, part: m.job.part?.replace(/, reference.*/, ""), at: Date.now() }].slice(-100))); } catch { /* storage is off, so only this page remembers */ }
    });
  }
}
