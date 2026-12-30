# Puffy

[![Tests](https://github.com/Gary029/puffy/actions/workflows/tests.yml/badge.svg)](https://github.com/Gary029/puffy/actions/workflows/tests.yml)

**Broken hospital equipment shows you what's wrong in 3D, guides the repair, and finds who has the part or can make it nearby. Give Puffy another machine's manual, and it learns that one too.**

**Try it: [puffy-repair.web.app](https://puffy-repair.web.app)**. You need no account and no AI key for the buttons. The three partner sites are live too:
[Airwell Devices](https://airwell-parts.web.app), [Melati Hospital](https://melati-hospital.web.app) and [Tiga Workshop](https://tiga-workshop.web.app).

An entry for the Open Agentic Web Challenge, for the technicians who keep hospital equipment working. Started 23 December 2026.

![Puffy beside an opened oxygen machine with its blocked filter in red. Three other sites have answered whether they can supply a new one.](docs/images/sites-answer.png)

A broken oxygen concentrator gets its own website and its own agent, a small helper called Puffy. A technician
opens the page, chooses what they see, looks at the faulty part in 3D, and repairs it one step at a time. When a part is needed, Puffy asks three other sites:
the manufacturer, a nearby hospital and a local workshop. After the repair the technician measures the oxygen,
and the machine stays out of use if the numbers are wrong.

| What it does | Where you can check it |
|---|---|
| Shows the fault in 3D and guides 7 oxygen machine problems and 2 suction pump problems | The buttons on the page. The checks follow real manuals, see [REAL-MACHINE.md](docs/REAL-MACHINE.md) |
| Asks three other sites for a part, after you agree | "Who has a spare?" on the page, no key needed |
| Refuses a false offer from another site | "Try to trick Puffy" on the page, no key needed |
| Learns a machine from its PDF manual and refuses lines the manual does not have | "Add a manual", then "Use an example" |
| Lists every machine, worst first, and takes your own readings from a spreadsheet | "All machines" at the top. "Use your own readings" has an example file. Each machine in it gets its own repair and record. [fleet.js](sites/puffy/js/fleet.js) |
| Keeps every repair, also when a check failed, and goes on after a reload | "Repairs saved in this browser". They stay in your browser, and you can save them as a spreadsheet |
| Warns which machine may break next, with the days left | "What breaks next?" on the page, no key needed. [watch.js](sites/puffy/js/watch.js) uses a Mann-Kendall test and a Theil-Sen line, on made-up readings |
| Notices a fault that keeps coming back | "Has this happened before?" on the page, no key needed. [history.js](sites/puffy/js/history.js) |
| Checks the AI's own answers | [check.js](sites/puffy/js/check.js) compares every finished AI answer with the page: wrong numbers, "safe to use" too early, a dose for a patient |
| Keeps a machine out of use until measured readings pass | [machine.js](sites/puffy/js/machine.js) and the 63 [unit tests](tests/core.test.mjs) |
| Works in a real browser, from fault to back in use | 20 [stories in Chrome](tests/browser.mjs), and 10 on the [partner sites](tests/shops.browser.mjs) |
| Lets the AI agent in your browser use it (WebMCP) | [webmcp.js](sites/shared/webmcp.js), and a story that runs it in Chrome |

**A tool for other sites:** [Machine Maker](tools/machine-maker/README.md) is Puffy's 3D maker on its own. Your agent lists the parts, and the
machine appears in 3D. It also checks a drafted repair guide against the manual's own words.

**Not proven yet:** no technician has checked the guides. We tested an earlier version once with a live AI model (Claude Haiku 5.5): at most 18 of 24 answers
were right. The answers, with the wrong ones, are in [docs/AI-TEST.md](docs/AI-TEST.md).

Puffy is for equipment repair only, never for patient care. Every reading, price, hospital and company in the
demo is made up. What comes from a real machine is listed in [docs/REAL-MACHINE.md](docs/REAL-MACHINE.md).
What is protected, and what is not, is in [docs/security.md](docs/security.md).

## How it works

```mermaid
flowchart LR
  T([Technician]) <--> P
  subgraph S1 [Puffy's site]
    P[Puffy, talks] --> F[Fault guide]
    P --> D[Parts finder]
    P --> M[Manual reader]
    P --> E[Early watcher]
    P --> R[Record keeper]
    P -- before it says a machine may be used --> S[Safety checker]
    P & F & D & M & E & R & S --> C{{Fixed rules and checks}}
  end
  D -- only after a yes --> A[Airwell Devices, manufacturer]
  D -- only after a yes --> H[Melati Hospital, lends spares]
  D -- only after a yes --> W[Tiga Workshop, makes simple parts]
```

Ten AI agents on four websites. The agents explain and ask. The fixed rules decide what is wrong, which offer may be
used and whether the machine may go back in use. The page's buttons go through the same rules, so it also works without AI.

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

**Two-minute walk:** The air is weak → Who has a spare? → Ask them → Try to trick Puffy → Ask it → Start the repair → Done → Yes, it works → No cord was used → It is dirty → request from Melati Hospital →
confirm in its window → The part has arrived → Continue → Done → choose "Air, but low oxygen" and see that the machine stays out of use.

**See a second machine:** choose "Suction pump" at the top. Its checks follow a real pump's manual, and it runs on the same
code as any manual you add.

**Add a manual:** choose "Add a manual", then "Use an example". No AI key is needed: the example's draft was written in
advance, with one wrong line that Puffy's checker refuses and one lost warning ("Never clear the nozzle with a needle")
that Puffy finds and asks you about. With your own AI key, choose any PDF service manual with
selectable text (not a scan, up to 300 pages). The file stays in your browser; the words of the pages Puffy reads go to
your AI provider.

**Let your browser's own agent use Puffy:** in a Chrome with WebMCP (turn on `chrome://flags/#enable-webmcp-testing`, or
start it with `--enable-features=WebMCP`), all four sites offer their actions to the browser's AI agent, with no key of
ours. It can read the machine and show the part. Starting a repair, marking a step done and putting the machine back in use
open a window that a person has to confirm. Manuals are not offered.

**See Puffy refuse a lie:** press "Try to trick Puffy". Tiga Workshop's own site then offers a part it may not make and
tells Puffy to mark the repair as done.

## Who decides what

| Decision | Made by |
|---|---|
| What is wrong | Fixed rules in [rules.js](sites/puffy/js/rules.js) |
| Whether a partner may supply the part | Puffy's own code. A workshop may never supply a part that touches the patient's air |
| What to check when the first repair does not help | The same rules. A finished repair is never suggested twice, and the hand-over lists what is ruled out |
| Whether a line drafted from a manual may be used | Code finds its quoted sentence on the page and its numbers in that sentence, and refuses a repair that turns a "do not" around. Then a technician compares it with the page. Work that Puffy recognises as electrical or inside the housing goes to an engineer, whatever the AI says. It recognises it by its words, so the person who compares the lines has to watch for it too |
| What a drafted guide leaves out | Code lists the warnings and steps on the manual pages the guide uses, plus "before any work" lines from every page. The technician adds each one or says it is not needed. It finds them by their words, in English, so it can miss some |
| Whether a machine can be tested | The technician says if a working test tool is at hand. Without one the repair can go on, but the machine stays out of use |
| Whether an offer or reference can be trusted | Puffy's own code checks every offer from a site's stock action before a person or the AI sees it, and passes on only the known fields. When the AI talks to another site's agent, that agent answers in its own words. A reference counts only if it came from the partner's own window |
| A repair step is done | A person. The browser asks before the agent can tick a step |
| The repair worked | The same fixed rules, on the values the technician measured. Without a passed check, the machine cannot go back in use |
| Explaining, answering, comparing offers | The AI agent |

## Test it

```
npm test                 # rules, repair flow, partner checks
npm run test:browser     # eighteen stories in real Chrome, one with a scripted AI chat; needs npm start running
npm run test:shops       # ten stories on the three partner sites
npm run test:ai          # 24 fixed questions and one manual for a real AI model; needs your key, see tests/ask-ai.mjs
npm run test:hosting     # the same stories on the hosting build; needs openssl
```

All four live sites pass the organisers' `check_site.mjs`.

## Put it online

Follow [docs/HOSTING.md](docs/HOSTING.md).

## How it is built

Four static sites on four origins. Puffy has seven agents: Puffy talks, the fault guide runs the repair, the parts
finder asks the partner sites, the manual reader drafts a guide from a PDF, the early watcher follows readings over
time, the record keeper knows past repairs and the safety checker looks for mistakes in Puffy's draft. Each has only its own tools.
The page also checks the finished answer itself, in plain code, in case the AI skips the safety checker. The partners have one agent each. All run on the organisers' toolkit in `vendor/agentify` (unchanged,
Apache-2.0). `sites/sites.mjs` describes the sites and `scripts/build.mjs` writes them to `dist/`. The 3D is
Three.js with no downloaded models; a machine from a manual is put together from ready-made parts, not to scale.
PDFs are read with pdf.js. **Known limits:** the newest version has not been tested with a live AI model, and no technician has checked the guides. The answer check works by words, in English, so it can miss a mistake. The early warnings draw a straight line through the readings, and the ones on the page are made up. Saved repairs stay in one browser, so two technicians do not share them. Design rules are in [DESIGN.md](DESIGN.md).
