// Warns before a machine breaks. Plain statistics on daily readings; the AI agent only explains the result.
//   Is there a real trend?   Mann-Kendall test. It asks how often later days are lower than earlier ones, so one odd day cannot fool it.
//   How fast?                Theil-Sen slope: the middle one of the slopes between all pairs of days.
//   When?                    The day on which that line reaches the same limit that the fault rules use.
import { LIMITS } from "./rules.js";

const middle = (list) => { const s = [...list].sort((a, b) => a - b); const i = s.length >> 1; return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };
export const HORIZON = 60; // days. A line drawn further than this says nothing useful.
const LEAST = 10; // days of readings needed before Puffy says anything

/**
 * Follow one reading over time.
 *
 * :param values: One value a day, oldest first. A day nobody measured is null.
 * :param limit: The lowest good value.
 * :return: {trend: "falling" | "steady" | "too few readings" | "below the limit", now, perWeek, days, sure}
 */
export function follow(values, limit) {
  const days = values.map((v, day) => [day, v]).filter(([, v]) => Number.isFinite(v)); const n = days.length;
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

/** Made-up daily readings of the hospital's other machines. */
export const FLEET = [
  { unit: "OC-02", log: { pressure: log(1, 36.6, -0.145, 0.6), purity: log(2, ...steady.purity) } },
  { unit: "OC-07", log: { pressure: log(3, ...steady.pressure), purity: log(4, 94.4, -0.2, 0.6, { 12: null, 13: null }) } },
  { unit: "OC-05", log: { pressure: log(5, ...steady.pressure, { 21: 24 }), purity: log(6, ...steady.purity) } }, // one odd day, no trend
  { unit: "OC-09", log: { pressure: log(7, ...steady.pressure), purity: log(8, ...steady.purity) } },
];
const READINGS = {
  pressure: { name: "Pressure", unit: "kPa", limit: LIMITS.pressureLow, first: "Look at the inlet filter first. A dirty one makes the pressure drop." },
  purity: { name: "Oxygen", unit: "%", limit: LIMITS.purityLow, first: "Wash the cabinet filter and look at the inlet filter first." },
};

/** Every machine, soonest trouble first. */
export function watch(fleet = FLEET) {
  const rows = fleet.map(({ unit, log: logs }) => {
    const seen = Object.entries(READINGS).filter(([key]) => logs[key]).map(([key, r]) => ({ unit, reading: r.name, measuredIn: r.unit, limit: r.limit, first: r.first, values: logs[key], ...follow(logs[key], r.limit) }));
    return seen.sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9))[0];
  });
  return rows.sort((a, b) => (a.days ?? 1e9) - (b.days ?? 1e9));
}
const limitOf = (row) => `${row.limit}${row.measuredIn === "%" ? "" : " "}${row.measuredIn}`;
export const warningOf = (row) => row.days === 0 ? `${row.reading} is already below ${limitOf(row)}.` : row.trend === "falling" ? `${row.reading} may fall below ${limitOf(row)} in about ${row.days} days.` : row.trend === "steady" ? "No warning." : "Too few readings to say.";
