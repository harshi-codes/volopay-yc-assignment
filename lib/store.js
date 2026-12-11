// Data layer: one JSON document behind a storage adapter, seeded from the project's research files.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseResearchCsv } from './import.js';
import { EXTRAS } from './seed-extras.js';
import { auditCompany, isMissing, isoDay } from './audit.js';
import { DRAFT_KINDS } from './outreach.js';
import { createStorage, StorageError } from './storage.js';
import { OUTREACH_STATUSES, RESEARCH_STATUSES } from './validate.js';

export { OUTREACH_STATUSES, RESEARCH_STATUSES };
export const ROOT = process.env.VOLO_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DB_PATH = process.env.VOLO_DB || path.join(ROOT, 'data', 'db.json');
export const SCHEMA_VERSION = 2;
// VOLO_NOW (YYYY-MM-DD) pins the clock for tests and reproducible demos.
export const clock = () => (process.env.VOLO_NOW ? new Date(process.env.VOLO_NOW + 'T12:00:00Z') : new Date());

let storage = null;
export function getStorage() { return (storage ||= createStorage(process.env, DB_PATH)); }
export function setStorage(s) { storage = s; }

export function defaultConfig(now = new Date()) {
  const start = new Date(now.getTime() - 60 * 86400000);
  return {
    marketName: 'Indian consumer brands expanding through stores, outlets and quick commerce',
    description: 'D2C and omnichannel consumer brands in India that recently raised funding and are opening physical stores, outlets or entering quick commerce.',
    geography: 'India',
    industries: ['Food & beverage', 'Beauty & personal care', 'Fashion & accessories', 'Jewellery', 'Health & wellness', 'Home & kids'],
    stages: ['Pre-Series A', 'Series A', 'Series B'],
    dateStart: isoDay(start),
    dateEnd: isoDay(now),
    minCompanies: 10,
    maxCompanies: 15,
    expansionSignals: ['New stores or outlets', 'Quick-commerce launch', 'New manufacturing capacity', 'Offline retail entry'],
    financeRoles: ['CFO', 'Head of Finance', 'VP Finance', 'Finance Controller'],
    requireTwoSources: true,
    extraInstructions: '',
    verificationRules: [
      'Every claim needs a source URL a human can open.',
      'Funding needs two independent sources on different websites; otherwise mark Single source.',
      'If the date of the announcement cannot be confirmed, mark it UNVERIFIED.',
      'Never invent a CFO or finance head. If none is found in a source, write "NOT FOUND - verify on LinkedIn".',
      'A founder is not a CFO. Record founders separately.',
      'Never invent LinkedIn URLs, websites or funding amounts. Leave them blank.',
      'Separate verified facts from hypotheses and label hypotheses.',
    ],
  };
}

function newId() { return crypto.randomBytes(5).toString('hex'); }

export function blankCompany(over = {}) {
  return {
    id: newId(), name: '', website: '', industry: '', hq: '', fundingRound: '', fundingAmount: '', fundingDate: '',
    fundingSourceUrl: '', confirmationSourceUrl: '', leadInvestor: '', expansion: '', expansionHighlight: '',
    expansionTags: [], expansionSourceUrl: '', marketFit: '', founder: '', founderSourceUrl: '', financeName: '', financeRole: '', targetRole: '',
    financeSourceUrl: '', linkedinUrl: '', whyNow: '', relevance: '', painPoints: '', strategy: '', channel: '',
    fundingHistory: '', priority: false,
    contactName: '', contactDesignation: '', researchStatus: 'Not started', outreachStatus: 'Not started',
    lastContacted: '', followUpDate: '', notes: '',
    drafts: { firstEmail: '', liConnect: '', liFollowup: '', followupEmail: '' },
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), source: 'manual',
    ...over,
  };
}

