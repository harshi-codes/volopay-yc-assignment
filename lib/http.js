// HTTP layer. Used by `npm start` locally and by api/index.js on Vercel (same handler).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  ROOT, read, mutate, log, withAudit, buildMetrics, blankCompany, defaultConfig, seed, getStorage, clock,
} from './store.js';
import { toCsv } from './csv.js';
import { parseResearchCsv, CANONICAL_HEADERS, companyToCsvRow } from './import.js';
import { buildPrompt } from './prompt.js';
import { generateDrafts, hypotheses, strategy, DRAFT_KINDS } from './outreach.js';
import { isMissing, isoDay } from './audit.js';
import { StorageError, isHosted } from './storage.js';
import { validateCompanyInput, validIsoDay, OUTREACH_STATUSES, RESEARCH_STATUSES, MAX_COMPANIES } from './validate.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'ui');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'Cache-Control': 'no-store',
};
const httpError = (status, message) => Object.assign(new Error(message), { status });

function send(res, code, body, headers = {}) {
  const isObj = typeof body === 'object' && body !== null && !Buffer.isBuffer(body);
  res.writeHead(code, { 'Content-Type': isObj ? 'application/json; charset=utf-8' : 'text/plain; charset=utf-8', ...SECURITY_HEADERS, ...headers });
  res.end(isObj ? JSON.stringify(body) : body);
}

