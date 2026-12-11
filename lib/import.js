// Turns CSV rows (legacy targets.csv format or canonical export format) into company records.
import { parseCsvObjects } from './csv.js';
import { NOT_FOUND, isMissing, isFinanceRole } from './audit.js';

export const CANONICAL_HEADERS = [
  'company', 'website', 'industry', 'hq', 'funding_round', 'funding_amount', 'funding_date', 'funding_source_url',
  'confirmation_source_url', 'lead_investor', 'expansion', 'expansion_highlight', 'expansion_tags', 'expansion_source_url',
  'market_fit', 'founder', 'founder_source_url', 'finance_name', 'finance_role', 'finance_source_url', 'linkedin_url', 'why_now', 'relevance', 'channel', 'notes',
];

export function slug(s) {
  return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function parseRound(text) {
  const t = String(text || '');
  let m = t.match(/\b(pre-?series [a-c]|series [a-c]\d?|seed)\b/i);
  if (m) return m[1].replace(/\b\w/g, (x) => x.toUpperCase()).replace(/Pre-?series/i, 'Pre-Series');
  if (/(first|maiden) equity/i.test(t)) return 'First equity round';
  return 'Undisclosed (round type not confirmed)';
}

function parseNamedPerson(named, targetRole) {
  const s = String(named || '').trim();
  if (!s || /^not found/i.test(s)) return { founder: '', financeName: NOT_FOUND, financeRole: '' };
  const paren = s.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  const base = paren ? paren[1].trim() : s;
  const inner = paren ? paren[2] : '';
  if (/founder/i.test(inner) || /founder/i.test(s)) return { founder: base, financeName: NOT_FOUND, financeRole: '' };
  if (isFinanceRole(inner)) return { founder: '', financeName: base, financeRole: inner.trim() };
  return { founder: '', financeName: base, financeRole: isFinanceRole(targetRole) ? '' : targetRole };
}

export function fromLegacy(r) {
  const p = parseNamedPerson(r.named_person, r.finance_person_role);
  return {
    name: r.company,
    industry: r.category,
    fundingRound: parseRound(r.what_happened),
    fundingAmount: r.round_size,
    fundingDate: r.trigger_date,
    fundingSourceUrl: r.source_url,
    leadInvestor: r.lead_investor,
    expansion: r.what_happened,
    targetRole: r.finance_person_role,
    founder: p.founder,
    financeName: p.financeName,
    financeRole: p.financeRole,
    // The source column documents whoever is named: it is a finance source only if that person is finance.
    financeSourceUrl: p.financeName && p.financeName !== NOT_FOUND ? r.named_person_source : '',
    founderSourceUrl: p.founder ? r.named_person_source : '',
    whyNow: r.why_now,
    notes: r.verification_status ? `Source CSV note: ${r.verification_status}` : '',
  };
}

export function fromCanonical(r) {
  return {
    name: r.company, website: r.website, industry: r.industry, hq: r.hq,
    fundingRound: r.funding_round, fundingAmount: r.funding_amount, fundingDate: r.funding_date,
    fundingSourceUrl: r.funding_source_url, confirmationSourceUrl: r.confirmation_source_url,
    leadInvestor: r.lead_investor, expansion: r.expansion, expansionHighlight: r.expansion_highlight,
    expansionTags: String(r.expansion_tags || '').split(/[;|]/).map((x) => x.trim()).filter(Boolean),
    expansionSourceUrl: r.expansion_source_url, marketFit: ['in', 'weak', 'off'].includes(r.market_fit) ? r.market_fit : '',
    founder: r.founder, financeName: isMissing(r.finance_name) ? NOT_FOUND : r.finance_name,
    financeRole: r.finance_role, financeSourceUrl: r.finance_source_url, founderSourceUrl: r.founder_source_url, linkedinUrl: r.linkedin_url,
    whyNow: r.why_now, relevance: r.relevance, channel: r.channel, notes: r.notes,
  };
}

export const MAX_IMPORT_ROWS = 200;

function normaliseHeaders(text) {
  const nl = String(text || '').indexOf('\n');
  const first = nl < 0 ? String(text || '') : String(text).slice(0, nl);
  const fixed = first.split(',').map((h) => h.trim().toLowerCase().replace(/[\s-]+/g, '_')).join(',');
  return nl < 0 ? fixed : fixed + String(text).slice(nl);
}

export function parseResearchCsv(text) {
  const { headers, records } = parseCsvObjects(normaliseHeaders(text));
  const legacy = headers.includes('what_happened') || headers.includes('trigger_date');
  if (!headers.includes('company')) return { error: 'CSV needs a "company" column.', rows: [] };
  if (records.length > MAX_IMPORT_ROWS) return { error: `CSV has ${records.length} rows; the limit is ${MAX_IMPORT_ROWS} per import.`, rows: [] };
  const rows = records.filter((r) => r.company).map((r) => (legacy ? fromLegacy(r) : fromCanonical(r)));
  return { rows, legacy };
}

export function companyToCsvRow(c) {
  return {
    company: c.name, website: c.website, industry: c.industry, hq: c.hq, funding_round: c.fundingRound,
    funding_amount: c.fundingAmount, funding_date: c.fundingDate, funding_source_url: c.fundingSourceUrl,
    confirmation_source_url: c.confirmationSourceUrl, lead_investor: c.leadInvestor, expansion: c.expansion,
    expansion_highlight: c.expansionHighlight, expansion_tags: (c.expansionTags || []).join(';'),
    expansion_source_url: c.expansionSourceUrl, market_fit: c.marketFit, founder: c.founder, founder_source_url: c.founderSourceUrl, finance_name: c.financeName,
    finance_role: c.financeRole, finance_source_url: c.financeSourceUrl, linkedin_url: c.linkedinUrl,
    why_now: c.whyNow, relevance: c.relevance, channel: c.channel, notes: c.notes,
  };
}
