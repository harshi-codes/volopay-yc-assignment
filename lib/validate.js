// Server-side input validation. Strict for API writes (reject), lenient for CSV import (drop + warn).
import { isUrl, parseDate, isoDay } from './audit.js';

export const OUTREACH_STATUSES = ['Not started', 'Drafted', 'Contacted', 'Follow-up due', 'Replied', 'Meeting booked', 'Not a fit'];
export const RESEARCH_STATUSES = ['Not started', 'In research', 'Needs verification', 'Verified', 'Candidate pool', 'Watchlist', 'Excluded'];
export const MAX_COMPANIES = 500;

const SHORT = 200;
const URL_MAX = 600;
const LONG = 4000;
const SHORT_FIELDS = ['name', 'industry', 'hq', 'fundingRound', 'fundingAmount', 'leadInvestor', 'expansionHighlight', 'founder', 'financeName',
  'financeRole', 'targetRole', 'channel', 'contactName', 'contactDesignation'];
const URL_FIELDS = ['website', 'fundingSourceUrl', 'confirmationSourceUrl', 'expansionSourceUrl', 'financeSourceUrl', 'founderSourceUrl', 'linkedinUrl'];
const LONG_FIELDS = ['expansion', 'whyNow', 'relevance', 'painPoints', 'strategy', 'fundingHistory', 'notes'];
const TAG_RE = /^[a-z0-9][a-z0-9 -]{0,30}$/;

export function validIsoDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const p = parseDate(s);
  return !!p && isoDay(p.date) === s;
}
export function validFundingDate(s) {
  if (/^\d{4}-\d{2}$/.test(s)) return +s.slice(5) >= 1 && +s.slice(5) <= 12;
  return validIsoDay(s);
}

// Returns { clean, errors, warnings }. In strict mode a bad value is an error; otherwise it is dropped with a warning.
export function validateCompanyInput(body, { strict = true } = {}) {
  const clean = {}; const errors = []; const warnings = [];
  const bad = (field, msg) => (strict ? errors.push(`${field}: ${msg}`) : warnings.push(`${field} dropped: ${msg}`));
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { clean, errors: ['Body must be a JSON object'], warnings };

  const take = (k, max) => {
    if (!(k in body)) return undefined;
    const v = body[k];
    if (v == null) return '';
    if (typeof v !== 'string') { bad(k, 'must be text'); return undefined; }
    const t = v.trim();
    if (t.length > max) { bad(k, `too long (max ${max} characters)`); return undefined; }
    return t;
  };
  for (const k of SHORT_FIELDS) { const v = take(k, SHORT); if (v !== undefined) clean[k] = v; }
  for (const k of LONG_FIELDS) { const v = take(k, LONG); if (v !== undefined) clean[k] = v; }
  for (const k of URL_FIELDS) {
    const v = take(k, URL_MAX);
    if (v === undefined) continue;
    if (v && !isUrl(v)) { bad(k, 'must be a full http(s) URL'); continue; }
    clean[k] = v;
  }
  const fd = take('fundingDate', 30);
  if (fd !== undefined) { if (fd && !validFundingDate(fd)) bad('fundingDate', 'use YYYY-MM-DD or YYYY-MM'); else clean.fundingDate = fd; }
  for (const k of ['lastContacted', 'followUpDate']) {
    const v = take(k, 20);
    if (v !== undefined) { if (v && !validIsoDay(v)) bad(k, 'use YYYY-MM-DD'); else clean[k] = v; }
  }
  if ('priority' in body) {
    if ([true, false, 'true', 'false'].includes(body.priority)) clean.priority = body.priority === true || body.priority === 'true'; else bad('priority', 'must be true or false');
  }
  if ('marketFit' in body) {
    if (['', 'in', 'weak', 'off'].includes(body.marketFit)) clean.marketFit = body.marketFit; else bad('marketFit', 'must be in, weak or off');
  }
  if ('outreachStatus' in body) {
    if (OUTREACH_STATUSES.includes(body.outreachStatus)) clean.outreachStatus = body.outreachStatus; else bad('outreachStatus', 'unknown status');
  }
  if ('researchStatus' in body) {
    if (RESEARCH_STATUSES.includes(body.researchStatus)) clean.researchStatus = body.researchStatus; else bad('researchStatus', 'unknown status');
  }
  if ('expansionTags' in body) {
    const raw = Array.isArray(body.expansionTags) ? body.expansionTags : String(body.expansionTags || '').split(/[,;]/);
    const tags = raw.map((t) => String(t).trim().toLowerCase()).filter(Boolean);
    if (tags.length > 12 || tags.some((t) => !TAG_RE.test(t))) bad('expansionTags', 'up to 12 short tags (letters, numbers, spaces, hyphens)');
    else clean.expansionTags = [...new Set(tags)];
  }
  if ('drafts' in body) {
    if (body.drafts && typeof body.drafts === 'object' && !Array.isArray(body.drafts)) {
      clean.drafts = {};
      for (const k of ['firstEmail', 'liConnect', 'liFollowup', 'followupEmail']) {
        if (typeof body.drafts[k] === 'string') {
          if (body.drafts[k].length > 8000) bad(`drafts.${k}`, 'too long (max 8000 characters)'); else clean.drafts[k] = body.drafts[k];
        }
      }
    } else bad('drafts', 'must be an object');
  }
  return { clean, errors, warnings };
}
