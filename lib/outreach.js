// Deterministic outreach drafting from verified fields. No model call, no invented facts.
// Every sentence is built from a field the user can inspect on the company page.

import { isMissing } from './audit.js';

export const DRAFT_KINDS = ['firstEmail', 'liConnect', 'liFollowup', 'followupEmail'];
export const LABELS = {
  firstEmail: 'First-touch email',
  liConnect: 'LinkedIn connection message',
  liFollowup: 'LinkedIn follow-up',
  followupEmail: 'Five-day follow-up email',
};

function firstName(c) {
  const n = String(c.contactName || (isMissing(c.financeName) ? '' : c.financeName)).trim();
  return n ? n.split(/\s+/)[0] : '[Name]';
}

function roundPhrase(c) {
  const round = isMissing(c.fundingRound) || /undisclosed|not confirmed/i.test(c.fundingRound) ? '' : c.fundingRound.replace(/\s*\(.*\)$/, '');
  const amt = isMissing(c.fundingAmount) ? '' : c.fundingAmount.replace(/^~/, '');
  const lead = isMissing(c.leadInvestor) ? '' : c.leadInvestor.replace(/\s*\(.*\)$/, '');
  let p;
  if (round && amt) p = `the ${amt} ${round}`;
  else if (round) p = `the ${round}`;
  else if (amt) p = `the ${amt} raise`;
  else p = 'the new funding';
  if (lead) p += ` led by ${lead}`;
  return p;
}

function shortRound(c) {
  const round = isMissing(c.fundingRound) || /undisclosed|not confirmed/i.test(c.fundingRound) ? '' : c.fundingRound.replace(/\s*\(.*\)$/, '');
  return round || 'new funding';
}

export function generateDrafts(c) {
  const warnings = [];
  if (c.audit && !c.audit.draftable) warnings.push('Funding trigger is not verified (or is outdated / off-market). Do not send until verified.');
  if (isMissing(c.contactName) && isMissing(c.financeName)) warnings.push('No verified finance contact. Find the right person on LinkedIn and replace [Name].');
  if (isMissing(c.expansionHighlight)) warnings.push('No sourced expansion detail; the draft only references the funding round.');

  const name = c.name;
  const hi = firstName(c);
  const hl = isMissing(c.expansionHighlight) ? '' : c.expansionHighlight.trim();
  const roundP = roundPhrase(c);
  const sentence2 = hl
    ? `With ${hl}, there will be a lot more everyday spend to keep track of.`
    : 'Rounds like this usually bring more vendors, hires and marketing spend at once.';

  const firstEmail =
`Subject: ${name} — keeping spend visible as you grow
Hi ${hi},

Congrats on ${roundP}. ${sentence2}

That usually means finance is approving spend across more people, vendors and locations at the same time. Volopay gives finance one place to set card limits and approvals and sync everything to the books.

Curious how your team handles this today. Worth 15 minutes?

[Your name]`;

  let liConnect = `Hi ${hi}, congrats on ${name}'s ${shortRound(c)}. I speak with finance teams at fast-growing consumer brands about spend control and would be glad to connect.`;
  if (liConnect.length > 300) liConnect = liConnect.slice(0, 297) + '...';

  const liFollowup =
`Thanks for connecting, ${hi}. ${hl ? `With ${hl}, ` : 'After a round like this, '}the question I hear most from finance teams is "who approved this spend, and for which store or campaign?" Do you approve centrally today, or by team? Happy to send a one-page checklist for the first 90 days after a raise, no call needed.`;

  const followupEmail =
`Subject: Re: ${name} — keeping spend visible as you grow
Hi ${hi},

Following up in case my note got buried. Since ${shortRound(c) === 'new funding' ? 'the funding' : 'the ' + shortRound(c)}, finance usually gets asked "who approved this?" more often, and it is easier to fix before month-end becomes a puzzle.

If useful, I can send a one-page checklist for the first 90 days after a raise. No call needed.

[Your name]`;

  return { drafts: { firstEmail, liConnect, liFollowup, followupEmail }, warnings };
}

// Labelled hypotheses, never presented as verified facts.
export function hypotheses(c) {
  const tags = c.expansionTags || [];
  const out = [];
  if (tags.some((t) => ['stores', 'outlets', 'offline', 'retail'].includes(t))) {
    out.push('Each new store or outlet adds local vendors and small recurring payments that are hard to track on shared bank cards.');
    out.push('Store-level spend needs approvals and cost-centre tagging so finance can see spend by location.');
  }
  if (tags.includes('quick-commerce')) out.push('Quick-commerce listings bring marketing and trade-spend payments across many platforms and agencies.');
  if (tags.includes('manufacturing')) out.push('New manufacturing capacity adds vendor payments and capex approvals.');
  out.push('A fresh round usually adds new hires and subscriptions faster than finance can set up spend controls.');
  return out;
}

export function strategy(c) {
  const a = c.audit || {};
  if (a.ready) return `Lead with the funding trigger${c.expansionHighlight ? ' and ' + c.expansionHighlight : ''}. Email ${c.contactName || c.financeName} first, then a LinkedIn connect. Follow up on day 5.`;
  if (a.draftable && a.financeStatus === 'Aggregator only') return 'Trigger is verified. A CFO name exists only on an aggregator profile: confirm it on LinkedIn, add the profile URL, then send.';
  if (a.draftable) return 'Trigger is verified but the finance owner is not. Find the CFO / finance head on LinkedIn first; meanwhile reach the founder only to ask for an intro to finance.';
  if (a.marketFit === 'off') return 'Outside the target market. Keep for reference, do not prioritise.';
  return 'Do not contact yet. Verify the funding trigger with a second independent source first.';
}
