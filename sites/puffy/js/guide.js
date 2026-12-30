// Guides made from a service manual. The AI only drafts one. The code here checks every line of the draft against the
// manual's own words, a technician approves each check, and only then does kitFrom() turn it into a repair guide.
export const SHAPES = ["pump", "motor", "fan", "filter", "tank", "jar", "coil", "board", "battery", "box", "tube", "valve", "gauge", "knob", "switch", "screen", "lamp", "port"];
export const PLACES = ["inside", "front", "side", "top"];
export const CASES = ["tall", "box", "flat"];
const MOST = { parts: 10, problems: 6, checks: 8 };
// Work a hospital technician must not do from a guide, whatever the manual or the AI says.
const OUTSIDE = "filter|jar|cup|bottle|tank|battery|water|humidifier"; // the cover of one of these is not part of the housing
const ENGINEER = new RegExp([
  String.raw`\b(fuses?|circuits?|wiring|wires?|rewire|solder\w*|capacitors?|transformers?|relays?|pcbs?|power suppl(y|ies)|terminals?|(mains|high|live) voltage|mains (cable|lead|cord|wire)s?|internal|live parts?|multimeter|(motor|carbon) brush\w*|(control|main) boards?|bypass\w*|cut-?outs?)\b`,
  String.raw`\belectrical (connections?|connectors?|parts?|components?|contacts?|systems?)\b`,
  String.raw`\binside the (housing|cabinet|case|unit|machine|motor|pump)\b`, String.raw`\b(replace|change|fit) the brushes\b`, String.raw`\b(remove|undo|loosen|unscrew|take out)\b[^.;]{0,30}\bscrews?\b`,
  String.raw`\bopen (up )?(the |this )?(machine|unit|device|motor|pump|compressor)\b`,
  String.raw`\b(disassemble|dismantle|take apart|replace|repair|change|swap|oil|lubricate) (the |a |its )?(\w+ )?(motor|compressor|pump|machine|unit|device)s?\b(?! (filter|tube|hose|jar))`,
  String.raw`\b(open|remove|unscrew|unfasten|undo|unclip|detach|slide|lift|pry|take|pull|pop)\b[^.;]{0,40}(?<!\b(in|${OUTSIDE}) )\b(housing|cabinet|casing|case|enclosure|shroud|shell|panel|cover|lid|plate)s?\b(?! ((off|of|from) )+(the )?(${OUTSIDE}))`,
].join("|"), "i");

const plain = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const line = (v, max) => typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";
const slug = (v) => line(v, 40).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Letters and digits only, so line breaks, hyphens and spaces in a PDF do not matter. */
export const squash = (v) => String(v).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const numbers = (v) => (String(v).replace(/(\d),(?=\d{3}\b)/g, "$1").match(/\d+(?:[.,]\d+)?/g) || []).map((n) => Number(n.replace(",", ".")));

/**
 * Find the page that really holds a quote. A quote may run on to the next page.
 *
 * :return: The page number, or 0 when the manual does not say it.
 */
export function pageOf(quote, page, pages) {
  const q = squash(quote); if (q.length < 12) return 0;
  const text = pages.map(squash); const on = (i) => text[i]?.includes(q);
  if (on(page - 1)) return page;
  const other = text.findIndex((t) => t.includes(q)); if (other >= 0) return other + 1;
  return text.findIndex((t, i) => i + 1 < text.length && (t + text[i + 1]).includes(q)) + 1;
}

/**
 * Check an AI's draft against the manual. Anything the manual does not say is refused, with a reason the AI can use to try again.
 *
 * :param draft: What the AI sent.
 * :param pages: The text of every page of the manual.
 * :return: {guide, refused}. The guide holds only what passed, and nobody has approved it yet.
 */
