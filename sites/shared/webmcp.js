// Offers this site's own actions to an AI agent in the visitor's browser, through WebMCP. No AI key of ours is needed.
// It is the same list the site's own agents use, run by the same toolkit code: the input is checked, and an action that
// cannot be undone waits for a person's yes in this page's own window. Browsers without WebMCP are left alone.

/** Where a browser takes tools. The 2026 draft moved registration to `toolManager` and put the words in their own object. */
export function toolHome(scope = globalThis) {
  if (scope.toolManager?.registerTool) return { home: scope.toolManager, wrap: ({ name, execute, ...words }) => ({ name, execute, naturalLanguageProperties: words }) };
  const home = [scope.document?.modelContext, scope.navigator?.modelContext].find((c) => c?.registerTool);
  return home ? { home, wrap: (tool) => tool } : null;
}

/**
 * Register the actions.
 *
 * :param engine: The toolkit's engine, which holds the site's actions.
 * :param confirm: Asks a person, with this page's own window. Returns true for yes.
 * :param skip: Names of actions to keep from browser agents.
 * :param titles: Short names for people, by action name.
 * :param used: Told the title of each action a browser agent runs, so the page can show it.
 * :return: The names that were registered.
 */
export async function offerToBrowserAgents(engine, { confirm, skip = [], titles = {}, used = () => {}, scope = globalThis }) {
  const found = toolHome(scope); if (!engine || !found) return [];
  let last = Promise.resolve(); // one at a time, so two calls never open two windows
  const names = [];
  for (const entry of [...engine.actions.entries.values()]) {
    if (skip.includes(entry.name) || new URL(entry.base).origin !== scope.location.origin) continue;
    const run = async (input) => {
      const plan = engine.actions.prepare({ kind: "action", action: entry.ref, arguments: input ?? {} });
      used(titles[entry.name] ?? entry.name);
      const receipts = await engine.actions.execute(plan, entry.effect === "irreversible" ? confirm : async () => true, crypto.randomUUID());
      if (!receipts) return { ok: false, reason: "The person on the page said no. Nothing was changed." };
      const [{ status, result, error }] = receipts; return status === "succeeded" ? result : { ok: false, reason: error };
    };
    const tool = {
      name: entry.name, title: titles[entry.name] ?? entry.name, description: entry.description.replaceAll("website_", ""), inputSchema: entry.inputSchema,
      annotations: { readOnlyHint: entry.effect === "read", consequentialHint: entry.effect === "irreversible" },
      execute: (input) => { const answer = last.then(() => run(input)).catch((error) => ({ ok: false, reason: String(error.message || error) })); last = answer; return answer; },
    };
    try { await found.home.registerTool(found.wrap(tool)); names.push(entry.name); } catch (error) { console.warn(`WebMCP did not take ${entry.name}`, error); }
  }
  return names;
}
