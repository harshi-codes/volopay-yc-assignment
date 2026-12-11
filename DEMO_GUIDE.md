# Two-minute product walkthrough

Start with `npm start` and the app open on **Dashboard**. Reset to a clean state first if you edited things: `curl -X POST localhost:3000/api/reset -H 'Content-Type: application/json' -d '{"confirm":"RESET"}'`.

## 0:00 – Dashboard (20s)
"This tracks Indian consumer brands that just raised a round and are opening stores. Every number is computed from the research, not typed in. Twelve companies, all with two independent sources for the funding, but none has a confirmed finance contact yet. Nine are ready to draft, zero are ready to send. I'd rather show that honestly than inflate it."

## 0:20 – Company page: Boba Bhai (30s)
Click **Boba Bhai** in Top opportunities.
- "Funding source plus an independent second source on a different website. That is what makes it Verified."
- "The only CFO name I found, Kishore SM, is on a data-aggregator page, so the audit says Aggregator only. If I verify his LinkedIn profile and paste the URL, the status becomes Identified and the company becomes Ready." (Only do this live with a profile you have really checked.)
- Point to the **Hypothesis, not verified** label on pain points.

## 0:50 – Where Claude got it wrong (30s)
Go to **Company Discovery**, open **Basil**.
- "Basil first looked like a single-source rumour. A second search found Inc42 and BW Disrupt, both dated or confirming the round, so it is now Verified. Before that, the tool blocked it from outreach, which is what I want from it."
- Show **Theater**: "Outside the date range, flagged." Show **Fatehpuria**: "Off-market, kept visible."
- Show a founder-only company (**Boldfit**): "A founder is never counted as the CFO."

## 1:20 – Outreach (25s)
Open **Outreach → Boba Bhai**. Show the four drafts. "Built only from fields on the company page: round, investor, 250–300 outlets. Placeholders stay until a finance contact is verified. Nothing is sent." Switch to **GIVA** to show a warning when the contact is missing.

## 1:45 – Rerun next month (15s)
Open **Research Engine**. "Change the date window or stages, copy the generated prompt into Claude, import the CSV it returns. New rows land as Needs verification. No code changes."

## Likely follow-up change (15-minute task with Claude)
Practice one, for example: add a new filter, add a new draft type, or change the score weights in `lib/audit.js`. Run `npm test` after.

## Questions to be ready for
- *Why is only one lead “ready”?* Because only one has a sourced finance contact.
- *Why no live research?* It needs a paid API key I was not asked to add. The import workflow is the honest fallback.
- *How do you know a date is right?* Two independent sources and a confirmed date, else it stays Unverified.
