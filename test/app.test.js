// API + data tests against the local file backend with a pinned clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'volo-'));
process.env.VOLO_DB = path.join(tmp, 'db.json');
process.env.VOLO_NOW = '2026-12-11';
delete process.env.APP_PASSWORD; delete process.env.NODE_ENV;
delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.KV_REST_API_URL;

const { parseCsv, toCsv } = await import('../lib/csv.js');
const { auditCompany } = await import('../lib/audit.js');
const { generateDrafts } = await import('../lib/outreach.js');
const { createServer } = await import('../lib/http.js');

let base; let server;
test.before(async () => {
  server = createServer();
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
const j = async (p, o = {}) => {
  const r = await fetch(base + p, { headers: { 'Content-Type': 'application/json' }, ...o, body: o.body ? JSON.stringify(o.body) : undefined });
  const t = await r.text();
  let d; try { d = JSON.parse(t); } catch { d = t; }
  return { status: r.status, data: d, headers: r.headers };
};
const all = async () => (await j('/api/companies')).data;
const byName = async (n) => (await all()).find((c) => c.name === n);

test('csv round trip handles quotes, commas and formula injection', () => {
  assert.deepEqual(parseCsv('a,b\n"x, y","he said ""hi"""\n')[1], ['x, y', 'he said "hi"']);
  assert.match(toCsv(['a'], [{ a: '=SUM(A1)' }]), /'=SUM/);
});

test('seed: 12 audited companies, existing drafts preserved, every date is a real ISO date', async () => {
  const list = await all();
  assert.equal(list.length, 12);
  assert.equal(list.filter((c) => c.drafts.firstEmail || c.drafts.liConnect).length, 5);
  assert.match((await byName('Boba Bhai')).drafts.firstEmail, /Hi Kishore/);
  for (const c of list) assert.match(c.fundingDate, /^\d{4}-\d{2}-\d{2}$/, c.name);
});

test('audit: corrected research is reflected (dates, hosts, fit, finance status)', async () => {
  const boba = await byName('Boba Bhai');
  assert.equal(boba.fundingDate, '2026-11-19');
  assert.equal(new URL(boba.fundingSourceUrl).hostname, 'inc42.com');
  assert.equal(new URL(boba.expansionSourceUrl).hostname, 'indianstartupnews.com', 'the 250-300 outlets claim lives on indianstartupnews, not inc42');
  assert.equal(boba.audit.financeStatus, 'Aggregator only', 'a CFO name seen only on an aggregator profile is not confirmed');
  assert.equal(boba.audit.ready, false);
  assert.equal((await byName('Boldfit')).audit.financeStatus, 'Founder only');
  assert.equal((await byName('Fatehpuria Hygiene')).audit.marketFit, 'off');
  assert.equal((await byName('Theater')).audit.outdated, true);
  assert.equal((await byName('Comet')).audit.outdated, true);
  assert.equal((await byName('Boldfit')).audit.outdated, false);
  assert.equal((await byName('Basil')).audit.triggerStatus, 'Verified');
  assert.equal((await byName('Ace Blend')).founderSourceUrl, 'https://yourstory.com/hindi/ace-blend-raises-9-91-million-funding-led-3one4-capital');
  assert.equal((await byName('Ace Blend')).financeSourceUrl, '', 'a founder article must not be stored as the finance source');
});

test('verification cannot be asserted: no source means Unverified; same host is not independent', () => {
  const a = auditCompany({ name: 'X', fundingDate: '2026-11-01', financeName: 'Jane Doe', financeRole: 'CFO' }, {});
  assert.equal(a.triggerStatus, 'Unverified'); assert.equal(a.financeStatus, 'Unsourced');
  assert.equal(auditCompany({ fundingSourceUrl: 'https://a.com/1', confirmationSourceUrl: 'https://www.a.com/2', fundingDate: '2026-11-01' }, {}).triggerStatus, 'Single source');
  const agg = { financeName: 'A B', financeRole: 'CFO', financeSourceUrl: 'https://inc42.com/company/x/people/' };
  assert.equal(auditCompany(agg, {}).financeStatus, 'Aggregator only');
  assert.equal(auditCompany({ ...agg, linkedinUrl: 'https://www.linkedin.com/in/ab' }, {}).financeStatus, 'Identified');
});

test('metrics are computed from data and move when data changes', async () => {
  const m1 = (await j('/api/metrics')).data;
  assert.equal(m1.total, 12); assert.equal(m1.verifiedTriggers, 12); assert.equal(m1.financeIdentified, 0);
  assert.equal(m1.readyForOutreach, 0); assert.equal(m1.readyToDraft, 9); assert.equal(m1.outdated, 2);
  assert.equal(m1.draftsGenerated, 17); // four full sets from OUTREACH.md plus Shree's retired draft
  const b = await byName('Boba Bhai');
  await j('/api/companies/' + b.id, { method: 'PUT', body: { linkedinUrl: 'https://www.linkedin.com/in/example' } });
  const m2 = (await j('/api/metrics')).data;
  assert.equal(m2.financeIdentified, 1); assert.equal(m2.readyForOutreach, 1);
  await j('/api/companies/' + b.id, { method: 'PUT', body: { linkedinUrl: '' } });
  assert.equal((await j('/api/metrics')).data.readyForOutreach, 0);
});

test('create / duplicate / rename / delete rules', async () => {
  const add = await j('/api/companies', { method: 'POST', body: { name: 'Test Brand', fundingDate: '2026-12-01' } });
  assert.equal(add.status, 200);
  assert.equal(add.data.financeName, 'NOT FOUND - verify on LinkedIn');
  assert.equal(add.data.audit.triggerStatus, 'Unverified');
  assert.equal((await j('/api/companies', { method: 'POST', body: { name: 'test brand' } })).status, 409);
  assert.equal((await j('/api/companies', { method: 'POST', body: { name: '  ' } })).status, 400);
  assert.equal((await j('/api/companies/' + add.data.id, { method: 'PUT', body: { name: 'BOBA BHAI' } })).status, 409, 'rename may not collide');
  assert.equal((await j('/api/companies/' + add.data.id, { method: 'PUT', body: { financeName: '' } })).data.financeName, 'NOT FOUND - verify on LinkedIn');
  assert.equal((await j('/api/companies/' + add.data.id, { method: 'DELETE' })).status, 200);
  assert.equal((await j('/api/companies/' + add.data.id)).status, 404);
});

test('validation rejects bad input with a clear message', async () => {
  const id = (await byName('GIVA')).id;
  const bad = async (body) => (await j('/api/companies/' + id, { method: 'PUT', body }));
  assert.match((await bad({ website: 'javascript:alert(1)' })).data.error, /website: must be a full http\(s\) URL/);
  assert.match((await bad({ fundingDate: '2026-13-45' })).data.error, /fundingDate/);
  assert.match((await bad({ fundingDate: '11/03/2026' })).data.error, /fundingDate/);
  assert.match((await bad({ followUpDate: '2026-02-30' })).data.error, /followUpDate/);
  assert.match((await bad({ notes: 'x'.repeat(4001) })).data.error, /too long/);
  assert.match((await bad({ outreachStatus: 'Hacked' })).data.error, /outreachStatus/);
  assert.match((await bad({ expansionTags: ['<script>'] })).data.error, /expansionTags/);
  assert.match((await bad({ name: 42 })).data.error, /name/);
  assert.equal((await j('/api/companies/' + id, { method: 'PUT', body: [] })).status, 400);
  const raw = await fetch(base + '/api/companies/' + id, { method: 'PUT', body: '{nope' });
  assert.equal(raw.status, 400);
  assert.equal((await byName('GIVA')).outreachStatus, 'Drafted', 'failed writes change nothing');
});

test('status change to Contacted sets a day-5 follow-up and persists to disk', async () => {
  const c = await byName('GIVA');
  const { data } = await j('/api/companies/' + c.id, { method: 'PUT', body: { outreachStatus: 'Contacted', lastContacted: '2026-12-01' } });
  assert.equal(data.followUpDate, '2026-12-06');
  const m = (await j('/api/metrics')).data;
  assert.equal(m.followUpsPending, 1); assert.equal(m.followUpsOverdue, 1);
  assert.equal(JSON.parse(fs.readFileSync(process.env.VOLO_DB, 'utf8')).companies.find((x) => x.name === 'GIVA').outreachStatus, 'Contacted');
});

test('draft generation uses only company facts and respects the LinkedIn limit', async () => {
  const c = await byName('Boba Bhai');
  const { drafts } = generateDrafts(c);
  assert.match(drafts.firstEmail, /\$18M Series B led by Left Lane Capital/);
  assert.match(drafts.firstEmail, /250-300 outlets/);
  assert.ok(drafts.liConnect.length <= 300);
  const shree = await byName('Shree Anandhaas');
  const r = await j(`/api/companies/${shree.id}/drafts`, { method: 'POST', body: { kinds: ['firstEmail'] } });
  assert.ok(r.data.warnings.some((w) => /No sourced expansion/i.test(w)));
  assert.match(r.data.company.drafts.firstEmail, /Rounds like this usually bring/);
  const saved = await j('/api/companies/' + shree.id, { method: 'PUT', body: { drafts: { liConnect: 'custom note' } } });
  assert.equal(saved.data.drafts.liConnect, 'custom note');
});

test('research prompt reflects config; config validation works', async () => {
  assert.equal((await j('/api/config', { method: 'PUT', body: { dateStart: '2026-12-01', dateEnd: '2026-11-01' } })).status, 400);
  assert.equal((await j('/api/config', { method: 'PUT', body: { minCompanies: 0 } })).status, 400);
  assert.equal((await j('/api/config', { method: 'PUT', body: { stages: 'Series A' } })).status, 400);
  assert.equal((await j('/api/config', { method: 'PUT', body: { geography: 'Singapore', stages: ['Series A'], dateStart: '2026-09-01', dateEnd: '2026-12-10' } })).status, 200);
  const { data } = await j('/api/research/prompt');
  assert.match(data.prompt, /Geography: Singapore/); assert.match(data.prompt, /NOT FOUND - verify on LinkedIn/);
  assert.equal((await byName('Theater')).audit.outdated, false, 'moving the window start earlier clears the outdated flag');
  const md = await j('/api/research/prompt.md');
  assert.match(md.headers.get('content-disposition'), /research-prompt\.md/);
});

test('CSV import: adds, merges without overwriting, drops bad values, caps rows, round-trips', async () => {
  const csv = 'Company,Funding Round,Funding Date,Funding Source URL,Website,Finance Name,Founder\n' +
    'New Brand,Series A,2026-12-02,https://a.com/x,javascript:alert(1),,Asha Rao\n' +
    'Boba Bhai,Series C,2026-11-19,https://a.com/y,,Someone Else,\n' +
    'Bad Date Co,Series A,yesterday,,,,\n';
  const r = await j('/api/research/import', { method: 'POST', body: { csv } });
  assert.equal(r.data.added, 2); assert.equal(r.data.updated, 1);
  assert.ok(r.data.warnings.some((w) => /website dropped/.test(w)));
  assert.ok(r.data.warnings.some((w) => /fundingDate dropped/.test(w)));
  const list = await all();
  const nb = list.find((c) => c.name === 'New Brand');
  assert.equal(nb.website, ''); assert.equal(nb.audit.triggerStatus, 'Single source'); assert.equal(nb.financeName, 'NOT FOUND - verify on LinkedIn');
  const boba = list.find((c) => c.name === 'Boba Bhai');
  assert.equal(boba.fundingRound, 'Series B'); assert.match(boba.notes, /Import conflict/);
  assert.equal((await j('/api/research/import', { method: 'POST', body: { csv: 'x,y\n1,2' } })).status, 400);
  assert.equal((await j('/api/research/import', { method: 'POST', body: { csv: 5 } })).status, 400);
  const big = 'company\n' + Array.from({ length: 201 }, (_, i) => 'Co' + i).join('\n');
  assert.match((await j('/api/research/import', { method: 'POST', body: { csv: big } })).data.error, /limit/);
  const comp = await fetch(base + '/api/export/companies.csv');
  assert.match(comp.headers.get('content-type'), /text\/csv/);
  const re = (await j('/api/research/import', { method: 'POST', body: { csv: await comp.text() } })).data;
  assert.equal(re.added, 0, 'exported CSV re-imports without duplicates');
  assert.match(await (await fetch(base + '/api/export/leads.csv')).text(), /^Company,Contact person,Designation/);
});

test('security: cross-origin, traversal, headers, reset confirmation', async () => {
  assert.equal((await fetch(base + '/api/companies', { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await fetch(base + '/api/companies', { method: 'POST', headers: { 'Sec-Fetch-Site': 'cross-site' }, body: '{}' })).status, 403);
  assert.equal((await fetch(base + '/%2e%2e/server.js')).status, 404);
  assert.equal((await fetch(base + '/%E0%A4%A')).status, 400);
  const h = (await fetch(base + '/')).headers;
  assert.match(h.get('content-security-policy'), /script-src 'self'/); assert.equal(h.get('x-frame-options'), 'DENY');
  assert.equal((await j('/api/reset', { method: 'POST', body: {} })).status, 400);
  assert.equal((await j('/api/reset', { method: 'POST', body: { confirm: 'RESET' } })).status, 200);
  assert.equal((await all()).length, 12);
});

test('every page source the UI needs is served and the UI has no inline script handlers', async () => {
  for (const p of ['/', '/app.js', '/styles.css']) assert.equal((await fetch(base + p)).status, 200, p);
  assert.ok(!/\sonclick=/.test(fs.readFileSync(new URL('../ui/app.js', import.meta.url), 'utf8')), 'inline handlers would violate the CSP');
});

test('candidate pool companies are excluded from the headline numbers; priority flag is validated', async () => {
  const before = (await j('/api/metrics')).data;
  const add = await j('/api/companies', { method: 'POST', body: { name: 'Pool Test Co', researchStatus: 'Candidate pool', priority: false } });
  assert.equal(add.status, 200);
  const after = (await j('/api/metrics')).data;
  assert.equal(after.total, before.total, 'pool companies are not counted as researched');
  assert.equal(after.candidatePool, before.candidatePool + 1);
  assert.equal((await j('/api/companies/' + add.data.id, { method: 'PUT', body: { priority: 'maybe' } })).status, 400);
  await j('/api/companies/' + add.data.id, { method: 'PUT', body: { priority: 'true', researchStatus: 'Needs verification' } });
  const m = (await j('/api/metrics')).data;
  assert.equal(m.total, before.total + 1); assert.equal(m.priorityTargets, before.priorityTargets + 1);
  await j('/api/companies/' + add.data.id, { method: 'DELETE' });
  const w = await j('/api/companies', { method: 'POST', body: { name: 'Watch Test Co', researchStatus: 'Watchlist' } });
  assert.equal(w.status, 200);
  const mw = (await j('/api/metrics')).data;
  assert.equal(mw.total, before.total, 'watchlist companies are not counted as researched');
  assert.equal(mw.watchlist, 1);
  await j('/api/companies/' + w.data.id, { method: 'DELETE' });
});

test('objection reply can be edited, with validation', async () => {
  const list = (await j('/api/objections')).data;
  assert.ok(list.length >= 1);
  assert.equal((await j('/api/objections/' + list[0].id, { method: 'PUT', body: { reply: '' } })).status, 400);
  assert.equal((await j('/api/objections/nope', { method: 'PUT', body: { reply: 'x' } })).status, 404);
  const ok = await j('/api/objections/' + list[0].id, { method: 'PUT', body: { reply: 'Updated reply.' } });
  assert.equal(ok.status, 200);
  assert.equal((await j('/api/objections')).data[0].reply, 'Updated reply.');
});
