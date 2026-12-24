# Put the four sites online

We use Cloudflare Pages: four projects, all connected to this repository. Each project gets its own https
address, which Puffy's site and its three partner sites need. Four projects fit Cloudflare's limit of five per repository, and the free
plan allows 500 builds a month.

You need a Cloudflare account, and permission to connect it to the GitHub repository.

## 1. Create four Pages projects

In Cloudflare, open Workers & Pages, create a **Pages** project and connect it to `Gary029/puffy`. Do this four times:

| Project name | Build output directory |
|---|---|
| `puffy-repair` | `dist-host/puffy` |
| `airwell-parts` | `dist-host/maker` |
| `melati-hospital` | `dist-host/hospital` |
| `tiga-workshop` | `dist-host/workshop` |

These settings are the same for all four:

- Production branch: `main`
- Framework preset: none
- Build command: `npm run build:host`
- Root directory: leave empty

**The first build fails on purpose**, because the sites don't know each other's addresses yet.

## 2. Fill in the addresses

If a name is taken, Cloudflare adds a few random characters to it. So copy each address from its project page
instead of guessing. Put them in [hosting.json](../hosting.json), with no slash at the end:

```json
{
  "puffy": "https://puffy-repair.pages.dev",
  "maker": "https://airwell-parts.pages.dev",
  "hospital": "https://melati-hospital.pages.dev",
  "workshop": "https://tiga-workshop.pages.dev"
}
```

Run `npm run build:host` to check the file, then merge the change into `main`. All four projects build again.

## 3. Check the live sites

In a copy of [the organisers' repository](https://github.com/cognizant-ai-labs/agentic-web), run this once for
each address. Leave out `--local-site`:

```
node conformance/check_site.mjs https://puffy-repair.pages.dev/
```

Then do one full repair on a phone, including the request to Melati Hospital.

## Good to know

- Preview addresses, such as `abc123.puffy-repair.pages.dev`, can't request parts. The partner sites accept
  requests only from Puffy's main address.
- Every merge into `main` updates the live sites. Don't merge during judging unless something is broken.
- The sites must stay online until 19 January 2027, 08:00 Jakarta time.
- Never add an AI key to Cloudflare. Visitors enter their own key, and it must not reach our hosting.
- `npm run test:hosting` tests the hosting build on your computer. It uses our own copy of Cloudflare's rules,
  so step 3 is still needed.
