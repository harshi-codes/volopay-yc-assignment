# Where Claude got it wrong (for the video)

1. **Invented-looking certainty on finance contacts.** First pass: nothing in sources named a CFO. Left blank instead of guessing. Only Boba Bhai's CFO (Kishore SM, per Inc42 people page) was later found.
2. **Date drift.** Searches returned Boldfit and Ace Blend with conflicting or missing dates. Kept as "month only" and flagged. Shree Anandhaas dates differ by two days across sources.
3. **Stale deal presented as recent.** Manam Chocolate looked like a current raise, but sources date it June 2026. Removed from the list.
4. **Wrong round size.** Theater was first reported as Rs 56.25 Cr (early Entrackr exclusive) and later as Rs 75 Cr. The later coverage is used and the conflict noted.
5. **Possible phantom deal (resolved).** A funding roundup listed Basil with a Rs 60 Cr Series A, but one follow-up search found only a Feb 2026 $2M pre-Series A. It was marked SINGLE SOURCE and held back. During the production audit a second search found Inc42 and BW Disrupt, both of which were fetched and confirm the round, so Basil is now Verified.
6. **Off-market row.** Fatehpuria Hygiene is a distribution business, not a consumer brand. Kept but flagged as weaker fit.

Rule that came out of this: every row needs a source URL and a verification_status; unverified rows never get a message.

## Production audit (2026-12-11)

7. **Wrong host on a source link.** The Boba Bhai funding source was recorded as an Inc42 URL. Fetching it returned 404. The page that carries the 250-300 outlets claim is on indianstartupnews.com. Fixed, and Inc42's own working article is now the funding source.
8. **Dates that were only "month".** Boldfit, Troovy, Ace Blend, Theater and others had month-level dates. Fetching the pages gave exact publication dates (for example Boldfit 2026-10-12, Troovy 2026-10-27).
9. **Founder article stored as a finance source.** Importing the original CSV put the founder-source link into the finance-source field for founder-only companies. Fixed: it now goes into a separate founder-source field.
10. **Headquarters guessed from a search summary.** GIVA, Troovy, Theater and Croffle HQs were only verified after reading the fetched pages. Basil's "Bengaluru" turned out to be the article author's location, so it stays blank.
11. **CFO name from an aggregator.** The tool now refuses to call a name "Identified" if it only appears on an aggregator profile.
12. **Taking a lead on trust.** Chowman's reported "39 additional outlets" appears in no source seen; the plan is 100 outlets by 2030. The Mumbai and Shark Tank assumptions were also wrong (Kolkata-based, no link found).
13. **An unsupported claim in a company record.** GIVA's record mentioned a Rs 90 Cr BlackSoil debt line that the cited page does not contain. Flagged as unconfirmed instead of left as fact.
14. **Wording that outran the sources.** A Boldfit draft said "heavy marketing spend"; the sources only mention marketing. Reworded.
15. **Press release treated as proof.** goSTOPS's Indore launch comes from a paid release I could not open. Marked as partly supported.
16. **LinkedIn notes over the length limit.** Three of five rewritten connection notes came out at 201-205 characters. A length check caught it before saving; all are now under 200.
17. **A claim marked unsupported that was supportable.** The GIVA BlackSoil debt was flagged because the cited page lacked it; another page supports it. Both the flag and the later fix are recorded in PRODUCTION_AUDIT.md.