export function verify(draft, pages) {
  const refused = []; const no = (what, reason) => { refused.push({ what: line(what, 160) || "An empty line", reason }); return null; };
  const list = (v, max) => Array.isArray(v) ? v.filter(plain).slice(0, max) : [];
  const source = (item, what, answers = "") => {
    const quote = line(item.quote, 2000); const page = pageOf(quote, Number(item.page) || 0, pages);
    if (!page) return no(what, "The manual has no such sentence. Copy the quote word for word from one page.");
    const known = numbers(quote); const made = numbers(`${what} ${answers}`).find((n) => !known.includes(n));
    return made === undefined ? { page, quote } : no(what, `The number ${made} is not in the quoted sentence.`);
  };
  const parts = [];
  for (const p of list(draft?.parts, MOST.parts)) {
    const id = slug(p.id || p.name); const name = line(p.name, 32);
    if (!id || !name || parts.some((q) => q.id === id)) continue;
    parts.push({ id, name, shape: SHAPES.includes(p.shape) ? p.shape : "box", place: PLACES.includes(p.place) ? p.place : "inside" });
  }
  const problems = [];
  for (const p of list(draft?.problems, MOST.problems)) {
    const name = line(p.name, 48); const id = slug(name); if (!id || problems.some((q) => q.id === id)) continue;
    const checks = [];
    for (const c of list(p.checks, MOST.checks)) {
      const [question, fix, bad, good] = [c.question, c.fix, c.bad, c.good].map((v) => line(v, 2000));
      if (!question || !fix || !bad || !good) { no(question || fix, "A check needs a question, what a problem looks like, what good looks like, and a fix."); continue; }
      // A name may be cut short. A repair may not, because the lost words could be the warning.
      if (question.length > 160 || fix.length > 240 || bad.length > 48 || good.length > 48) { no(question, "Too long. Use at most 160 letters for the question, 240 for the fix and 48 for each answer."); continue; }
      const from = source(c, `${question} ${fix}`, `${bad} ${good}`); if (!from) continue;
      if (opposite(fix, from.quote)) { no(fix, "The quoted words say the opposite. Look for a \"not\" or \"never\" that the fix lost or added."); continue; }
      const partId = slug(c.partId); const engineer = c.engineer === true || ENGINEER.test(`${question} ${fix} ${from.quote}`);
      checks.push({ id: `c${checks.length + 1}`, question, bad, good, fix, engineer, partId: parts.some((q) => q.id === partId) ? partId : null, source: from });
    }
    if (checks.length) problems.push({ id, name, checks });
  }
  let test = null;
  if (plain(draft?.finalCheck)) {
    const { how: h, measure: m, unit: u, min, max } = draft.finalCheck; const how = line(h, 2000); const measure = line(m, 32); const unit = line(u, 12);
    const limits = [min, max].filter((n) => Number.isFinite(n));
    if (!how || how.length > 240 || !measure || !limits.length || (limits.length === 2 && min >= max)) no(how || "The final check", "The final check needs how to do it in at most 240 letters, what is measured, and a lowest or highest value.");
    else { const from = source(draft.finalCheck, `${how} ${limits.join(" ")}`); if (from) test = { how, measures: [{ key: "m1", label: measure, unit, ...(Number.isFinite(min) && { min }), ...(Number.isFinite(max) && { max }) }], source: from }; }
  }
  const name = line(draft?.machine, 40) || "This machine"; const look = plain(draft?.look) ? draft.look : {};
  return { refused, guide: { id: `my-${slug(name) || "machine"}`, name, look: { case: CASES.includes(look.case) ? look.case : "box", wheels: look.wheels === true, handle: look.handle === true }, parts, problems, test } };
}

const WARNS = /\b(warning|caution|danger|never|do not|don't|must not|must|only|always|risk|before (any|all|every|opening|cleaning|servicing))\b/i;
const TELLS = /^(\d+[.)]\s*)?(add|adjust|attach|charge|check|clean|close|connect|disconnect|drain|dry|empty|ensure|examine|fit|hold|inspect|install|let|lubricate|make sure|measure|open|press|pull|push|refit|remove|repeat|replace|reset|rinse|run|screw|set|straighten|switch|test|tighten|turn|unplug|verify|wait|wash|wipe)\b/i;
const FIRST = /\bbefore (any|all|every|opening|cleaning|servicing)\b/i;
const sentences = (text) => text.replace(/[\u2022\u25cf\u25aa\ufffd]/g, "\n\n").split(/\n\s*\n|(?<=[.!?])\s+(?=[\p{Lu}\d])/u).map((s) => s.replace(/\s+/g, " ").trim()).filter((s) => squash(s).length >= 12);
const SMALL = new Set("the and for with from this that then into until your unit machine device".split(" "));
const wordsOf = (v) => new Set((String(v).toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).filter((w) => !SMALL.has(w)));
/** How much of a sentence comes back in other words: 0 to 1. */
const kept = (sentence, text) => { const want = [...wordsOf(sentence)]; const have = wordsOf(text); return want.length ? want.filter((w) => have.has(w)).length / want.length : 1; };

