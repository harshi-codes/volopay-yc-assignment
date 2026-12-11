# Production audit (2026-12-11)

## Current access status (2026-12-11)
The live app is currently deployed with password protection switched off (`PUBLIC_ACCESS=1`). Access control is therefore not verified as enforced in production. Everything below about password checks describes tests of the code, not the current live setting.

Scope: research quality, application behaviour, production architecture for Vercel, tests, docs. Nothing was deployed. No accounts or paid services were created.

## 1. Research audit

All 29 source URLs were fetched and their titles, publish dates and claims read. 27 matched; one was a 404 (fixed); one (a Hindi YourStory page) blocked automated fetching and is used only as a founder source.

| Company | Trigger (verified date) | Two independent hosts | Market fit | Finance contact | Notes |
|---|---|---|---|---|---|
| Boba Bhai | Series B $18M, 2026-11-19 | Yes | In | Aggregator only (Kishore SM, CFO) | Funding link was wrongly labelled Inc42 (404). Fixed |
| Shree Anandhaas | Series B Rs 110 Cr, 2026-11-17 | Yes | Weak | Not found | Sources describe the existing chain, no expansion plan |
| GIVA | 2026-11-03 | Yes | In | Not found | Website not confirmed |
| Fatehpuria Hygiene | 2026-11-18 | Yes | Off | Not found | Supply-chain company, not a consumer brand. Excluded; replace |
| Boldfit | 2026-10-12 | Yes | In | Founder only | |
| Troovy | 2026-10-27 | Yes | In | Founder only | |
| Ace Blend | 2026-10-29 | Yes | Weak | Founder only | Funds are for clinical trials |
| Theater | 2026-09-10 | Yes | In | Not found | Outside the 60-day window (flagged, kept) |
| The Croffle Guys | 2026-11-03 | Yes (3 sources) | In | Not found | Added a second and third source |
| Basil | 2026-12-09 | Yes | In | Not found | Earlier "single source" claim was corrected by a second search |
| Henfruit | 2026-11-18 | Yes | Weak | Not found | New. Distribution-led, no own stores |
| Comet | 2026-09-04 | Yes | In | Not found | New. Outside the window (flagged, kept) |

Result: 12 companies; 9 are in-window, verified and in-market enough to draft; 2 are outside the window; 1 is off-market. **Zero have a confirmed finance decision-maker**, so zero are "ready for outreach". Recommended: replace Fatehpuria, and look for stronger in-market alternatives to the weak-fit rows. Candidates I checked and rejected as stale or single-source: Zouk, Blue Tokai, Hunger Inc, Manam.

Not verified: HQ and website for several companies (left blank, not guessed); round sizes are as reported by the cited outlets, not checked against filings.

## 2. Application audit

Tested in a real browser against the running app: every page; all 12 company pages; every filter (verification, fit, stage, expansion, date range, search, clear); editing with invalid and valid input; status change setting a day-5 follow-up; tracker sort/filter/empty state; draft generation and saving; research page; reload persistence; and the same flows in production mode. No console errors.

Fixed:
- Wrong/404 source link, founder article stored as the finance source, month-only dates, unverified HQs/websites (see MISTAKES_LOG.md).
- A name found only on an aggregator profile was counted as an identified finance contact. Now "Aggregator only".
- No server-side validation: any URL scheme, date, status or length was accepted. Added `lib/validate.js`.
- Duplicate company names were allowed; blank finance names were not normalised.
- CSV import could overwrite research, had no row cap and silently dropped bad values. Now fills blanks only, caps at 200 rows, reports dropped values.
- Inline `onclick` would break under the Content-Security-Policy; removed.
- Prompt "save to file" cannot work on Vercel; replaced with a download.
- Dashboard text and demo materials claimed Boba Bhai was ready; updated.

## 3. Production architecture

Storage adapter with compare-and-set (local file or Upstash Redis REST), password auth on every route, fail-closed config, CSP and other headers, generic 503 on database errors, reset and file-write endpoints disabled when hosted. `api/index.js` plus `vercel.json` route everything to the same handler used locally. Details in README.md.

## 4. Tests

`npm test`: 26 tests, 26 passing (API workflows, validation, audit rules, CSV, storage contract, production mode through the `api/index.js` handler against a mock Upstash server: auth, seeding, persistence across a cold start, concurrent writers, outage handling, secret leakage, misconfiguration). Mutation check: replacing the compare-and-set with a plain write makes the concurrency test fail, so it does detect lost updates.

Production build tested locally with `NODE_ENV=production`, a mock Upstash, and a password: 401 without it, 200 with it, data survived a server restart, and startup without a database exits with an error. A browser pass in that mode worked.

## 5. What was NOT tested / remains open

