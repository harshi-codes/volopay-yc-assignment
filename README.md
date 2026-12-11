# Volopay Growth Intelligence

A research, verification and outreach-drafting tool for the Volopay Growth Intern Assignment. It never sends messages.

**Market:** Indian consumer brands (D2C and omnichannel) that just raised a round and are expanding through stores, outlets or quick commerce.
**Hypothesis:** as these brands expand, employee spend, marketing spend and vendor payments get harder for a small finance team to control. Volopay helps finance see and approve that spend.

## Links
- Live app: https://volopay-yc-assignment.vercel.app
- GitHub: https://github.com/harshi-codes/volopay-yc-assignment

**Access control: NOT verified as secure.** As of 2026-12-11 the live app is deployed with its password switched off (`PUBLIC_ACCESS=1`), so anyone with the link can read and edit it. Password protection exists in the code and was tested locally and in an earlier deployment, but it is not currently enforced in production and has not been re-verified. Do not treat the live app as secure until `PUBLIC_ACCESS` is removed in Vercel and a login prompt is confirmed.

Status: deployed on Vercel with an Upstash Redis database. See [PRODUCTION_AUDIT.md](PRODUCTION_AUDIT.md) for what was tested and what is still open.

## Local setup

Requires Node 20+ (tested on Node 23). No dependencies to install.

```bash
cd varun
npm start        # http://localhost:3000
npm test         # 30 automated tests
```

Locally, data lives in `data/db.json`, created on first run from `data/targets.csv` and `OUTREACH.md`. No password is needed locally unless you set `APP_PASSWORD`.

## What is in the app

| Page | What works |
|---|---|
| Dashboard | Counts, status chart, completeness, top opportunities, activity, all computed from stored data |
| Company Discovery | Search; filters for industry, stage, expansion, verification, market fit and date range; add company; CSV export |
| Company page | Funding, expansion, sources, decision-maker, why-now, labelled hypotheses, audit flags, score breakdown, editing |
| Outreach | First email, LinkedIn connect note, LinkedIn follow-up, day-5 follow-up: generate, edit, copy, save |
| Lead Tracker | Inline editing, status changes, filters, sorting, CSV export |
| Research Engine | Configure market, stages and date window; generates the research prompt; imports a research CSV |

## How verification works

Status is computed from evidence, never typed in:

- **Verified funding trigger** = a source URL, a second source on a different website, and a valid date.
- **Single source** = one source only. **Unverified** = no source or no valid date.
- **Finance contact "Identified"** = a name, a finance role and a source URL. A founder is never counted as the CFO. A name that appears only on a data-aggregator profile (Inc42 company pages, Tracxn, Crunchbase and similar) is "Aggregator only" until you add a verified LinkedIn URL.
- Funding before the configured start date is flagged "outside date range".
- Unknowns stay visible as `NOT FOUND - verify on LinkedIn` or `UNVERIFIED`.
- "Ready for outreach" = verified trigger + identified finance contact + good market fit + inside the date window. "Ready to draft" only needs a verified, in-window, in-market trigger.

Pain points and relevance text are shown as hypotheses unless you write your own.

## Production architecture

```
Browser ──HTTPS──▶ Vercel function api/index.js ──▶ server.js handler ──▶ lib/store.js ──▶ storage adapter
                    (all paths rewritten here,                                         ├─ FileStorage    data/db.json (local)
                     so the password covers UI + API)                                  └─ UpstashStorage Redis over HTTPS (production)
```

- **One handler, two hosts.** `npm start` and Vercel both run the same `handle()` in `lib/http.js`.
- **Storage adapters** (`lib/storage.js`). The whole database is one JSON document. Writes are compare-and-set (a Redis `EVAL`), and the server retries if another request changed the data first, so concurrent edits are not silently lost.
- **Credentials stay server-side.** The database URL and token are read from environment variables only. They are never sent to the browser or stored in the document. Provider error text is never echoed.
- **Fail closed.** On a hosted deployment the app refuses to start without a persistent database, and refuses every request until `APP_PASSWORD` is set. Local-file storage is not allowed on Vercel because its disk is temporary.
- **Auth.** One shared password via HTTP Basic (any username). All paths, including the UI, require it. Only `/api/health` is open and reveals nothing but liveness.
- **Input validation** (`lib/validate.js`). Strict on API writes (bad input is rejected with a message). Lenient on CSV import (bad values are dropped and reported). Length caps, http(s)-only URLs, real calendar dates, fixed status lists, 500 companies max, 200 CSV rows per import, 2 MB request body.
- **Browser protections.** Content-Security-Policy (no inline scripts), `X-Frame-Options: DENY`, cross-origin and cross-site writes refused, spreadsheet-formula guard on CSV export.
- **Disabled in production:** saving the prompt to disk (use the download button) and `POST /api/reset` (unless `ALLOW_RESET=1`).

