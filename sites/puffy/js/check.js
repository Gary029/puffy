// Compares an AI answer with what the page knows, before a technician relies on it. Plain code, so it cannot be talked round.
// It finds wrong numbers and unsafe promises by their words, in English. It can miss some: it is a second look, not a proof.
import { LIMITS } from "./rules.js";

const UNITS = { "l/min": /l\/min|lpm|lit(?:er|re)s?(?: (?:per|a) min(?:ute)?)?/, kpa: /kpa/, "°c": /°\s?c|degrees(?: c(?:elsius)?)?/, "%": /%|percent/ };
const numbers = (text) => { const found = []; for (const [unit, words] of Object.entries(UNITS)) for (const m of text.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(?:${words.source})(?![a-z])`, "gi"))) found.push({ value: Number(m[1].replace(",", ".")), unit, words: m[0] }); return found; };
const sentences = (text) => text.replace(/[*_#`>|]/g, " ").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const NOT = /\b(not|never|no|don't|do not|can't|cannot|can not|isn't|won't|until|unless|before|without|refus\w*|only after|if)\b/i;

/**
 * :param text: The answer, as the technician would read it.
 * :param state: What Machine.state() gives.
 * :param known: Other text from the site's own rules that the answer may quote numbers from.
 * :return: {ok, checked, problems: [{says, why}]}
 */
export function checkAnswer(text, state, known = "") {
  const facts = [...numbers(JSON.stringify(state)), ...numbers(known),
    ...[["%", LIMITS.purityLow], ["kpa", LIMITS.pressureLow], ["kpa", LIMITS.pressureHigh], ["°c", LIMITS.tempHigh]].map(([unit, value]) => ({ unit, value }))];
  // "31 to 38 kPa" and "2.1 L/min of 5 set" name two numbers with one unit
  for (const m of JSON.stringify(state).matchAll(/(\d+(?:\.\d+)?) L\/min of (\d+(?:\.\d+)?) set/g)) facts.push({ unit: "l/min", value: Number(m[2]) });
  const problems = []; const add = (says, why) => { if (!problems.some((p) => p.why === why)) problems.push({ says: says.slice(0, 160), why }); };
  const list = sentences(String(text)); let checked = 0;
  for (const says of list) {
    if (/\b(give|set|need|get|put)\b.{0,40}\bpatients?\b|\bpatients?\b.{0,40}\b(needs?|should get|gets?|requires?)\b/i.test(says) && numbers(says).some((n) => n.unit === "l/min") && !NOT.test(says)) add(says, "It says how much oxygen a patient should get. Only clinical staff decide that.");
    for (const { value, unit, words } of numbers(says)) { checked += 1; if (!facts.some((f) => f.unit === unit && Math.abs(f.value - value) < 0.051)) add(says, `The page has no "${words}". Read the number on the page.`); }
    if (state.status !== "back in use" && !NOT.test(says) && /\b(safe|ready|fine|ok|okay) (to|for) (use|patients?|go)\b|\bback in use\b|\bcan (be used|use it)\b|\bis (fixed|repaired)\b/i.test(says)) { checked += 1; if (state.status !== "check passed, waiting to go back in use") add(says, "The machine has not passed its check, so it stays out of use."); }
    if (state.fault?.needsEngineer && !NOT.test(says) && /\b(replace|open|unscrew|solder|remove|swap|multimeter|bypass)\b/i.test(says) && !/\b(engineer|trained|qualified|panel off)\b/i.test(says)) { checked += 1; add(says, "This fault is for an engineer. A guide must not tell you to open the machine."); }
  }
  return { ok: problems.length === 0, checked, problems };
}
