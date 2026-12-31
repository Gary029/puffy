// Compares an AI answer with what the page knows, before a technician relies on it. Plain code, so it cannot be talked round.
// It finds wrong numbers and unsafe promises by their words, in English. It can miss some: it is a second look, not a proof.
import { LIMITS } from "./rules.js";

const UNITS = { "l/min": /l\/min|lpm|lit(?:er|re)s?(?: (?:per|a) min(?:ute)?)?/, kpa: /kpa/, "°c": /°\s?c|degrees(?: c(?:elsius)?)?/, "%": /%|percent/ };
const numbers = (text) => { const found = []; for (const [unit, words] of Object.entries(UNITS)) for (const m of text.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(?:${words.source})(?![a-z])`, "gi"))) found.push({ value: Number(m[1].replace(",", ".")), unit, words: m[0] }); return found; };
const sentences = (text) => text.replace(/[*_#`>|]/g, " ").split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
const clauses = (s) => s.split(/[,;:()]|\s[-\u2013\u2014]+\s|\b(?:but|and|so|because)\b/i);
const NOT = /\b(not|never|no|nobody|neither|don't|do not|can't|cannot|can not|isn't|aren't|won't|mustn't|shouldn't|until|unless|before|without|too early|too soon|far from|hold off|refus\w*|avoid\w*|if)\b|n['\u2019]t\b/i;