/**
 * What the manual says on the pages the guide uses, but the guide does not. A true quote can still hide a lost warning, so
 * a warning counts as kept only when the drafted words repeat it. A step counts as kept when a line quotes it.
 * "Before any work" lines count from every page. This finds sentences by their words, so it can miss some.
 *
 * :return: {items, more}. Warnings come first. `more` says how many did not fit.
 */
export function leftOut(guide, pages, most = 20) {
  const lines = [...guide.problems.flatMap((p) => p.checks.map((c) => ({ at: `${p.id}/${c.id}`, page: c.source.page, quote: squash(c.source.quote), source: c.source.quote, said: c.engineer ? c.source.quote : `${c.question} ${c.fix}` }))),
    ...(guide.test ? [{ at: null, page: guide.test.source.page, quote: squash(guide.test.source.quote), source: guide.test.source.quote, said: `${guide.test.how} ${guide.test.source.quote}` }] : [])];
  const used = new Set(lines.map((l) => l.page)); const found = []; const seen = new Set();
  pages.forEach((text, i) => {
    const all = sentences(text);
    all.forEach((sentence, k) => {
      const first = FIRST.test(sentence); if (!used.has(i + 1) && !first) return;
      const warning = WARNS.test(sentence); if (!warning && !TELLS.test(sentence)) return;
      const whole = first && all[k + 1] ? `${sentence} ${all[k + 1]}` : sentence; const key = squash(sentence); if (seen.has(key)) return;
      const holder = lines.find((l) => l.quote.includes(key));
      if (warning ? lines.some((l) => repeats(sentence, l.said)) : holder || lines.some((l) => l.quote.length >= 12 && key.includes(l.quote) && l.quote.length >= key.length * 0.8) || lines.some((l) => l.page === i + 1 && kept(sentence, l.source) >= 0.85)) return;
      seen.add(key); if (first && all[k + 1]) seen.add(squash(all[k + 1]));
      found.push({ page: i + 1, text: whole.slice(0, 600), warning, at: holder?.at ?? null });
    });
  });
  found.sort((a, b) => b.warning - a.warning || a.page - b.page);
  return { items: found.slice(0, most), more: Math.max(0, found.length - most) };
}

