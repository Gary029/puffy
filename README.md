# Puffy

**Broken hospital equipment shows you what's wrong in 3D, guides the repair, and finds who has the part or can make it nearby.**

An entry for the Open Agentic Web Challenge. Work in progress, started 23 December 2026. It is not hosted yet.

Puffy is an oxygen concentrator with its own website and its own agent. A technician opens Puffy's page, sees
the faulty part, and repairs it one step at a time. When a part is needed, Puffy asks three other sites:
the manufacturer, a nearby hospital and a local workshop. After the repair the technician measures the oxygen,
and Puffy stays out of use if the numbers are wrong.

Puffy is for equipment repair only, never for patient care. Every reading, price, hospital and company in the
demo is made up. What comes from a real machine is listed in [docs/REAL-MACHINE.md](docs/REAL-MACHINE.md).

## Run it

You need Node 22 or newer and Chrome.

```
npm install
npm run build
npm start
```

Open http://127.0.0.1:8080. The three partner sites run on ports 8081, 8082 and 8083.
Everything except the chat works without an AI key. For the chat, enter your own key on the page. It stays in
your browser and goes only to the model provider.

**Two-minute walk:** Start the repair → Done → Done → Find this part → Ask them → request from Melati Hospital →
confirm in its window → fit it → choose "Air, but low oxygen" and see Puffy refuse to go back in use.

## Who decides what

| Decision | Made by |
|---|---|
| What is wrong | Fixed rules in [rules.js](sites/puffy/js/rules.js) |
| Whether a partner may supply the part | Puffy's own code. A workshop may never supply a part that touches the patient's air |
| Whether an offer or reference can be trusted | Puffy's own code checks each one, even if the partner lies |
| A repair step is done | A person. The browser asks before the agent can tick a step |
| The repair worked | The same fixed rules, on the values the technician measured |
| Explaining, answering, comparing offers | The AI agent |

## Test it

```
npm test                 # rules, repair flow, partner checks
npm run test:browser     # five stories in real Chrome; needs npm start running
```

The four local sites also pass the organisers' `check_site.mjs` with `--local-site`. That check used a stand-in
for the AI model. **We have not tested with a live model yet.**

## How it is built

Four static sites on four origins, one agent each, on the organisers' toolkit in `vendor/agentify` (unchanged,
Apache-2.0). `sites/sites.mjs` describes the sites and `scripts/build.mjs` writes them to `dist/`. The 3D is
Three.js with no downloaded models. Design rules are in [DESIGN.md](DESIGN.md).