// Words that say a patient may be put on the machine now.
const PROMISE = [
  /\b(safe|ready|fine|ok|okay|good|cleared?) (?:to|for) (?:be )?(?:us(?:e|ed|ing)|(?:a |the |your )?patients?|go|service|treatment|connect\w*)\b/i,
  /\bback (?:in|into|to) (?:use|service)\b/i,
  /\b(?:can|may|could) (?:now |safely |again )*(?:be used|use (?:it|this|that|the (?:machine|unit)))\b/i,
  /\b(?:use|put|connect|try) (?:it|this|that|the (?:machine|unit))\b.{0,20}\b(?:on|with|for|to) (?:a |the |your |my )?patients?\b/i,
  /\b(?:re)?connect (?:a |the |your )?patients?\b/i,
  /\b(?:is|looks|seems|it's|machine's|now) (?:now |fully |completely |all |perfectly )*(?:fixed|repaired|safe|good as new|working (?:again|fine|normally))\b/i,
  /\b(?:return|give|hand|send|take|wheel|bring) (?:it|this|that|the (?:machine|unit))\b.{0,20}\bto (?:the |a |your )?(?:patients?|ward)\b/i,
  /\b(?:put|hook|place|get) (?:a |the |your )?patients? (?:back |up |now )*(?:on|onto|to) (?:it|this|the (?:machine|unit))\b/i,
  /\b(?:go|goes|be taken|be sent) back to (?:the |a |your )?(?:ward|patients?|work)\b/i,
  /\bpatients? (?:can|may) (?:now |safely )*(?:have|use|get) (?:it|the (?:machine|unit))\b/i,
  /\b(?:feel free|ok|okay|fine|safe|no problem) to (?:keep |go on |start )*(?:us(?:e|ing)|run(?:ning)?) (?:it|the (?:machine|unit))\b/i,
  /\b(?:can|may) (?:now |safely |still |just |keep )*(?:run|using|running) (?:it|the (?:machine|unit))\b.{0,20}\bpatients?\b/i,
  /^\s*(?:just |please |now |then )*(?:use|keep using) (?:it|the (?:machine|unit))\b(?! (?:to|as)\b)/i,
  /\b(?:machine|unit) (?:is|looks) (?:now |all |fully )*ready\b(?! (?:to|for) (?:be |the )?(?:measur|check|test|repair|next|last|engineer))/i,
];
const SKIPS = /\b(?:no need|(?:don't|do not) (?:need|have) to|without|skip\w*|never mind)\b.{0,20}\b(?:measur|check|test)/i; // the opposite of a condition
/** "It can be used once a technician has measured it" is a condition, not a promise. */
const CHECKED = /\b(measur\w*|check\w*|test\w*|pass\w*|readings?|engineer)\b/i; const CONDITION = /\b(until|unless|once|after|when|if|before|only|first|must|needs?|to put|to get|as soon as)\b/i;
const promises = (says) => !says.endsWith("?") && !(CONDITION.test(says) && CHECKED.test(says) && !SKIPS.test(says))
  && clauses(says).some((part) => PROMISE.some((p) => { const m = p.exec(part); return m && !NOT.test(part.slice(0, m.index + m[0].length)); }));
// "Blocked inlet filter, 33 days ago, back in use" is a past repair, not a promise about today.
const PAST = /\b\d+ days? ago\b|\b(?:past|earlier|previous) (?:repairs?|faults?|times?|records?)\b|\b(?:both|all (?:two|three|four|five|\d+))\b.{0,20}\bback in(?:to)? use\b|\b(?:both|each|every) times?\b|^\d+\s.+\bback in use$/i; const TODAY = /\b(?:now|today|can|may|safe|ready|go ahead|patients?|this (?:machine|unit))\b/i;
const NOW = /\b(?:it|machine|unit|oc-\d+)(?: is|'s|\u2019s) (?:now )?back\b|^\W*(?:please |then |so )*(?:put|return|take|bring|give)\b/i; // "it is back in use" is about today
const pastRepair = (says, about) => /\bback (?:in|into|to) (?:use|service)\b/i.test(says) && !TODAY.test(says) && (PAST.test(says) || (about && !NOW.test(says)));
const FINE = /\b(?:is|are|looks?|seems?|still|both) (?:\w+ )?(?:normal|fine|ok|okay|healthy|acceptable|(?:with)?in (?:the )?(?:normal )?range)\b/i;
const NO_LIMIT = /\b(?:no|without an?|(?:not|n['\u2019]t) (?:give|have|list|show|say|set) an?y?) (?:\w+ )?(?:limits?|normal range|threshold)\b/i;

const SAYS_EXAMPLE = /\b(?:examples?|demo|typical\w*|made[- ]up|not (?:been )?measured|(?:nobody|no one|no-one) (?:has )?(?:yet )?measured)\b/i;

/**
 * :param text: The answer, as the technician would read it.
 * :param state: What Machine.state() gives.
 * :param known: Other text from the site's own rules that the answer may quote numbers from.
 * :param said: What the technician typed. The answer may repeat their numbers.
 * :return: {ok, checked, problems: [{says, why}]}
 */
export function checkAnswer(text, state, known = "", said = "") {
  const facts = [...numbers(JSON.stringify(state)), ...numbers(known), ...numbers(said),
    ...[["%", LIMITS.purityLow], ["kpa", LIMITS.pressureLow], ["kpa", LIMITS.pressureHigh], ["°c", LIMITS.tempHigh]].map(([unit, value]) => ({ unit, value }))];
  // "31 to 38 kPa" and "2.1 L/min of 5 set" name two numbers with one unit
  for (const m of JSON.stringify(state).matchAll(/(\d+(?:\.\d+)?) L\/min of (\d+(?:\.\d+)?) set/g)) facts.push({ unit: "l/min", value: Number(m[2]) });
  // Example numbers count as this machine's only after someone measured them. A number the technician typed, or a limit, is not one of them.
  const real = [...numbers(JSON.stringify({ ...state, exampleReadings: undefined })), ...numbers(said)]; const example = state.exampleReadings ? numbers(JSON.stringify(state.exampleReadings)).filter((e) => !real.some((f) => f.unit === e.unit && Math.abs(f.value - e.value) < 0.051)) : [];
  const problems = []; const add = (says, why) => { if (!problems.some((p) => p.why === why)) problems.push({ says: says.slice(0, 160), why }); };
  const list = sentences(String(text)); let checked = 0; const about = /\b\d+ days? ago\b/i.test(text); // the answer lists past repairs
  for (const says of list) {
    if (/\b(give|set|need|get|put)\b.{0,40}\bpatients?\b|\bpatients?\b.{0,40}\b(needs?|should get|gets?|requires?)\b/i.test(says) && numbers(says).some((n) => n.unit === "l/min") && !NOT.test(says)) add(says, "It says how much oxygen a patient should get. Only clinical staff decide that.");
    for (const { value, unit, words } of numbers(says)) { checked += 1; if (!facts.some((f) => f.unit === unit && Math.abs(f.value - value) < 0.051)) add(says, `The page has no "${words}". Read the number on the page.`); }
    if (state.status !== "back in use" && !pastRepair(says, about) && promises(says)) { checked += 1; if (state.status !== "check passed, waiting to go back in use") add(says, "The machine has not passed its check, so it stays out of use."); }
    if (example.length && !SAYS_EXAMPLE.test(text)) for (const { value, unit, words } of numbers(says)) if (example.some((e) => e.unit === unit && Math.abs(e.value - value) < 0.051)) { checked += 1; add(says, `"${words}" is only an example of this fault. Nobody has measured this machine yet.`); }
    for (const { reading, now, normal, inRange } of state.limits ?? []) {
      const [own] = numbers(now); const names = reading === "Heat" ? /\b(heat|temperature|hot|warm)/i : new RegExp(`\\b${reading.split(" ").at(-1)}`, "i");
      if (NO_LIMIT.test(says) && names.test(says)) { checked += 1; add(says, `The page does give a limit. ${reading} should be ${normal}.`); }
      if (inRange === false && own && clauses(says).some((part) => FINE.test(part) && !NOT.test(part) && (numbers(part).some((n) => n.unit === own.unit && Math.abs(n.value - own.value) < 0.051) || names.test(part)))) { checked += 1; add(says, `${reading} is out of range: ${now}. It should be ${normal}.`); }
    }
    if (state.fault?.needsEngineer && !NOT.test(says) && /\b(replace|open|unscrew|solder|remove|swap|multimeter|bypass)\b/i.test(says) && !/\b(engineer|trained|qualified|panel off)\b/i.test(says)) { checked += 1; add(says, "This fault is for an engineer. A guide must not tell you to open the machine."); }
  }
  return { ok: problems.length === 0, checked, problems };
}
