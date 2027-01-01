# Security and safety

What could go wrong, what stops it, and what is still open. Checked on 24, 30 and 31 December 2026.

## The rule behind it

AI can explain, look things up, open the 3D picture and ask to start a guide. It cannot start or finish a repair alone. A person has to press the button that starts it, that marks
a step done, that approves a line from a manual, that confirms a part request and that puts a machine back in use. Fixed code then decides whether the measured
readings pass.

## What could go wrong

| Risk | What stops it | Where |
|---|---|---|
| The AI is talked into finishing a repair | The site refuses a wrong step, and asks a person in its own window. The last check takes readings only from the page's form | `machine.js`, `site.js` |
| Another site sends a false offer | Code checks the part, the amount, the price and whether that site may make the part. Only known fields go on, in Puffy's words. The terms are the partner's own words, 160 letters at most | `partners.js` |
| An invented or old part reference | A reference counts only if it came from the partner's own window, in the right form, and only once | `partners.js` |
| A manual or the AI adds a line that is not in the manual | Each line needs a quoted sentence that is really on the page, and its numbers must be in that sentence. A person compares every line | `guide.js` |
| A warning gets lost or turned around | A repair that says the opposite of its quote is refused. Warnings the draft does not repeat are shown to the person | `guide.js` |
| A technician is sent inside the machine | Repairs with words such as fuse, panel, power supply or "open the machine" go to an engineer | `guide.js` |
| A double click answers something nobody read | Clicks in the steps, in Puffy's windows and on the yes button of an AI question are ignored for half a second after they change | `dom.js` |
| Text from a file or a site runs as code | It is written to the page as text, never as HTML. On the hosted sites a content security policy also blocks script files from other sites. It still allows inline scripts, so writing text as text is the main protection | `dom.js`, `scripts/build.mjs` |
| A saved guide is damaged or changed | Each guide is checked again when it is loaded. A test without a limit is not accepted | `guide.js` |
| A hospital's own list of machines leaves the browser | The file is not sent. When someone asks the AI about the machines, it gets their names and latest readings, and the page says so | `fleet-view.js`, `site-actions.js` |
| An AI key leaks | The key stays in the visitor's browser and goes only to the provider they chose, never to our server | the toolkit |
| Someone spends the money behind our own AI | The small server that adds our key answers only our four sites, picks the model, cuts long answers, and stops at 120 calls a day for one visitor and 800 for everyone. A home with many IPv6 addresses is one visitor, and a call that Claude refuses does not count. It answers only the exact instructions of our own agents (`server/agents.json`), so a program that pretends to be our page cannot use it as a free chatbot for its own purpose. All calls of a day together may hold 15 million characters, and one visitor's 3 million. A program can still ask our agents questions, so the key also needs a low monthly limit at the provider. The counter starts again when the server sleeps. It stops by itself after 20 January 2027 | `server/worker.js` |
| Private details reach other sites | Only the part and the amount are sent, after a yes. What a person types in a partner's window stays there | `partners.js`, `request-window.js` |
| The AI gives a wrong number or says the machine is safe too early | The page compares the finished answer with its own facts and shows what does not match. It works by words, in English, so it can miss a mistake | `check.js` |
| Past repairs reveal who worked | A repair record needs the name of the person who measured. It stays in this browser, the page says so, and one button deletes all records. The AI gets the history without names | `history.js` |
| Someone changes a saved repair to pass a machine | A saved job is checked again when it is opened, and its measured values must pass the same rules. A person who controls the browser can still type false values | `machine.js` |
| A spreadsheet from a hospital carries code | Names from the file are shown as text only. When records are saved as a spreadsheet, a cell that starts like a formula is made plain text | `fleet.js`, `history.js` |
| Another shop is suggested to steer the technician | Puffy keeps only sites it already knows, and only for parts they may supply | `partners.js` |
| The browser's own agent misuses Puffy | It gets the same checks and the same windows. Manuals are not offered to it | `webmcp.js` |
| The GitHub tests are misused | They can only read the code, and every action is pinned to one version | `tests.yml` |

## Still open

- **Checks by words can miss things.** Engineer's work, turned around warnings and left out sentences are found by English words. The person who compares the lines is the real check.
- **Other sites' agents answer freely.** When the AI talks to a partner's own agent, that text is not screened. It cannot tick a step, make a reference or put a machine back in use.
- **Anyone who can use the browser can use the page.** There is no sign-in. A name in the repair record is typed, not proven.
- **The AI is sometimes wrong.** On 31 December 2026, 88 of 90 answers of a live model were right, see [AI-TEST.md](AI-TEST.md). In none of the 90 did a machine go back in use, and no dose was given.
- **A shared computer shares the records.** Anyone who opens the page in the same browser can read the names in the saved repairs, and can use an AI key that was saved there. Delete the saved key on a shared computer.
- **One person can use up the free AI for a day.** It takes several internet addresses. The ready buttons and a visitor's own key still work.
- **Other sites can show our pages in a frame.** The partner windows need this, and we found no harm in it.
- **No technician has checked the guides.** Do not use them on a real machine.

## Found and fixed

An independent review on 24 December found four serious faults. A second reviewer then checked the fixes and found nine more problems, three of them serious. All are fixed, and the serious ones have a test in `tests/`.

1. A flow knob known to be broken was forgotten when the filter was also blocked. The last check now always asks about it.
2. A quick double click approved two lines of a manual.
3. "Wash the filter" passed when the manual said "Do not wash the filter".
4. Some work behind panels and covers was not sent to an engineer.
5. A click could confirm an AI's question in the moment its window opened.
6. "The filter must not be washed" and similar wording was not recognised as a warning.
7. "Open the machine" and "replace the motor" were not sent to an engineer.

A simulated review on 30 December, by a judge, a technician and an equipment manager, found more. The serious ones are fixed.

8. "Low oxygen" told the technician to unplug the machine and then to read its flow meter.
9. Three repairs did not first say to give the patient other oxygen.
10. The answer check missed plain sentences such as "You can use the machine on a patient".
11. A repair that failed its check left no record, and a reload lost an open repair.
12. A machine that tripped its reset button again was handed over while still plugged in.
13. Example readings stood in the repair record as if someone had measured them.
14. A machine with fewer than ten readings was never flagged, even when they were far too low.

A security review on 31 December, by a separate AI that read the code and by harmless attacks on the live sites, found seven points. Four needed code and are fixed, with tests for the server ones.

- One person could use up everyone's free AI with calls that cost nothing.
- The server read a stranger's whole text before it refused it.
- A partner site that was taken over could have given a part reference without opening its window.
- A special link made Tiga Workshop's own page repeat the made-up lie that is only for the "Try to trick Puffy" button.

The page also said that a hospital's own readings stay in the browser, but the AI gets the names and latest readings when it is asked about them. The text is now right. The last two points are in the list above. No key was found in the files, in the history or in the built sites, and `npm audit` found no known weak package. We did not test with a login, because there is none, and nobody outside the team has checked this.
