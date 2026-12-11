// Rule-based audit. Verification status is COMPUTED from evidence, never asserted by a model.

export const NOT_FOUND = 'NOT FOUND - verify on LinkedIn';

export function isUrl(u) {
  return typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u.trim());
}

export function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function isMissing(v) {
  const s = String(v ?? '').trim();
  return !s || /^not found/i.test(s) || /^unverified$/i.test(s) || /^unknown$/i.test(s);
}

// Returns {date, precision} or null. Accepts YYYY-MM-DD or YYYY-MM (mid-month is used for age checks).
export function parseDate(text) {
  const s = String(text ?? '');
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (!isNaN(d)) return { date: d, precision: 'day' };
  }
  m = s.match(/(\d{4})-(\d{2})(?!\d)/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, 15));
    if (!isNaN(d)) return { date: d, precision: 'month' };
  }
  return null;
}

export function isoDay(d) { return d.toISOString().slice(0, 10); }

const FINANCE_RE = /\b(cfo|chief financial|finance|financial|controller|accounts?|treasur|fp&a)\b/i;
export function isFinanceRole(role) { return FINANCE_RE.test(String(role || '')); }

export const COMPLETENESS_FIELDS = [
  ['name', 'Company name'], ['website', 'Website'], ['industry', 'Industry'], ['hq', 'Headquarters'],
  ['fundingRound', 'Funding round'], ['fundingAmount', 'Funding amount'], ['fundingDate', 'Funding date'],
  ['fundingSourceUrl', 'Funding source URL'], ['confirmationSourceUrl', 'Independent confirmation'],
  ['expansion', 'Expansion activity'], ['expansionSourceUrl', 'Expansion source URL'], ['founder', 'Founder'],
  ['financeName', 'CFO / finance head'], ['financeRole', 'Finance role'], ['linkedinUrl', 'LinkedIn URL'],
  ['verification', 'Verification status'], ['whyNow', 'Why now'], ['relevance', 'Volopay relevance'],
  ['channel', 'Outreach channel'],
];

