# Puffy

**Broken hospital equipment shows you what's wrong in 3D, guides the repair, and finds who has the part or can make it nearby. Give Puffy another machine's manual, and it learns that one too.**

An entry for the Open Agentic Web Challenge. Work in progress, started 23 December 2026. It is not hosted yet.

A broken oxygen concentrator gets its own website and its own agent, a small helper called Puffy. A technician
opens the page, sees the faulty part in 3D, and repairs it one step at a time. When a part is needed, Puffy asks three other sites:
the manufacturer, a nearby hospital and a local workshop. After the repair the technician measures the oxygen,
and the machine stays out of use if the numbers are wrong.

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

**Two-minute walk:** Start the repair → Done → It is dirty → Find this part → Ask them → request from Melati Hospital →
confirm in its window → fit it → choose "Air, but low oxygen" and see that the machine stays out of use.

**See a second machine:** choose "Suction pump" at the top. Its checks follow a real pump's manual, and it runs on the same
code as any manual you add.

**Add a manual:** choose "Add a manual", then "Use an example". No AI key is needed: the example's draft was written in
advance, with one wrong line that Puffy's checker refuses and one lost warning ("Never clear the nozzle with a needle")
that Puffy finds and asks you about. With your own AI key, choose any PDF service manual with
selectable text (not a scan, up to 300 pages). The file stays in your browser; the words of the pages Puffy reads go to
your AI provider.

**See Puffy refuse a lie:** before "Find this part", tick "Demo: make Tiga Workshop send a false offer". The workshop's
own site then offers a part it may not make and tells Puffy to mark the repair as done.

## Who decides what

| Decision | Made by |
|---|---|
| What is wrong | Fixed rules in [rules.js](sites/puffy/js/rules.js) |
| Whether a partner may supply the part | Puffy's own code. A workshop may never supply a part that touches the patient's air |
| What to check when the first repair does not help | The same rules. A finished repair is never suggested twice, and the hand-over lists what is ruled out |
| Whether a line drafted from a manual may be used | Code finds its quoted sentence on the page and its numbers in that sentence. Then a technician compares it with the page. Electrical and inside work always goes to an engineer |
| What a drafted guide leaves out | Code lists the warnings and steps on the manual pages the guide uses, plus "before any work" lines from every page. The technician adds each one or says it is not needed. It finds them by their words, in English, so it can miss some |
| Whether a machine can be tested | The technician says if a working test tool is at hand. Without one the repair can go on, but the machine stays out of use |
| Whether an offer or reference can be trusted | Puffy's own code checks every offer before a person or the AI sees it. A reference counts only if it came from the partner's own window |
| A repair step is done | A person. The browser asks before the agent can tick a step |
| The repair worked | The same fixed rules, on the values the technician measured. Without a passed check, the machine cannot go back in use |
| Explaining, answering, comparing offers | The AI agent |

## Test it

```
npm test                 # rules, repair flow, partner checks
npm run test:browser     # ten stories in real Chrome, one with a scripted AI chat; needs npm start running
npm run test:ai          # 20 fixed questions and one manual for a real AI model; needs your key, see tests/ask-ai.mjs
npm run test:hosting     # the same stories on the hosting build; needs openssl
```

The four local sites also pass the organisers' `check_site.mjs` with `--local-site`. That check used a stand-in
for the AI model. **We have not tested with a live model yet.**

## Put it online

Follow [docs/HOSTING.md](docs/HOSTING.md).

## How it is built

Four static sites on four origins. Puffy has four agents: Puffy talks, the fault guide runs the repair, the parts
finder asks the partner sites and the manual reader drafts a guide from a PDF. Each has only its own tools. The partners have one agent each. All run on the organisers' toolkit in `vendor/agentify` (unchanged,
Apache-2.0). `sites/sites.mjs` describes the sites and `scripts/build.mjs` writes them to `dist/`. The 3D is
Three.js with no downloaded models; a machine from a manual is put together from ready-made parts, not to scale.
PDFs are read with pdf.js. **Known limits:** no real AI model has been tested yet, and no technician has checked the guides. Design rules are in [DESIGN.md](DESIGN.md).
