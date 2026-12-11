# Two-minute product walkthrough

Open the live app (https://volopay-yc-assignment.vercel.app) on **Dashboard**. Note: as of 2026-12-11 its password is switched off, so it is publicly readable and editable; do not describe it as secure. (Local run: `npm start`. Code: https://github.com/harshi-codes/volopay-yc-assignment)

## 0:00 – Dashboard (25s)
"This tracks two kinds of prospect: recently funded Indian consumer brands, and hospitality or food businesses that run many locations. Every number is computed from stored research, not typed in. Seven companies are qualified, seven are candidates, four are on a watchlist because they have no recent trigger. Five are priority targets. Zero are ready to send, because no finance contact is confirmed in the tool yet. I would rather show that honestly."

## 0:25 – A priority company: Boba Bhai (25s)
Open **Boba Bhai**.
- "Funding source plus a second source on a different site, both dated 19 November. That is what makes the trigger Verified."
- "The CFO name sits on an aggregator profile, so the tool says Aggregator only until a LinkedIn URL is added."
- Point to the **Hypothesis, not verified** label on pain points.

## 0:50 – The hospitality angle: goSTOPS (30s)
Open **goSTOPS**.
- "A hostel network with 30+ locations that just opened Indore. Each property has local vendors, repairs and supplies, which is exactly the spend a finance team struggles to see."
- "I am honest about the weak parts: the funding is from March 2025, so the tool flags it as outside the date window, and the Indore news is a press release I could not open myself."
- Then open **Company Discovery**, switch the list to **Candidate pool**: Chowman, Zostel, Treebo, Iceberg, Tossin, Scuzo. "I researched these but did not qualify them. Chowman claimed 39 more outlets, but I found no source for that number."

## 1:20 – Where Claude got it wrong (25s)
Show `MISTAKES_LOG.md`. "A source labelled Inc42 was a dead link. A CFO name came only from an aggregator. A reported '39 new outlets' appears in no source."
Show **Watchlist** (Theater, Fae Beauty, Snitch, Bonkers Corner): "Real funding, but no recent trigger, so they are parked, not deleted."

## 1:45 – Outreach and rerun (15s)
Open **Outreach**, pick a company: "Four messages per company: a LinkedIn note, a follow-up after they accept, a first email, and a day-5 follow-up. Each cites a development I opened and checked; the evidence is in the company notes. Nothing is sent." Scroll to the objection reply: "If they say they already use cards and Tally, Volopay sits beside the accounting software, not in place of it." Then **Research Engine**: "Change the market or date window, copy the prompt into Claude, import the CSV it returns."

## Before you demo
- Open every priority company's source links first. Some publisher pages block automated checks, so see them in your own browser.
- Do not claim a finance contact is verified until you have opened their profile.