1. **Real Vercel runtime and real Upstash were never exercised.** Only a mock of the Upstash REST protocol. The `includeFiles` glob in `vercel.json` is untested on Vercel; first deploy must confirm the home page loads and `/api/health` reports `upstash`.
2. **Needs your approval before any deploy:** creating an Upstash database (free tier exists; paid beyond it) and the Vercel plan. Vercel Hobby is non-commercial only per its fair-use terms.
3. **You must set `APP_PASSWORD`** (long, random). No lockout or rate limiting.
4. **Finance contacts:** none confirmed. Verify on LinkedIn and add URLs; the tool then promotes them.
5. **Research gaps:** eight websites blank; Fatehpuria should be replaced; three weak-fit rows; two outside the window.
6. Single-user design (one JSON document); no backups of hosted data beyond your Redis plan.
7. Not tested on phones or with screen readers. Live in-app research was not built (needs a paid API).

## Update 2026-12-11 (after the audit)
The live data was revised after this audit (4 weak companies removed, Snitch, Bonkers Corner, Fae Beauty and goSTOPS added, 6 hospitality candidates in a pool). The table above describes the audited seed data. See HOSPITALITY_RESEARCH.md for the current strategy, and `data/backups/` for the pre-revision snapshot. The seed files (`data/targets.csv`, tests) still reflect the original 12 and have not been synced to the live site.

## Source audit of the five priority companies (2026-12-11)
Every source URL was fetched with a script (page text, publication metadata and key phrases checked). Result per company:

| Company | Trigger and date | Result |
|---|---|---|
| Boba Bhai | $18M Series B led by Left Lane, 2026-11-19 | Inc42 (dated 2026-11-19) and Indian Startup News (2026-11-19, 250-300 outlets in 12 months) support the draft. YourStory confirmation URL showed a browser challenge, so it is **not re-verified**. CFO name comes from an aggregator page |
| GIVA | ~Rs 975 Cr led by Multiples, 2026-11-03 | Inc42 supports the round, 160 stores in FY27 and manufacturing. YourStory **not re-verified** (blocked). The "Rs 90 Cr BlackSoil debt" line is **not in the cited page**: flagged unconfirmed |
| Boldfit | ~$42M Series B led by Bharat Value Fund, 2026-10-12 | Dealroom and Inc42 (both 2026-10-12) support round and retail expansion. The YourStory funding URL **not re-verified** (blocked). Draft wording "heavy marketing spend" was softened |
| Troovy | Rs 100 Cr Series B led by Fireside, 2026-10-27 | Entrepreneur India and Inc42 (both 2026-10-27) support the round, offline expansion, manufacturing and quick commerce. YourStory **not re-verified** (blocked) |
| goSTOPS | Series A Rs 35 Cr led by Blume, 2025-03-11 | Entrepreneur India (2025-03-11) confirms; Skift page is dated 2025-03-18. **Stale** (outside date window). Indore launch rests on a ThePrint paid release (2026-12-03) that I could not open; the official homepage lists an Indore hostel but gives no date, so "opened in Indore" is only partly supported |

Contacts supplied by the user as publicly verified and entered without a source URL: Aditya Todi (GIVA CFO; Parag Garg VP Finance as alternate), Pushpinder Kaur (Troovy, exact title unverified), Nikhil Agarwal (goSTOPS AVP Finance), Kishore SM (Boba Bhai CFO; Inc42 profile lists CFO). The app shows these as "Unsourced" or "Aggregator only" until a LinkedIn or other source URL is added. Boldfit's contact Oliver Kaye is COO, recorded as an operations contact; Boldfit's finance owner is unverified.

Status changes: Theater, Fae Beauty, Snitch, Bonkers Corner moved to Watchlist (no recent trigger). Comet moved to Candidate pool: a Pacific Mall (Jaipur) store opening on 2026-11-17 is confirmed by Indian Retailer (2026-11-17) and D2C Insider (2026-11-18); the two are not fully independent.

Qualified list is now 7 companies, below the 10-15 target. Final live data backup: `data/backups/prod-2026-12-11-final-after-audit.json`. The repo seed has not been synced.

### Correction (2026-12-11, outreach rewrite)
The GIVA "Rs 90 Cr BlackSoil debt" line was flagged earlier because the cited Inc42 page does not contain it. A different page (Indian Startup News, 2026-11-28) does, and I confirmed it there, so the claim is now sourced to that page. goSTOPS's Indore launch (2026-12-03) and Fraz launch (2026-11-25) were confirmed on WebIndia123 copies of the press releases; both are paid releases. Vinay Rotti (Boldfit) and Nikhil Agarwal (goSTOPS) were not found on any accessible page, so their drafts use [Name].
