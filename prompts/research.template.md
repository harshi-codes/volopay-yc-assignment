# Research task: {{marketName}}

Market: {{description}}
Geography: {{geography}}
Industries in scope: {{industries}}
Funding stages in scope: {{stages}}
Announcement window: {{dateStart}} to {{dateEnd}}
Expansion signals to look for: {{expansionSignals}}
Finance roles to find: {{financeRoles}}
Target number of companies: {{minCompanies}} to {{maxCompanies}}

## What to do
1. Find companies that match the market and announced funding inside the window.
2. For each one, find a second independent article about the same funding round on a different website.
3. Find evidence of the expansion signal (stores, outlets, quick commerce, manufacturing) and its source URL.
4. Find the finance decision-maker ({{financeRoles}}). Distinguish founders from finance heads.
5. Write why this company is a potential Volopay customer, citing only facts from your sources.

## Verification rules (non-negotiable)
{{verificationRules}}
{{twoSourceRule}}

## Output
Return ONLY a CSV with these exact columns, one row per company:
{{columns}}

- funding_date: YYYY-MM-DD if the day is confirmed, otherwise YYYY-MM, otherwise leave blank.
- expansion_tags: any of stores; outlets; offline; quick-commerce; manufacturing (semicolon separated).
- market_fit: in, weak or off.
- finance_name: "NOT FOUND - verify on LinkedIn" unless a source names the person.
- Leave website, hq and linkedin_url blank unless you saw them in a source.

After the CSV, list the rows you are least sure about and why.
{{extraInstructions}}
