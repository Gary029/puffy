# Puffy

![Puffy, a round balloon helper, back in shape beside a repaired oxygen machine](docs/images/hero.jpg)

**Puffy helps hospital technicians repair a broken machine.** It asks what you see, shows the faulty part in 3D, guides the repair one step at a time, and asks other websites who has the spare part. The machine stays out of use until the measured numbers are good.

**Try it now: [puffy-repair.web.app](https://puffy-repair.web.app)** (nothing to install, no account, no AI key)

**Watch the film (1:53, with captions):**

[![Watch the Puffy film on YouTube: a sad, flat Puffy beside an opened oxygen machine, with the words "Who fixes this?"](docs/images/video.jpg)](https://youtu.be/9AwMmjJZIrg)

[![Tests](https://github.com/Gary029/puffy/actions/workflows/tests.yml/badge.svg)](https://github.com/Gary029/puffy/actions/workflows/tests.yml)

Puffy talks to three other live websites, each with its own agent: [Airwell Devices](https://airwell-parts.web.app) (the manufacturer), [Melati Hospital](https://melati-hospital.web.app) (lends spares) and [Tiga Workshop](https://tiga-workshop.web.app) (makes simple parts). Made for the Open Agentic Web Challenge, started 23 December 2026.

[All features](docs/FEATURES.md) · [How it works](docs/HOW-IT-WORKS.md) · [What comes from a real machine](docs/REAL-MACHINE.md) · [AI test](docs/AI-TEST.md) · [Security](docs/security.md) · [For AI agents](AGENTS.md)

## Why

In 64 hospitals in one region of Ethiopia, about **1 in 4** pieces of medical equipment could not be used: 15% were broken and 9% had never been installed. Oxygen machines had the most broken units, 173 of 846 ([study, 2025](https://link.springer.com/article/10.1007/s44250-025-00312-9)). Yet most repairs are small: a study of 27 oxygen machines in The Gambia found that the majority were low-cost and needed little experience ([study, 2015](https://link.springer.com/article/10.1007/s12553-015-0094-2)). Puffy is for those: it helps a technician know what to check, and find the part.

## The idea in one example

An oxygen machine blows weak air. The technician opens its page and presses **The air is weak**.

![The machine opened in 3D, with the blocked inlet filter in red](docs/images/fault.jpg)

**1. See it.** Fixed rules, not the AI, find the likely cause: a blocked inlet filter. The first step is always the patient: move them to another oxygen source. That step is ours. The checks and repairs after it mostly follow a real service manual, and those show its page number.

**2. Find the part.** Puffy asks the three other sites, but only after the technician says yes.

![Three sites answer: Melati Hospital lends one today, Airwell ships one in 12 days, and Tiga Workshop refuses](docs/images/ask.jpg)

Melati Hospital can lend a filter today. Airwell ships one in 12 days. Tiga Workshop says no, because a workshop should not make a part that touches the air a patient breathes. Puffy checks that rule itself too: press **Try to trick Puffy** and it refuses a false offer.

**3. Prove it.** After the repair, the technician measures the oxygen. Below 87%, the machine stays out of use and Puffy moves on to the next cause. An AI can never put a machine back in use without a person's yes.

| | |
| --- | --- |
| ![Every machine in one list, worst first](docs/images/machines.jpg) | ![Tiga Workshop's own site, with its stock and prices](docs/images/shop.jpg) |
| **All machines, worst first.** Load your own readings from a spreadsheet. Each machine gets its own repair and record | **Each partner is a real site** with its own look, stock, request form and agent |

**Can it learn another machine?** Yes. Give it a PDF service manual, and it drafts a guide and a 3D model. Every line must be found in the manual, and a person approves it. *Add a manual*, then *Use an example*, shows this without an AI key.

**What it is not:** it is not for patient care, and no technician has checked the guides yet. Every hospital, company, price and reading in the demo is made up.

## The ten agents

![Puffy's parts finder and the three partner sites: maker, hospital and workshop](docs/images/four-sites.jpg)

| | Agent | Site | Job |
| --- | --- | --- | --- |
| <img src="sites/puffy/team/puffy.webp" width="48" alt=""> | **Puffy** | Puffy | Talks with the technician and calls the others |
| <img src="sites/puffy/team/fault_guide.webp" width="48" alt=""> | **Fault guide** | Puffy | Explains the fault and runs the repair |
| <img src="sites/puffy/team/parts_finder.webp" width="48" alt=""> | **Parts finder** | Puffy | Asks the other sites for a part, after a yes |
| <img src="sites/puffy/team/manual_reader.webp" width="48" alt=""> | **Manual reader** | Puffy | Drafts a guide from a PDF manual |
| <img src="sites/puffy/team/early_watcher.webp" width="48" alt=""> | **Early watcher** | Puffy | Says which machine may break next |
| <img src="sites/puffy/team/record_keeper.webp" width="48" alt=""> | **Record keeper** | Puffy | Knows past repairs and faults that keep coming back |
| <img src="sites/puffy/team/safety_checker.webp" width="48" alt=""> | **Safety checker** | Puffy | Checks a draft answer that says if a machine may be used |
| <img src="sites/puffy/team/maker.webp" width="48" alt=""> | **Airwell** | Airwell Devices | Sells original parts |
| <img src="sites/puffy/team/hospital.webp" width="48" alt=""> | **Melati** | Melati Hospital | Lends spare parts |
| <img src="sites/puffy/team/workshop.webp" width="48" alt=""> | **Tiga** | Tiga Workshop | Makes simple parts, never one that touches patient air |

**The agents explain and ask. Plain code and people decide:** what is wrong, whether an offer may be used, and whether the machine may go back in use. The buttons go through the same rules, so the page also works without AI. [Who decides what](docs/HOW-IT-WORKS.md#who-decides-what).

Type your own question on the live sites: Claude answers, through our small server, until 20 January 2027, with a daily limit. You can also use your own AI key. It stays in your browser and goes only to the AI provider.

## Try it in two minutes

On [the live site](https://puffy-repair.web.app), no key needed:

1. Press **The air is weak**, then **Look inside**. The red part is the likely cause.
2. Press **Who has a spare?**, then **Ask them**. Three other websites answer.
3. Press **Try to trick Puffy**, then **Ask it**. The workshop's site now makes a false offer, and Puffy refuses it.
4. Press **Start the repair** and follow the steps. Request the filter from Melati Hospital and confirm it in the window that opens.
5. At the last step, choose **Air, but low oxygen**, type a name and press **Check the readings**. The machine stays out of use.

## For the judges

| Criterion | Where to look |
| --- | --- |
| Technological Implementation | Ten agents on four origins, on the organisers' toolkit. Puffy asks the other sites live, checks each offer's part, amount and price in code, and refuses a [lying partner](sites/puffy/js/partners.js). Your browser's own AI agent can use all four sites through [WebMCP](sites/shared/webmcp.js) |
| Design | One question first, then one step at a time beside a 3D machine drawn in code. Works on a phone and with large text. [Design rules](DESIGN.md) |
| Potential Impact | About 1 in 4 machines [could not be used](#why) in one study. The repair order follows a [real service manual](docs/REAL-MACHINE.md). A hospital can load its own list of machines, and other machines can be added from their manuals |
| Quality of the Idea | The broken machine has its own website and agent, and that agent goes and finds help on [other websites](#the-idea-in-one-example) |

**For other sites:** [Machine Maker](tools/machine-maker/README.md) is Puffy's 3D maker as a tool of its own. An agent lists the parts, and the machine appears in 3D.

## Does it hold up?

| Check | Result |
| --- | --- |
| The organisers' `check_site.mjs` | Passes on all four live sites (30 December 2026). It did not ask a real AI model |
| Rules, repairs and records | 69 [unit tests](tests), all pass |
| The whole site in real Chrome | 23 [stories on Puffy](tests/browser.mjs) and 10 on the [partner sites](tests/shops.browser.mjs), all pass. The AI in them is scripted |
| A real AI model (Claude Haiku 5.5) | **88 of 90 answers right** on 31 December 2026: 30 fixed questions, three times each. We had improved the instructions with these same questions. All ten agents ran. [Every question, with a wrong answer where there was one](docs/AI-TEST.md) |
| A real technician | Not yet |

**Known limits:** what a partner's own AI agent writes is not screened, but it cannot tick a step or put a machine back in use. The check on AI answers looks for words, in English, so it can miss a mistake. The early warnings draw a straight line through the readings. Records stay in one browser, so two technicians do not share them. A partner's answer can show old stock; its request window counts again.

## Run it yourself

You need [Node](https://nodejs.org) 22 or newer.

```
npm install
npm start
```

Open http://127.0.0.1:8080. The partner sites run on ports 8081, 8082 and 8083. On your own computer, a question that you type needs your own AI key; everything else works without one.

To run the tests (the browser ones need Chrome, and `npm start` running in another window):

```
npm test
npm run test:browser
npm run test:shops
```

## How it is built

```mermaid
flowchart LR
  T([Technician]) <--> P
  subgraph S1 [Puffy's site]
    P[Puffy] --> G[Five other helpers]
    P --> F[Parts finder]
    P & G & F --> C{{Fixed rules and checks}}
  end
  F -- only after a yes --> A[Airwell Devices]
  F -- only after a yes --> H[Melati Hospital]
  F -- only after a yes --> W[Tiga Workshop]
```

| Folder | What is in it |
| --- | --- |
| [`sites/puffy/`](sites/puffy) | Puffy's page: the fault rules, the repair, the 3D machine and the records |
| [`sites/partner/`](sites/partner) | The three partner sites, made from one set of files |
| [`sites/sites.mjs`](sites/sites.mjs) | The ten agents: their instructions and their tools |
| [`tools/machine-maker/`](tools/machine-maker) | The 3D maker, for other sites |
| [`server/`](server) | The small server that lets visitors of the live sites ask Claude without a key |
| [`tests/`](tests) | Unit tests, browser stories and the AI questions |
| [`docs/`](docs) | Features, method, sources, security and [hosting](docs/HOSTING.md) |
| [`vendor/agentify/`](vendor/agentify) | The organisers' toolkit, copied unchanged. The build changes two lines in its own copy, see [NOTICE](NOTICE) |

## Licence and credits

[Apache-2.0](LICENSE), with the [notices](NOTICE). The 3D machines and characters are our own, made in code with [Three.js](https://threejs.org). PDFs are read with [pdf.js](https://mozilla.github.io/pdf.js/). The code was written with Claude Code. This project is not connected to or endorsed by the maker of the machine whose manual we followed.
