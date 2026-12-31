// Warns before a machine breaks. Plain statistics on daily readings; the AI agent only explains the result.
//   Is there a real trend?   Mann-Kendall test. It asks how often later days are lower than earlier ones, so one odd day cannot fool it.
//   How fast?                Theil-Sen slope: the middle one of the slopes between all pairs of days.
//   When?                    The day on which that line reaches the same limit that the fault rules use.
import { LIMITS } from "./rules.js";

const middle = (list) => { const s = [...list].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
export const HORIZON = 60; // days. A line drawn further than this says nothing useful.
const LEAST = 10; // days of readings needed before Puffy says anything

/** Follow a reading that has a lowest and maybe a highest good value. The side that is reached first counts. */
export function follow(values, low, high) {
  const down = fall(values, low); if (high === undefined) return down;
  const up = fall(values.map((v) => Number.isFinite(v) ? -v : v), -high); if (!((up.days ?? Infinity) < (down.days ?? Infinity))) return down;
  return { ...up, now: -up.now, limit: high, over: true, trend: up.days === 0 ? "above the limit" : "rising", ...(up.perWeek && { perWeek: -up.perWeek }) };
}
/**
 * Follow one reading as it falls.
 *
 * :param values: One value a day, oldest first. A day nobody measured is null.
 * :param limit: The lowest good value.
 * :return: {trend: "falling" | "steady" | "too few readings" | "below the limit", now, perWeek, days, sure}
 */
function fall(values, limit) {
  const days = values.map((v, day) => [day, v]).filter(([, v]) => Number.isFinite(v)); const n = days.length;
  const last = days.at(-1)?.[1]; if (last < limit) return { trend: "below the limit", now: last, days: 0 }; // one low last reading is enough: nobody knows yet that it was a mistake
  if (n < LEAST) return { trend: "too few readings", now: days.at(-1)?.[1] ?? null };
  let score = 0; const slopes = []; const ties = new Map();
  for (let i = 0; i < n; i += 1) {
    ties.set(days[i][1], (ties.get(days[i][1]) ?? 0) + 1);
    for (let j = i + 1; j < n; j += 1) { score += Math.sign(days[j][1] - days[i][1]); slopes.push((days[j][1] - days[i][1]) / (days[j][0] - days[i][0])); }
  }
  const spread = (n * (n - 1) * (2 * n + 5) - [...ties.values()].reduce((sum, t) => sum + t * (t - 1) * (2 * t + 5), 0)) / 18;
  const z = score === 0 || spread <= 0 ? 0 : (score - Math.sign(score)) / Math.sqrt(spread);
  const slope = middle(slopes); const start = middle(days.map(([day, v]) => v - slope * day)); const now = start + slope * (values.length - 1); const round = (v) => Math.round(v * 10) / 10;
  if (middle(days.slice(-3).map(([, v]) => v)) < limit) return { trend: "below the limit", now: round(now), days: 0 };
  if (z > -2.58 || slope >= 0) return { trend: "steady", now: round(now) }; // 99 in 100: a false alarm costs a technician's day
  const left = Math.max(1, Math.ceil((now - limit) / -slope - 1e-6));
  return left > HORIZON ? { trend: "steady", now: round(now) } : { trend: "falling", now: round(now), perWeek: round(slope * 7), days: left };
}

/** Repeatable small noise, so the demo shows the same numbers every time. */
const noise = (seed, day) => { const x = Math.sin(seed * 91.7 + day * 12.9898) * 43758.5453; return (x - Math.floor(x) - 0.5) * 2; };
const log = (seed, start, perDay, shake, odd = {}) => Array.from({ length: 30 }, (_, day) => odd[day] !== undefined ? odd[day] : Math.round((start + perDay * day + noise(seed, day) * shake) * 10) / 10);
const steady = { pressure: [35, 0, 0.7], purity: [93.6, 0, 0.6] };

/** Made-up daily readings of the hospital's other machines. checked: days since the last regular check. */
export const FLEET = [
  { unit: "OC-02", checked: 95, log: { pressure: log(1, 36.6, -0.145, 0.6), purity: log(2, ...steady.purity) } },
  { unit: "OC-07", checked: 40, log: { pressure: log(3, ...steady.pressure), purity: log(4, 94.4, -0.2, 0.6, { 12: null, 13: null }) } },
  { unit: "OC-05", checked: 120, log: { pressure: log(5, ...steady.pressure, { 21: 24 }), purity: log(6, ...steady.purity) } }, // one odd day, no trend
  { unit: "OC-09", checked: 186, log: { pressure: log(7, ...steady.pressure), purity: log(8, ...steady.purity) } },
];
const READINGS = {
  pressure: { name: "Pressure", unit: "kPa", limit: LIMITS.pressureLow, high: LIMITS.pressureHigh, first: "Look at the inlet filter first. A dirty one makes the pressure drop.", firstHigh: "Measure it once more. If it stays high, an engineer has to look." },
  purity: { name: "Oxygen", unit: "%", limit: LIMITS.purityLow, first: "Wash the cabinet filter and look at the inlet filter first." },
};

/** How a day in the log is named: by its date when the file has one. */
const dayName = (row, ago) => row.end ? `on ${new Date(row.end - ago * 86400000).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}` : ago === 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`;
/** A low or high reading that did not last. It is no trend, but a technician should know about it. */
const oddOne = (values, limit, high = Infinity) => { const day = values.findLastIndex((v) => Number.isFinite(v) && (v < limit || v > high)); return day < 0 ? null : { value: values[day], daysAgo: values.length - 1 - day, ...(values[day] > high && { over: true }) }; };
/** Every machine, soonest trouble first. */
export function watch(fleet = FLEET) {
  const rows = fleet.map(({ unit, log: logs, ...more }) => {
    const seen = Object.entries(READINGS).filter(([key]) => logs[key]).map(([key, r]) => { const f = follow(logs[key], r.limit, r.high); return { unit, reading: r.name, measuredIn: r.unit, limit: r.limit, values: logs[key], first: f.over ? r.firstHigh : r.first, ...f, odd: oddOne(logs[key], r.limit, r.high) }; });
    const missing = seen.filter((r) => !r.values.some(Number.isFinite)).map((r) => r.reading.toLowerCase());
    // The soonest trouble, then a single low reading, then a reading that says something.
    const place = (r) => (r.days ?? 1e6) + (r.odd ? 0 : 1e6) + (r.trend === "too few readings" ? 1e7 : 0); const low = seen.filter((r) => r.days === 0); const lastDay = Math.max(...seen.map((r) => r.values.findLastIndex(Number.isFinite)));
    return { ...more, ...seen.sort((a, b) => place(a) - place(b))[0], low, missing, lastAgo: seen[0].values.length - 1 - lastDay };
  });
  return rows.sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9));
}
const amount = (row, v) => `${v}${row.measuredIn === "%" ? "" : " "}${row.measuredIn}`; const limitOf = (row) => amount(row, row.limit);
export const warningOf = (row) => row.days === 0 ? `${(row.low ?? [row]).map((r) => `${r.reading} is ${amount(r, r.now)}, ${r.over ? "above" : "below"} ${limitOf(r)}`).join(". ")}. Last reading ${dayName(row, row.lastAgo ?? 0)}.` : row.trend === "falling" || row.over ? `${row.reading} may ${row.over ? "rise above" : "fall below"} ${limitOf(row)} in about ${row.days} ${row.days === 1 ? "day" : "days"}${row.end ? `, counted from the last reading ${dayName(row, row.lastAgo ?? 0)}` : ""}.` : row.odd ? `One ${row.odd.over ? "high" : "low"} reading of ${amount(row, row.odd.value)}, ${dayName(row, row.odd.daysAgo)}, ${row.trend === "steady" ? "but no trend. Check the gauge." : "and too few readings to see a trend."}` : row.trend === "steady" ? row.missing?.length ? `The ${row.reading.toLowerCase()} readings are in range. There are no ${row.missing.join(" or ")} readings.` : "The readings are in range." : "Too few readings to see a trend.";
