# How Puffy works

Four static sites on four origins. Puffy has seven agents: Puffy talks, the fault guide runs the repair, the parts
finder asks the partner sites, the manual reader drafts a guide from a PDF, the early watcher follows readings over
time, the record keeper knows past repairs and the safety checker looks for mistakes in Puffy's draft. Each has only its own tools.
The page also checks the finished answer itself, in plain code, in case the AI skips the safety checker. The partners have one agent each. All run on the organisers' toolkit in [`vendor/agentify`](../vendor/agentify) (copied unchanged; the build edits two lines in its own copy, see [NOTICE](../NOTICE),
Apache-2.0). `sites/sites.mjs` describes the sites and `scripts/build.mjs` writes them to `dist/`. The 3D is
Three.js with no downloaded models; a machine from a manual is put together from ready-made parts, not to scale.
PDFs are read with pdf.js.

## Who decides what

The AI explains. Plain code and people decide.

| Decision | Made by |
|---|---|
| What is wrong | Fixed rules in [rules.js](../sites/puffy/js/rules.js) |
| Whether a partner may supply the part | Puffy's own code. A workshop may never supply a part that touches the patient's air |
| What to check when the first repair does not help | The same rules. A finished repair is never suggested twice, and the hand-over lists what is ruled out |
| Whether a line drafted from a manual may be used | Code finds its quoted sentence on the page and its numbers in that sentence, and refuses a repair that turns a "do not" around. Then a technician compares it with the page. Work that Puffy recognises as electrical or inside the housing goes to an engineer, whatever the AI says. It recognises it by its words, so the person who compares the lines has to watch for it too |
| What a drafted guide leaves out | Code lists the warnings and steps on the manual pages the guide uses, plus "before any work" lines from every page. The technician adds each one or says it is not needed. It finds them by their words, in English, so it can miss some |
| Whether a machine can be tested | The technician says if a working test tool is at hand. Without one the repair can go on, but the machine stays out of use |
| Whether an offer or reference can be trusted | Puffy's own code checks every offer from a site's stock action before a person or the AI sees it, and passes on only the known fields. When the AI talks to another site's agent, that agent answers in its own words. A reference counts only if it came from the partner's own window |
| A repair step is done | A person. The browser asks before the agent can tick a step |
| The repair worked | The same fixed rules, on the values the technician measured. Without a passed check, the machine cannot go back in use |
| Explaining, answering, comparing offers | The AI agent |