/** Saying no: the short words a draft loses most easily, and that turn a repair around. */
const NOT = /\b(not|never|cannot|avoid\w*|forbidden|prohibited|no ?(one|body)|don.?t|can.?t|\w+n['’]t)\b/i;
const stems = (v) => new Set([...wordsOf(v)].map((w) => w.replace(/(ing|ed|es|s|e)$/, "")));
const covers = (want, have) => { const [a, b] = [[...stems(want)], stems(have)]; return a.length > 0 && a.filter((w) => b.has(w)).length / a.length >= 0.75; };
/** One instruction at a time. What follows an "if" or a "but" is its own clause, so its "not" is not about the instruction before it. */
const clauses = (text) => String(text).split(/[.!?;:]+(?:\s+|$)|\n+/).flatMap((s) => s.split(/^\s*(?:if|when|once|after|until|unless)\b/i.test(s) ? /,/ : /(?!)/))
  .flatMap((s) => s.split(/\b(?:if|when|once|until|unless|but|because|while)\b/i)).filter((c) => wordsOf(c).size);
/** Does a repair tell people to do what the manual forbids, or the other way round? Judged by its words, so it can miss some. */
function opposite(fix, quote) {
  const manual = clauses(quote);
  return clauses(fix).some((c) => {
    const same = manual.filter((m) => covers(c.replace(NOT, ""), m));
    return same.length > 0 && same.every((m) => NOT.test(m) !== NOT.test(c));
  });
}
/** A line repeats a warning only if it still says "not" about the same thing. */
const repeats = (warning, said) => kept(warning, said) >= 0.75 && (!NOT.test(warning) || clauses(said).some((c) => NOT.test(c) && covers(warning.replace(NOT, ""), c)));

/** Everything a person has to compare with the manual, one at a time. */
export const toApprove = (guide) => [
  ...guide.problems.flatMap((p) => p.checks.map((c) => ({ key: `${p.id}/${c.id}`, title: p.name, ...c }))),
  ...(guide.test ? [{ key: "test", title: "The last check", question: guide.test.how, limits: guide.test.measures.map(inWords).join(", "), source: guide.test.source }] : []),
];

/** Keep only what the person approved. */
export function approved(guide, keys, by, notes = []) {
  const problems = guide.problems.map((p) => ({ ...p, checks: p.checks.filter((c) => keys.includes(`${p.id}/${c.id}`)) })).filter((p) => p.checks.length);
  return { ...guide, problems, test: keys.includes("test") ? guide.test : null, approvedBy: line(by, 80), notes: notes.map(({ page, text, at }) => ({ page, text: line(text, 600), at })) };
}

const texts = (o, ...keys) => keys.every((k) => typeof o?.[k] === "string");
/** One saved guide, or null. It must have the shape a review gives, and its test must have a limit. */
function sound(g) {
  try {
    const fine = plain(g) && /^my-[a-z0-9-]+$/.test(g.id) && texts(g, "name", "approvedBy") && g.approvedBy.trim() && plain(g.look) && g.parts.every((p) => texts(p, "id", "name")) && g.problems.length
      && g.problems.every((p) => texts(p, "id", "name") && p.checks.length && p.checks.every((c) => texts(c, "id", "question", "bad", "good", "fix") && c.source.page > 0))
      && (g.notes === undefined || g.notes.every((n) => texts(n, "text") && n.page > 0))
      && (g.test === null || (typeof g.test.how === "string" && g.test.source.page > 0 && g.test.measures.length && g.test.measures.every((m) => texts(m, "key", "label", "unit") && [m.min, m.max].some(Number.isFinite))));
    if (!fine) return null;
    // Nothing saved can turn an engineer's work into a technician's.
    const guide = { ...g, problems: g.problems.map((p) => ({ ...p, checks: p.checks.map((c) => ({ ...c, engineer: c.engineer === true || ENGINEER.test(`${c.question} ${c.fix} ${c.source.quote}`) })) })) };
    kitFrom(guide); return guide;
  } catch { return null; }
}

/** Saved guides come back from the browser's storage. Each is looked at on its own, so one damaged guide does not lose the others. */
export function readSaved(text) {
  let all = []; try { all = JSON.parse(text); } catch { /* damaged */ }
  const seen = new Set();
  return Array.isArray(all) ? all.map(sound).filter((g) => g && !seen.has(g.id) && seen.add(g.id)) : [];
}

/** The answers to "Do you have a working tool to test it?" No tool does not stop a repair. It does stop the machine from passing. */
export const HAS_TOOL = { yes: { label: "Yes, it works", tool: true }, no: { label: "No, or not sure", tool: false, found: "No working test tool was at hand" } };

/** "Vacuum: 77 kPa or more" */
export const range = ({ min, max, unit }) => min !== undefined && max !== undefined ? `${min} to ${max} ${unit}` : min !== undefined ? `${min} ${unit} or more` : `${max} ${unit} or less`;
export const inWords = (m) => `${m.label}: ${range(m)}`.replace(/\s+/g, " ").trim();
const inside = (m, v) => Number.isFinite(v) && v >= (m.min ?? -Infinity) && v <= (m.max ?? Infinity);

/** Turn an approved guide into the rules, steps and readings that Machine and the page work with. */
export function kitFrom(guide) {
  const { name, test, parts } = guide; const measures = test?.measures ?? []; const noun = name.toLowerCase();
  const safe = { id: "make-safe", kind: "do", text: "If a patient is on it, move them to another working machine first. Hang a \"do not use\" tag on this one, and unplug it before you touch or open any part.", count: "Before you start" };
  const stop = (text) => [{ ...safe }, { id: "call-engineer", kind: "stop", count: "For an engineer", text }];
  const nameOf = (id) => parts.find((p) => p.id === id)?.name; const faults = {}; const notes = guide.notes ?? []; const placed = new Set(guide.problems.flatMap((p) => p.checks.filter((c) => !c.engineer).map((c) => `${p.id}/${c.id}`)));
  const general = notes.filter((n) => !placed.has(n.at)); // a warning about one check stands with that check, the rest at the start
  if (general.length) safe.notes = general;
  const tool = test && { id: "test-tool", kind: "look", count: "Before you start", text: guide.tool || `Do you have a working tool to measure the ${measures.map((m) => m.label.toLowerCase()).join(" and ")}?`, answers: HAS_TOOL };
  const cites = (s) => `Page ${s.page} of the manual.`;
  for (const p of guide.problems) {
    const doable = p.checks.filter((c) => !c.engineer); const steps = [p.safe ? { ...safe, text: p.safe } : safe, ...(tool ? [tool] : [])];
    doable.forEach((c, i) => {
      const count = `Check ${i + 1} of ${doable.length}`; const next = doable[i + 1] ? { goto: `${doable[i + 1].id}-look` } : { fault: "hand-over" }; const part = nameOf(c.partId); const found = (seen) => part ? `${part}: ${seen.toLowerCase()}` : `${c.question} ${seen}`;
      steps.push({ id: `${c.id}-look`, kind: "look", count, text: c.question, shows: c.partId, cite: cites(c.source), answers: { problem: { label: c.bad, found: found(c.bad), resume: doable[i + 1] ? `${doable[i + 1].id}-look` : null }, fine: { label: c.good, found: found(c.good), ...next } } });
      if (c.supply) steps.push({ id: `${c.id}-part`, kind: "part", count, text: c.supplyText, shows: c.partId, cite: cites(c.source) });
      steps.push({ id: `${c.id}-fix`, kind: "do", count, text: c.fix, ...(notes.some((n) => n.at === `${p.id}/${c.id}`) && { notes: notes.filter((n) => n.at === `${p.id}/${c.id}`) }), shows: c.partId, cite: cites(c.source), found: `Fixed: ${c.fix}`, ...(test ? { goto: "check-again" } : { fault: "no-test" }) });
    });
    if (test) steps.push({ id: "check-again", kind: "test", count: "Last check", text: test.how, cite: cites(test.source) });
    const first = doable[0]?.partId ?? null;
    faults[p.id] = doable.length
      ? { name: p.name, headline: p.headline || `${p.name}.`, shows: first, label: p.headline ? p.name : undefined, partId: doable.find((c) => c.supply)?.supply ?? null, engineer: false, rule: p.rule || `You chose "${p.name}". The checks follow the manual's own order.`, why: p.why || `The manual lists ${p.checks.length === 1 ? "one cause" : `${p.checks.length} causes`}. Puffy goes through the ones a technician can check.`, steps }
      : { name: p.name, headline: p.headline || `${p.name}.`, shows: p.checks[0].partId, partId: null, engineer: true, rule: "Every cause in the manual needs an engineer.", why: "None of this is work to do from a guide.", steps: stop("Hand it to someone trained to open this model.") };
  }
  faults["hand-over"] = { name: "Not found from outside", headline: "The checks did not find it.", shows: null, partId: null, engineer: true, rule: "Every check a technician can do from the manual is finished.", why: "What is left needs someone trained to open this model.", steps: stop("Hand it to someone trained to open this model. This is not one to do from a guide.") };
  faults["no-test"] = { name: "Needs an engineer's test", headline: "Fixed, but not tested.", shows: null, partId: null, engineer: true, rule: "Puffy found no approved number in the manual to test this machine against.", why: "Puffy never passes a machine without a measurement. An engineer has to test it.", steps: stop("Ask an engineer to test the machine before anyone uses it.") };

  const empty = { problem: undefined, ...Object.fromEntries(measures.map((m) => [m.key, null])) };
  const value = (r, m) => r[m.key] === null ? "not measured" : `${r[m.key]} ${m.unit}`.trim();
  return {
    id: guide.id, guide, name, unit: guide.unit || name, faults, measures, scale: true,
    scenarios: Object.fromEntries(guide.problems.map((p) => [p.id, { label: p.name, reading: { ...empty, problem: p.id, ...p.reading } }])),
    start: guide.start ? { ...empty, problem: guide.start, ...guide.problems.find((p) => p.id === guide.start).reading } : empty,
    diagnose: (r) => r.problem ?? null,
    /** Judge what was measured. A repair that did not work goes on with the manual's next check. */
    judge: (values, { faultId, resume }) => ({ ...values, problem: measures.every((m) => inside(m, values[m.key])) ? null : resume ? faultId : "hand-over" }),
    readings: (r) => ({ problem: r.problem ? faults[r.problem].name : "none chosen", ...Object.fromEntries(measures.map((m) => [m.label, `${value(r, m)}, should be ${range(m)}`])) }),
    rows: (r) => measures.map((m) => ({ name: m.label, value: value(r, m), bad: r[m.key] !== null && !inside(m, r[m.key]), normal: range(m), unknown: r[m.key] === null })),
    line: (r) => measures.map((m) => `${m.label.toLowerCase()} ${value(r, m)}`).join(", ") || "Not measured",
    hint: "Type what you measured. Puffy compares it with the manual's number.", demos: guide.demos || [], ask: `What does the ${noun} do?`, healthy: "The last measurement is in the manual's range.",
  };
}