## Database configuration

The app uses **Upstash Redis** (REST API, no driver needed). It can be created from the Vercel Marketplace or directly at upstash.com.

Cost: Upstash lists a free tier (about 500K commands a month, 250 MB; confirm on [their billing page](https://upstash.com/docs/redis/overall/billing)) and pay-as-you-go beyond it. This app uses a handful of commands per page action, so a single user stays far inside the free tier. **Creating the account and database is yours to approve; nothing has been created.**

Vercel Hobby is free but limited to non-commercial personal use per [Vercel's fair-use guidelines](https://vercel.com/docs/limits/fair-use-guidelines). Pro is a paid plan. Confirm which applies before deploying.

## Environment variables

| Name | Required | Purpose |
|---|---|---|
| `APP_PASSWORD` | Production | Shared password for the whole app. Use a long random value |
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Production | Database credentials. `KV_REST_API_URL` / `KV_REST_API_TOKEN` (set by the Vercel integration) also work |
| `PORT`, `HOST` | No | Local server address (default `127.0.0.1:3000`) |
| `VOLO_DB` | No | Local database file path |
| `DB_KEY` | No | Redis key name (default `volopay-growth:db`) |
| `STORAGE` | No | Force `file` or `upstash` |
| `PUBLIC_ACCESS` | No | Set to `1` to turn the password off. Anyone with the URL can then read, edit and delete data |
| `ALLOW_RESET` | No | Temporarily allow `POST /api/reset` in production |
| `VOLO_NOW` | No | Pin the date (`YYYY-MM-DD`) for tests and demos |

See `.env.example`. Never commit real values.

## Deployment steps (not yet done)

1. Decide on the cost questions above and confirm.
2. Create an Upstash Redis database (free plan) and copy its REST URL and token.
3. Push this folder to a Git repository, or use the Vercel CLI from the folder.
4. In Vercel, import the project with Framework Preset "Other", no build command, no output directory.
5. Add `APP_PASSWORD`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` as environment variables (Production).
6. Deploy. Open `/api/health` (should say `"storage":"upstash"`), then the home page and sign in.
7. On the first request the database is seeded from `data/targets.csv` and `OUTREACH.md`. Check Dashboard shows 12 companies (this is the original seed; the live site has since been revised, see HOSPITALITY_RESEARCH.md).
8. Before sharing the link: make a change, reload, and confirm it persisted.

Rehearse production mode offline with no accounts:

```bash
node test/helpers/run-mock-upstash.js              # prints a URL; leave it running
NODE_ENV=production APP_PASSWORD=<choose-a-password> UPSTASH_REDIS_REST_URL=<url> UPSTASH_REDIS_REST_TOKEN=<token> node lib/http.js
```

## Rerun the research next month (no code edits)

1. **Research Engine → Configure:** change the market, stages and announcement window. Save. (The window also drives the "outside date range" audit.)
2. **Research prompt:** copy it, or download it as a `.md` file.
3. Run it in Claude with web search (for example `claude` in a terminal, then paste). Save the CSV it returns.
4. **Import results:** paste or upload the CSV. New companies land as "Needs verification". Existing ones keep their values; only blanks are filled and differences are noted.
5. Open each source link yourself, fix mistakes on the company page, find finance contacts on LinkedIn, then draft outreach.
6. **Lead Tracker → Export CSV** to take the list elsewhere.

Template: `prompts/research.template.md`. The original prompt is kept in `prompts/research.md`.

## Add a company manually

Discovery → **Add company**. Only the name is required. To reach "Verified", give a funding source URL and a confirmation URL from a different website, and a date as `YYYY-MM-DD` or `YYYY-MM`.

## Known limitations

- **Not tested on real Vercel or real Upstash.** Production mode was tested locally against a mock of the Upstash REST API (including auth, persistence across restarts, outages and concurrent writes).
- **No live research inside the app.** It would need a paid search or model API; that was not added without approval. The prompt → Claude → import loop is the fallback.
- Drafts are templates from verified fields, not model-written text.
- Only one shared password, no per-user accounts, no brute-force lockout. Use a long password; Vercel's firewall can add rate limiting.
- One JSON document in one Redis key. Fine for one user and about 500 companies, not for a team.
- The date window is fixed when the database is first created; change it in Research Engine.
- Research gaps: no finance contact is confirmed for any company; websites are blank for eight of twelve (only four were confirmed by fetching the page); month-only or approximate figures are labelled as such. Details in PRODUCTION_AUDIT.md.
- Not tested on real phones or screen readers.
- Data backups: local migrations keep `data/db.backup-v*.json`. Hosted data has no backup beyond what your Redis plan provides; use the CSV export.

## Files

`PLAN.md` (Task 1), `data/targets.csv` (Task 2 research, audited; the pre-audit copy is `data/targets.original.csv`), `OUTREACH.md` (Task 3), `VIDEO_SCRIPT.md`, `DEMO_GUIDE.md`, `MISTAKES_LOG.md`, `PRODUCTION_AUDIT.md`.

## Current state (2026-12-11)
- Live data differs from the repo seed: 9 qualified companies, 5 candidates and 4 watchlist. Five priority targets: Boba Bhai, GIVA, Boldfit, Troovy, goSTOPS. Backups of the live data are in `data/backups/`.
- Outreach: each priority company has four drafts (LinkedIn note under 200 characters, LinkedIn follow-up, first email, day-5 follow-up). `OUTREACH.md` mirrors what is saved in the app, and the seed reads it. Nothing is sent by the tool.
- `PUBLIC_ACCESS=1` turns the password off. Remove that Vercel variable and redeploy to enforce `APP_PASSWORD`.
- Contacts are partially verified: see the company notes in the app and `OUTREACH.md`.

## Re-running the research and outreach build

1. **Start the app** (`npm start`) or open the live app. Go to **Research Engine**.
2. **Set the market, stages and date window**, then copy the generated research prompt. The prompt template is `prompts/research.template.md`; a saved example output is `prompts/research.md`. Its key rules: every row needs a source URL and date, a second source on a different website for "verified", never invent a finance person (write "NOT FOUND - verify on LinkedIn"), and a founder is not a CFO.
3. **Paste the prompt into Claude** (with web search on) and ask for the CSV format shown in `data/targets.csv`.
4. **Import the CSV** in Company Discovery (Import research). Existing records are merged, not overwritten.
5. **Verify by hand:** open every source link, check the date and the claim, and confirm each finance contact on LinkedIn before using a name. The app labels partially verified contacts as such.
6. **Draft outreach** from the Outreach page (Generate), then edit. Each draft may only use facts on the company page. The tool never sends anything.
7. **Track** status in the Lead Tracker. Setting a lead to "Contacted" adds a day-5 follow-up date.

### Prompts and tools used to build this
- The research prompt above (`prompts/`) and the draft templates in `lib/outreach.js`.
- Claude Code in the Claude desktop app wrote the app and ran the checks. Web research for each company's recent public communication was delegated to Claude research subagents (web search and page fetch), and key claims were re-checked by fetching the pages and searching for the exact phrases. No separate Claude "skills" were invoked.
- Page claims that could not be opened (for example sites behind a browser check, and LinkedIn profiles) are recorded as not verified in the company notes and in `PRODUCTION_AUDIT.md`.

## Honest status of the research
Contacts were supplied from public research and are mostly **partially verified**: LinkedIn profiles were not opened by the build tooling. Two named finance contacts (Boldfit, goSTOPS) were not found on any accessible page, so their drafts keep `[Name]`. See `OUTREACH.md` and the company notes for details. No outreach has been sent.