function readBody(req, limit = 2_000_000) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(httpError(413, 'Request too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(httpError(400, 'Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

/* ---------- Authentication (shared password, HTTP Basic) ---------- */
const sha = (s) => crypto.createHash('sha256').update(String(s)).digest();
function checkAuth(req) {
  if (process.env.PUBLIC_ACCESS === '1') return 'ok'; // explicit opt-in: no password. Anyone with the URL can read and edit.
  const pw = process.env.APP_PASSWORD;
  if (!pw) return isHosted() ? 'unconfigured' : 'ok'; // hosted without a password fails closed
  const m = /^Basic (.+)$/.exec(req.headers.authorization || '');
  if (!m) return 'denied';
  const given = Buffer.from(m[1], 'base64').toString('utf8');
  const supplied = given.slice(given.indexOf(':') + 1); // username is ignored
  return crypto.timingSafeEqual(sha(supplied), sha(pw)) ? 'ok' : 'denied';
}

function decorate(c, config) {
  const w = withAudit(c, config);
  return { ...w, hypotheses: hypotheses(w), suggestedStrategy: strategy(w) };
}
const find = (db, id) => {
  const c = db.companies.find((x) => x.id === id);
  if (!c) throw httpError(404, 'Company not found');
  return c;
};
const sameName = (db, name, exceptId) => db.companies.some((c) => c.id !== exceptId && c.name.toLowerCase() === name.toLowerCase());

const routes = [];
const route = (method, pattern, fn) => routes.push({ method, re: new RegExp('^' + pattern.replace(/\./g, '\\.').replace(/:(\w+)/g, '(?<$1>[^/]+)') + '$'), fn });
const canWriteFiles = () => !isHosted();

route('GET', '/api/health', async () => ({ ok: true, storage: getStorage().kind }));
route('GET', '/api/meta', async () => ({
  outreachStatuses: OUTREACH_STATUSES, researchStatuses: RESEARCH_STATUSES, draftKinds: DRAFT_KINDS, today: isoDay(clock()),
  liveResearch: false, canWriteFiles: canWriteFiles(), storage: getStorage().kind,
}));
route('GET', '/api/companies', async () => { const db = await read(); return db.companies.map((c) => withAudit(c, db.config)); });
route('GET', '/api/companies/:id', async ({ params }) => { const db = await read(); return decorate(find(db, params.id), db.config); });

route('POST', '/api/companies', async ({ body }) => {
  const { clean, errors } = validateCompanyInput(body, { strict: true });
  if (errors.length) throw httpError(400, errors.join('; '));
  if (isMissing(clean.name)) throw httpError(400, 'name: company name is required');
  return mutate((db) => {
    if (db.companies.length >= MAX_COMPANIES) throw httpError(400, `Limit of ${MAX_COMPANIES} companies reached`);
    if (sameName(db, clean.name)) throw httpError(409, 'A company with that name already exists');
    const c = blankCompany({ ...clean, source: 'manual' });
    if (isMissing(c.financeName)) c.financeName = 'NOT FOUND - verify on LinkedIn';
    else if (isMissing(c.contactName)) { c.contactName = c.financeName; c.contactDesignation = c.financeRole; }
    c.researchStatus = clean.researchStatus || 'In research';
    db.companies.push(c);
    log(db, 'add', `Added ${c.name} manually`);
    return decorate(c, db.config);
  });
});

route('PUT', '/api/companies/:id', async ({ params, body }) => {
  const { clean, errors } = validateCompanyInput(body, { strict: true });
  if (errors.length) throw httpError(400, errors.join('; '));
  if ('name' in clean && isMissing(clean.name)) throw httpError(400, 'name: company name cannot be empty');
  return mutate((db) => {
    const c = find(db, params.id);
    if ('name' in clean && sameName(db, clean.name, c.id)) throw httpError(409, 'Another company already has that name');
    const before = c.outreachStatus;
    const { drafts, ...rest } = clean;
    Object.assign(c, rest);
    if ('financeName' in rest) {
      if (isMissing(c.financeName)) { c.financeName = 'NOT FOUND - verify on LinkedIn'; }
      else if (isMissing(c.contactName)) { c.contactName = c.financeName; c.contactDesignation = c.financeRole; }
    }
    if (drafts) {
      Object.assign(c.drafts, drafts);
      if (c.outreachStatus === 'Not started' && DRAFT_KINDS.some((k) => (c.drafts[k] || '').trim())) c.outreachStatus = 'Drafted';
    }
    if (c.outreachStatus === 'Contacted' && before !== 'Contacted') {
      if (!c.lastContacted) c.lastContacted = isoDay(new Date());
      if (!c.followUpDate) { const d = new Date(c.lastContacted + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 5); c.followUpDate = isoDay(d); }
    }
    c.updatedAt = new Date().toISOString();
    if (rest.outreachStatus && rest.outreachStatus !== before) log(db, 'status', `${c.name}: outreach ${before} → ${c.outreachStatus}`);
    else log(db, 'edit', `Edited ${c.name}`);
    return decorate(c, db.config);
  });
});

route('DELETE', '/api/companies/:id', async ({ params }) => mutate((db) => {
  const i = db.companies.findIndex((x) => x.id === params.id);
  if (i < 0) throw httpError(404, 'Company not found');
  const [c] = db.companies.splice(i, 1);
  log(db, 'delete', `Deleted ${c.name}`);
  return { ok: true };
}));

route('POST', '/api/companies/:id/drafts', async ({ params, body }) => mutate((db) => {
  const c = find(db, params.id);
  const { drafts, warnings } = generateDrafts(withAudit(c, db.config));
  const kinds = Array.isArray(body.kinds) && body.kinds.length ? body.kinds.filter((k) => DRAFT_KINDS.includes(k)) : DRAFT_KINDS;
  for (const k of kinds) c.drafts[k] = drafts[k];
  if (c.outreachStatus === 'Not started') c.outreachStatus = 'Drafted';
  c.updatedAt = new Date().toISOString();
  log(db, 'draft', `Generated ${kinds.length} draft(s) for ${c.name}`);
  return { company: decorate(c, db.config), warnings };
}));

route('GET', '/api/metrics', async () => buildMetrics(await read()));
route('GET', '/api/activity', async () => (await read()).activity);
route('GET', '/api/objections', async () => (await read()).objections || []);
route('GET', '/api/config', async () => (await read()).config);

route('PUT', '/api/objections/:id', async ({ params, body }) => mutate((db) => {
  const o = (db.objections || []).find((x) => x.id === params.id);
  if (!o) throw httpError(404, 'Objection not found');
  if (typeof body.reply !== 'string' || !body.reply.trim() || body.reply.length > 4000) throw httpError(400, 'reply: text up to 4000 characters');
  o.reply = body.reply.trim();
  log(db, 'objection', `Updated objection reply: ${o.title}`);
  return o;
}));

route('PUT', '/api/config', async ({ body }) => mutate((db) => {
  const next = { ...db.config };
  const text = (k, max) => { if (k in body) { if (typeof body[k] !== 'string' || body[k].length > max) throw httpError(400, `${k}: must be text up to ${max} characters`); next[k] = body[k].trim(); } };
  text('marketName', 200); text('description', 1000); text('geography', 200); text('extraInstructions', 4000);
  for (const k of ['industries', 'stages', 'expansionSignals', 'financeRoles', 'verificationRules']) {
    if (k in body) {
      if (!Array.isArray(body[k]) || body[k].length > 40 || body[k].some((x) => typeof x !== 'string' || x.length > 400)) throw httpError(400, `${k}: must be a list of up to 40 short text items`);
      next[k] = body[k].map((x) => x.trim()).filter(Boolean);
    }
  }
  for (const k of ['dateStart', 'dateEnd']) if (k in body) { if (!validIsoDay(body[k])) throw httpError(400, `${k}: use YYYY-MM-DD`); next[k] = body[k]; }
  for (const k of ['minCompanies', 'maxCompanies']) if (k in body) { const n = Number(body[k]); if (!Number.isInteger(n) || n < 1 || n > 100) throw httpError(400, `${k}: whole number from 1 to 100`); next[k] = n; }
  if ('requireTwoSources' in body) { if (typeof body.requireTwoSources !== 'boolean') throw httpError(400, 'requireTwoSources: true or false'); next.requireTwoSources = body.requireTwoSources; }
  if (next.dateStart > next.dateEnd) throw httpError(400, 'Start date must be before end date');
  if (next.minCompanies > next.maxCompanies) throw httpError(400, 'Minimum companies cannot exceed maximum');
  db.config = { ...defaultConfig(), ...next };
  log(db, 'config', 'Updated research configuration');
  return db.config;
}));

route('GET', '/api/research/prompt', async () => ({ prompt: buildPrompt((await read()).config) }));
route('GET', '/api/research/prompt.md', async () => ({ text: buildPrompt((await read()).config), name: 'research-prompt.md', type: 'text/markdown; charset=utf-8' }));
route('POST', '/api/research/prompt/save', async () => {
  if (!canWriteFiles()) throw httpError(501, 'Saving to disk is not available on a hosted deployment. Use the download button.');
  const prompt = buildPrompt((await read()).config);
  fs.writeFileSync(path.join(ROOT, 'prompts', 'generated-research.md'), prompt);
  return { ok: true, path: 'prompts/generated-research.md' };
});

route('POST', '/api/research/import', async ({ body }) => {
  if (typeof body.csv !== 'string') throw httpError(400, 'csv: paste the CSV text');
  const parsed = parseResearchCsv(body.csv);
  if (parsed.error) throw httpError(400, parsed.error);
  if (!parsed.rows.length) throw httpError(400, 'No rows found in CSV');
  return mutate((db) => {
    let added = 0, updated = 0, skipped = 0; const changed = []; const warnings = [];
    for (const raw of parsed.rows) {
      const { clean, warnings: w } = validateCompanyInput(raw, { strict: false });
      w.forEach((x) => warnings.push(`${raw.name}: ${x}`));
      if (isMissing(clean.name)) { skipped++; continue; }
      const existing = db.companies.find((c) => c.name.toLowerCase() === clean.name.toLowerCase());
      if (!existing) {
        if (db.companies.length >= MAX_COMPANIES) { skipped++; warnings.push(`${clean.name}: skipped, company limit reached`); continue; }
        const c = blankCompany({ ...clean, source: 'import', researchStatus: 'Needs verification' });
        if (isMissing(c.financeName)) c.financeName = 'NOT FOUND - verify on LinkedIn';
        else { c.contactName = c.financeName; c.contactDesignation = c.financeRole; }
        db.companies.push(c); added++;
      } else {
        // Existing research wins: only blank fields are filled; differences are logged, never overwritten.
        const conflicts = [];
        for (const [k, v] of Object.entries(clean)) {
          if (k === 'name' || ['outreachStatus', 'researchStatus', 'drafts'].includes(k)) continue;
          if (v == null || (Array.isArray(v) && !v.length) || String(v).trim() === '') continue;
          const cur = existing[k];
          const curEmpty = Array.isArray(cur) ? !cur.length : isMissing(cur);
          if (curEmpty) existing[k] = v;
          else if (JSON.stringify(cur) !== JSON.stringify(v) && !['notes', 'expansion'].includes(k)) conflicts.push(k);
        }
        if (conflicts.length) existing.notes = [existing.notes, `Import conflict (kept existing): ${conflicts.join(', ')}`].filter(Boolean).join(' | ').slice(0, 4000);
        existing.updatedAt = new Date().toISOString();
        updated++; changed.push({ name: existing.name, conflicts });
      }
    }
    log(db, 'import', `Imported research CSV: ${added} added, ${updated} merged${skipped ? `, ${skipped} skipped` : ''}`);
    return { added, updated, skipped, warnings: warnings.slice(0, 50), changed, companies: db.companies.map((c) => withAudit(c, db.config)) };
  });
});

const csvRoute = (p, fn) => route('GET', p, async () => fn(await read()));
csvRoute('/api/export/companies.csv', (db) => ({ text: toCsv(CANONICAL_HEADERS, db.companies.map(companyToCsvRow)), name: 'companies.csv', type: 'text/csv; charset=utf-8' }));
route('GET', '/api/export/template.csv', async () => ({ text: toCsv(CANONICAL_HEADERS, []), name: 'research-template.csv', type: 'text/csv; charset=utf-8' }));
csvRoute('/api/export/leads.csv', (db) => {
  const headers = ['Company', 'Contact person', 'Designation', 'Funding trigger', 'Funding date', 'Verification status', 'Finance contact status', 'Research status', 'Outreach status', 'Last contacted', 'Follow-up date', 'Notes'];
  const rows = db.companies.map((c) => withAudit(c, db.config)).map((c) => ({
    'Company': c.name, 'Contact person': c.contactName, 'Designation': c.contactDesignation,
    'Funding trigger': [c.fundingRound, c.fundingAmount].filter(Boolean).join(' '), 'Funding date': c.fundingDate,
    'Verification status': c.audit.triggerStatus, 'Finance contact status': c.audit.financeStatus, 'Research status': c.researchStatus,
    'Outreach status': c.outreachStatus, 'Last contacted': c.lastContacted, 'Follow-up date': c.followUpDate, 'Notes': c.notes,
  }));
  return { text: toCsv(headers, rows), name: 'lead-tracker.csv', type: 'text/csv; charset=utf-8' };
});

route('POST', '/api/reset', async ({ body }) => {
  if (isHosted() && process.env.ALLOW_RESET !== '1') throw httpError(403, 'Reset is disabled on a hosted deployment (set ALLOW_RESET=1 to enable it temporarily).');
  if (body.confirm !== 'RESET') throw httpError(400, 'Send {"confirm":"RESET"} to rebuild from data/targets.csv. This discards all edits.');
  return mutate((db) => { const fresh = seed(clock()); for (const k of Object.keys(db)) delete db[k]; Object.assign(db, fresh); return { ok: true }; });
});

/* ---------- Request handler ---------- */
export async function handle(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/health') { // unauthenticated, reveals nothing but liveness
      try { return send(res, 200, { ok: true, storage: getStorage().kind }); } catch (e) { return send(res, 503, { ok: false, error: 'Not configured' }); }
    }
    const auth = checkAuth(req);
    if (auth === 'unconfigured') return send(res, 503, { error: 'Server is not configured: set APP_PASSWORD (see README).' });
    if (auth === 'denied') return send(res, 401, 'Authentication required', { 'WWW-Authenticate': 'Basic realm="Growth Intelligence", charset="UTF-8"' });

    // Reject cross-site requests so another web page cannot drive the API with the browser's saved credentials.
    const origin = req.headers.origin;
    if (origin && new URL(origin).host !== req.headers.host) return send(res, 403, { error: 'Cross-origin request blocked' });
    if (req.method !== 'GET' && req.method !== 'HEAD' && req.headers['sec-fetch-site'] === 'cross-site') return send(res, 403, { error: 'Cross-site request blocked' });

    if (url.pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = url.pathname.match(r.re);
        if (!m) continue;
        const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
        const out = await r.fn({ params: m.groups || {}, body, url });
        if (out && out.text !== undefined && out.name) {
          return send(res, 200, out.text, { 'Content-Type': out.type, 'Content-Disposition': `attachment; filename="${out.name}"` });
        }
        return send(res, 200, out);
      }
      return send(res, 404, { error: 'Not found' });
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    let rel;
    try { rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname); } catch { return send(res, 400, 'Bad request'); }
    const file = path.normalize(path.join(PUBLIC, rel));
    if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(res, 404, 'Not found');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', ...SECURITY_HEADERS });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    if (e instanceof StorageError) { console.error('[storage]', e.message, e.cause ? String(e.cause.message || e.cause) : ''); return send(res, 503, { error: 'The database is unavailable. Try again shortly.' }); }
    if (e.status) return send(res, e.status, { error: e.message });
    console.error('[error]', e);
    send(res, 500, { error: 'Internal server error' });
  }
}

export function createServer() { return http.createServer(handle); }

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  try { getStorage(); } catch (e) { console.error(e.message); process.exit(1); }
  if (isHosted() && !process.env.APP_PASSWORD) console.error('Warning: APP_PASSWORD is not set; every request will be refused until it is.');
  createServer().listen(port, host, () => console.log(`Volopay Growth Intelligence running at http://${host === '0.0.0.0' ? 'localhost' : host}:${port} (storage: ${getStorage().kind})`));
}
