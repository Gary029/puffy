# Put the four sites online

The sites are on Firebase Hosting, in the Google Cloud project `puffy-repair`. The project has no billing account, so it cannot
cost money. If a free limit is reached, the site stops until the limit resets.

| Site | Address |
|---|---|
| Puffy | https://puffy-repair.web.app |
| Airwell Devices | https://airwell-parts.web.app |
| Melati Hospital | https://melati-hospital.web.app |
| Tiga Workshop | https://tiga-workshop.web.app |

The addresses are in [hosting.json](../hosting.json). The maker's address still has its old name, "airwell-parts".

## Publish a new version

You need Node 22 or newer, and `gcloud` signed in to the account that owns the project.

```
npm install
npm run test:hosting
npm run build:host
npm run deploy -- --dry-run
npm run deploy
```

If `gcloud` has more than one account, set `PUFFY_ACCOUNT` to the right email address first.

A brand new project can answer 403 for a few minutes while Google passes its permissions around. Wait, then run the deploy again.

## Check the live sites

In a copy of [the organisers' repository](https://github.com/cognizant-ai-labs/agentic-web), run this for each address:

```
node conformance/check_site.mjs https://puffy-repair.web.app/
```

To run our own browser stories on the live site, set `PUFFY_URL` to `https://puffy-repair.web.app/` and run `npm run test:browser`.

## Good to know

- Pushing to GitHub does not change the live sites. Only `npm run deploy` does.
- To undo a release, open Hosting in the Firebase console and choose an earlier one.
- The sites must stay online until 19 January 2027, 08:00 Jakarta time.
- Never put an AI key on the site. Visitors enter their own key, and it stays in their browser.

## The AI that comes with the page

A visitor needs no key when Puffy's own AI is on. The page sends each question to a small server, [server/worker.js](../server/worker.js),
which adds the key and passes it on to Claude. It runs on Google Cloud Run in its own project, `puffy-ai-server`, so the sites' project
stays without billing. [ai.json](../ai.json) turns it on for the hosted sites only: `npm run build:host` uses it, `npm start` does not.

1. In the Claude Console, make a key only for Puffy, in its own workspace with a low monthly spend limit.
2. Save the key in Secret Manager as `claude-key`, then deploy the `server/` folder to Cloud Run with at most one copy. Set `SITE` to the four site
   addresses with commas between them. Every address missing there is refused.
3. Put the server's address, ending in `/v1`, in `ai.json`, set `"on"` to `true`, then build and deploy the sites.

When an agent's text changes, run `npm run build && npm run agents` and deploy `server/` again before the sites. The server refuses instructions that are not in `server/agents.json`, and `npm test` fails when the list is old.

Try it on your own computer first: set `PUFFY_MODEL_KEY`, then `npm run test:ai -- --included`. It also says what the questions cost.

Limits, in `server/worker.js`: 120 AI calls a day for one visitor and 800 for everyone. One question is about 3 to 12 calls. The count starts
again when the server has slept. The server picks the model, limits the length of each answer, answers only our four sites and stops by itself after the judging. A person who writes their own
program can pretend to be the page, so the spend limit in step 1 is the real limit on cost.