// Parses the first-touch drafts and objection reply out of OUTREACH.md so existing work is preserved.
export function parseOutreachMd(md) {
  const first = {};
  const re = /\*\*\d+\.\s*(.+?)\s+—\s+(email|LinkedIn message)\*\*\s*\n([\s\S]*?)(?=\n\s*\n|\n\*\*|\n##|$)/gi;
  let m;
  while ((m = re.exec(md))) first[m[1].trim().toLowerCase()] = { channel: /email/i.test(m[2]) ? 'email' : 'linkedin', text: m[3].trim() };
  // Full four-message sets: "## N. Company" sections with A/B/C/D parts (current OUTREACH.md layout).
  const full = {};
  const sec = /\n## \d+\.\s*([^\n]+)\n([\s\S]*?)(?=\n## |$)/g;
  let sm;
  while ((sm = sec.exec('\n' + md))) {
    const body = sm[2];
    const quote = (label) => { const mm = body.match(new RegExp('\\*\\*' + label + '[^\\n]*\\n>\\s*([^\\n]+)')); return mm ? mm[1].trim() : ''; };
    const code = (label) => { const mm = body.match(new RegExp('\\*\\*' + label + '[^\\n]*\\n```\\n([\\s\\S]*?)\\n```')); return mm ? mm[1].trim() : ''; };
    const set = { liConnect: quote('A\\.'), liFollowup: quote('B\\.'), firstEmail: code('C\\.'), followupEmail: code('D\\.') };
    if (set.liConnect || set.firstEmail) full[sm[1].trim().toLowerCase()] = set;
  }
  const fu = md.match(/## Follow-up[^\n]*\n([\s\S]*?)(?=\n## |$)/);
  const ob = md.match(/## Task 3[^\n]*\n([\s\S]*?)(?=\n## |$)/);
  const obTitle = (md.match(/## Task 3 — Reply to (.+)/) || [])[1] || '';
  return { first, full, followup: fu ? fu[1].trim() : '', objection: ob ? ob[1].trim() : '', objectionTitle: obTitle.replace(/^[“"]|[”"]$/g, '') };
}

export function seed(now = new Date()) {
  const config = defaultConfig(now);
  const companies = [];
  const csvPath = path.join(ROOT, 'data', 'targets.csv');
  const mdPath = path.join(ROOT, 'OUTREACH.md');
  const csv = fs.existsSync(csvPath) ? fs.readFileSync(csvPath, 'utf8') : '';
  const md = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, 'utf8') : '';
  const out = parseOutreachMd(md);
  const parsed = parseResearchCsv(csv);
  for (const row of parsed.rows || []) {
    const ex = EXTRAS[row.name.toLowerCase()] || {};
    const c = blankCompany({ ...row, ...ex, notes: [row.notes, ex.notes].filter(Boolean).join(' | '), source: 'data/targets.csv' });
    const draft = out.first[c.name.toLowerCase()];
    const fullSet = out.full && out.full[c.name.toLowerCase()];
    if (fullSet) {
      Object.assign(c.drafts, Object.fromEntries(Object.entries(fullSet).filter(([, v]) => v)));
      c.outreachStatus = 'Drafted';
    } else if (draft) {
      if (draft.channel === 'email') c.drafts.firstEmail = draft.text; else c.drafts.liConnect = draft.text;
      c.outreachStatus = 'Drafted';
      if (out.followup) c.drafts.followupEmail = out.followup;
    }
    if (!isMissing(c.financeName)) { c.contactName = c.financeName; c.contactDesignation = c.financeRole; }
    const a = auditCompany(c, config, now);
    c.researchStatus = a.marketFit === 'off' ? 'Excluded' : a.needsVerification ? 'Needs verification' : 'Verified';
    companies.push(c);
  }
  const objections = out.objection ? [{ id: 'tally', title: out.objectionTitle || 'Objection', reply: out.objection }] : [];
  return {
    schemaVersion: SCHEMA_VERSION, rev: 1, config, companies, objections,
    activity: [{ at: now.toISOString(), type: 'seed', text: `Imported ${companies.length} companies from data/targets.csv and drafts from OUTREACH.md` }],
  };
}

/* ---------- Reading and writing ---------- */
async function readRaw() {
  const s = getStorage();
  const text = await s.read();
  if (text == null) return { text: null, db: null };
  try { return { text, db: JSON.parse(text) }; } catch (e) { throw new StorageError('Stored data is corrupt (not valid JSON)', e); }
}

export async function read() {
  const { db } = await ensure();
  return db;
}

async function ensure() {
  let { text, db } = await readRaw();
  if (!db) {
    const fresh = seed(clock());
    const ok = await getStorage().write(JSON.stringify(fresh, null, 2), null);
    ({ text, db } = ok ? { text: JSON.stringify(fresh, null, 2), db: fresh } : await readRaw()); // lost a seeding race: use the winner
  } else if (db.schemaVersion !== SCHEMA_VERSION) {
    // Research data was corrected. Keep a backup of the old file (local only), then reseed.
    await getStorage().backup(`.backup-v${db.schemaVersion || 1}`);
    const fresh = seed(clock());
    const nextText = JSON.stringify(fresh, null, 2);
    if (await getStorage().write(nextText, text)) { text = nextText; db = fresh; } else ({ text, db } = await readRaw());
  }
  return { text, db };
}

// Read-modify-write with compare-and-set; retries if another writer got in first.
export async function mutate(fn) {
  for (let attempt = 0; attempt < 10; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 5 + Math.random() * 30)); // back off when another writer won
    const { text, db } = await ensure();
    const result = await fn(db);
    db.rev = (db.rev || 0) + 1;
    if (await getStorage().write(JSON.stringify(db, null, 2), text)) return result;
  }
  throw new StorageError('Could not save: the data was changed by another request. Try again.');
}

export function log(db, type, text) {
  db.activity.unshift({ at: new Date().toISOString(), type, text });
  db.activity = db.activity.slice(0, 200);
}

export function withAudit(c, config) { return { ...c, audit: auditCompany(c, config, clock()) }; }
export function countDrafts(c) { return DRAFT_KINDS.filter((k) => (c.drafts?.[k] || '').trim()).length; }

export function buildMetrics(db, now = clock()) {
  const everyone = db.companies.map((c) => withAudit(c, db.config));
  const NOT_QUALIFIED = ['Candidate pool', 'Watchlist'];
  const pool = everyone.filter((c) => c.researchStatus === 'Candidate pool');
  const watch = everyone.filter((c) => c.researchStatus === 'Watchlist');
  const list = everyone.filter((c) => !NOT_QUALIFIED.includes(c.researchStatus)); // metrics describe the qualified list only
  const today = isoDay(now);
  const dist = Object.fromEntries(OUTREACH_STATUSES.map((s) => [s, 0]));
  list.forEach((c) => { dist[c.outreachStatus] = (dist[c.outreachStatus] || 0) + 1; });
  return {
    total: list.length,
    candidatePool: pool.length,
    watchlist: watch.length,
    priorityTargets: list.filter((c) => c.priority).length,
    verifiedTriggers: list.filter((c) => c.audit.triggerStatus === 'Verified').length,
    financeIdentified: list.filter((c) => c.audit.financeStatus === 'Identified').length,
    readyForOutreach: list.filter((c) => c.audit.ready).length,
    readyToDraft: list.filter((c) => c.audit.draftable).length,
    needsVerification: list.filter((c) => c.audit.needsVerification).length,
    outdated: list.filter((c) => c.audit.outdated).length,
    draftsGenerated: list.reduce((n, c) => n + countDrafts(c), 0),
    followUpsPending: list.filter((c) => ['Contacted', 'Follow-up due'].includes(c.outreachStatus)).length,
    followUpsOverdue: list.filter((c) => ['Contacted', 'Follow-up due'].includes(c.outreachStatus) && c.followUpDate && c.followUpDate <= today).length,
    statusDistribution: dist,
    completeness: {
      average: list.length ? Math.round(list.reduce((n, c) => n + c.audit.completeness, 0) / list.length) : 0,
      byCompany: list.map((c) => ({ id: c.id, name: c.name, pct: c.audit.completeness })).sort((a, b) => b.pct - a.pct),
    },
    topOpportunities: [...list].sort((a, b) => b.audit.score - a.audit.score).slice(0, 5)
      .map((c) => ({ id: c.id, name: c.name, score: c.audit.score, ready: c.audit.ready, trigger: c.audit.triggerStatus, finance: c.audit.financeStatus })),
    recentActivity: db.activity.slice(0, 8),
  };
}