export function auditCompany(c, config = {}, now = new Date()) {
  const flags = [];
  const add = (severity, code, msg) => flags.push({ severity, code, msg });

  // ---- Trigger verification (derived) ----
  const fundingUrlOk = isUrl(c.fundingSourceUrl);
  const confirmUrlOk = isUrl(c.confirmationSourceUrl);
  const independent = fundingUrlOk && confirmUrlOk && hostOf(c.fundingSourceUrl) !== hostOf(c.confirmationSourceUrl);
  const dt = parseDate(c.fundingDate);
  let triggerStatus;
  if (!fundingUrlOk) triggerStatus = 'Unverified';
  else if (!dt) triggerStatus = 'Unverified';
  else if (independent) triggerStatus = 'Verified';
  else triggerStatus = 'Single source';
  if (config.requireTwoSources === false && fundingUrlOk && dt) triggerStatus = 'Verified';

  if (!fundingUrlOk) add('high', 'no_source', 'Missing funding source URL.');
  if (fundingUrlOk && !confirmUrlOk) add('medium', 'single_source', 'Only one source for the funding claim; no independent confirmation.');
  if (fundingUrlOk && confirmUrlOk && !independent) add('medium', 'same_host', 'Both sources are on the same site, so they are not independent.');
  if (!dt) add('high', 'date_unverified', 'Funding date UNVERIFIED.');
  else if (dt.precision === 'month') add('low', 'date_month_only', 'Only the month of the announcement is confirmed, not the day.');

  // ---- Date range / staleness ----
  let ageDays = null;
  let outdated = false;
  if (dt) {
    ageDays = Math.round((now - dt.date) / 86400000);
    const start = parseDate(config.dateStart);
    if (start && dt.date < start.date) {
      outdated = true;
      add('high', 'outdated', `Funding announcement (${c.fundingDate}) is before the configured start date (${config.dateStart}).`);
    }
  }

  // ---- Finance decision-maker ----
  let financeStatus;
  const nameOk = !isMissing(c.financeName);
  if (!nameOk) {
    financeStatus = isMissing(c.founder) ? 'Not found' : 'Founder only';
    add('high', 'no_finance', financeStatus === 'Founder only'
      ? 'No CFO / finance head identified. Only a founder is known, and a founder is not treated as the CFO.'
      : 'No CFO / finance head identified.');
  } else if (!isFinanceRole(c.financeRole)) {
    financeStatus = 'Unconfirmed role';
    add('high', 'role_not_finance', 'A person is named but their role is not a finance role.');
  } else if (!isUrl(c.financeSourceUrl)) {
    financeStatus = 'Unsourced';
    add('high', 'finance_unsourced', 'Finance contact has no source URL.');
  } else {
    const aggregator = /inc42\.com\/company|tracxn|crunchbase|cbinsights|zoominfo|dealroom\.co\/companies/i.test(c.financeSourceUrl);
    if (aggregator && !isUrl(c.linkedinUrl)) {
      financeStatus = 'Aggregator only';
      add('medium', 'finance_aggregator', 'Finance contact comes only from a data-aggregator profile. Add the verified LinkedIn URL to confirm before outreach.');
    } else {
      financeStatus = 'Identified';
      if (isMissing(c.linkedinUrl)) add('low', 'no_linkedin', 'Finance contact found in a source; LinkedIn URL not recorded.');
    }
  }

  // ---- Market fit ----
  const fit = c.marketFit || (hasPhysicalExpansion(c) ? 'in' : 'weak');
  if (fit === 'off') add('high', 'off_market', 'Outside the chosen market (not a consumer brand expanding through stores/outlets/quick commerce).');
  else if (fit === 'weak') add('medium', 'weak_fit', 'Physical / quick-commerce expansion is not confirmed in the sources, so market fit is weak.');
  if (!isMissing(c.expansion) && !isUrl(c.expansionSourceUrl)) add('medium', 'no_expansion_source', 'Expansion claim has no source URL.');
  if (isMissing(c.website)) add('low', 'no_website', 'Website missing.');
  if (isMissing(c.hq)) add('low', 'no_hq', 'Headquarters missing.');

  // ---- Completeness ----
  const view = { ...c, verification: triggerStatus };
  const missing = [];
  let filled = 0;
  for (const [k, label] of COMPLETENESS_FIELDS) {
    if (!isMissing(view[k])) filled++; else missing.push(label);
  }
  const completeness = Math.round((filled / COMPLETENESS_FIELDS.length) * 100);

  // ---- Opportunity score (transparent) ----
  const breakdown = [];
  const pts = (label, v) => { breakdown.push({ label, points: v }); return v; };
  let score = 0;
  score += pts('Funding trigger', triggerStatus === 'Verified' ? 30 : triggerStatus === 'Single source' ? 10 : 0);
  score += pts('Finance decision-maker', financeStatus === 'Identified' ? 20 : financeStatus === 'Aggregator only' ? 10 : financeStatus === 'Founder only' ? 5 : 0);
  score += pts('Market fit', fit === 'in' ? 20 : fit === 'weak' ? 5 : 0);
  score += pts('Expansion sourced', isUrl(c.expansionSourceUrl) && !isMissing(c.expansion) ? 10 : 0);
  score += pts('Recency', ageDays == null ? 0 : ageDays <= 30 ? 10 : ageDays <= 60 ? 5 : 0);
  score += pts('Data completeness', Math.round(completeness / 10));
  if (outdated) score = Math.max(0, score - 10);

  const draftable = triggerStatus === 'Verified' && !outdated && fit !== 'off';
  const ready = draftable && financeStatus === 'Identified' && fit === 'in';

  return {
    triggerStatus, financeStatus, marketFit: fit, ageDays, outdated, flags, completeness, missing,
    score, breakdown, draftable, ready,
    needsVerification: triggerStatus !== 'Verified' || financeStatus !== 'Identified',
  };
}

export function hasPhysicalExpansion(c) {
  const tags = Array.isArray(c.expansionTags) ? c.expansionTags : [];
  return tags.some((t) => ['stores', 'outlets', 'offline', 'quick-commerce', 'retail'].includes(t));
}
