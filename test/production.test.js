// Production-mode behaviour: Upstash backend (mock), password auth, fail-closed config, entrypoint used by Vercel.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startMockUpstash } from './helpers/mock-upstash.js';

const mock = await startMockUpstash({ token: 'secret-db-token' });
Object.assign(process.env, {
  NODE_ENV: 'production', VOLO_NOW: '2026-12-11', APP_PASSWORD: 'correct horse',
  UPSTASH_REDIS_REST_URL: mock.url, UPSTASH_REDIS_REST_TOKEN: 'secret-db-token',
});
delete process.env.VOLO_DB; delete process.env.STORAGE;

const { default: vercelHandler } = await import('../api/index.js');
const store = await import('../lib/store.js');
const { UpstashStorage } = await import('../lib/storage.js');

const server = http.createServer(vercelHandler); // exactly what Vercel invokes
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
test.after(async () => { server.close(); await mock.close(); });

const auth = (pw = 'correct horse', user = 'anyone') => ({ Authorization: 'Basic ' + Buffer.from(`${user}:${pw}`).toString('base64') });
const call = async (p, { method = 'GET', body, headers = auth() } = {}) => {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  return { status: r.status, data: d, headers: r.headers };
};

test('everything except /api/health requires the password (UI and API)', async () => {
  for (const p of ['/', '/app.js', '/api/companies', '/api/metrics']) {
    const r = await call(p, { headers: {} });
    assert.equal(r.status, 401, p);
    assert.match(r.headers.get('www-authenticate'), /Basic/);
  }
  assert.equal((await call('/api/companies', { headers: auth('wrong') })).status, 401);
  assert.equal((await call('/api/companies', { headers: auth('') })).status, 401);
  assert.equal((await call('/', {})).status, 200);
  assert.equal((await call('/api/health', { headers: {} })).data.storage, 'upstash');
});

test('first request seeds the remote database; data survives a cold start', async () => {
  assert.equal(mock.kv.size, 0);
  const list = (await call('/api/companies')).data;
  assert.equal(list.length, 12);
  assert.equal(mock.kv.size, 1);
  const saved = JSON.parse([...mock.kv.values()][0]);
  assert.equal(saved.companies.length, 12);

  const c = list.find((x) => x.name === 'GIVA');
  await call('/api/companies/' + c.id, { method: 'PUT', body: { notes: 'persisted in redis', outreachStatus: 'Contacted', lastContacted: '2026-12-10' } });
  store.setStorage(new UpstashStorage(mock.url, 'secret-db-token')); // simulate a new serverless instance
  const again = (await call('/api/companies/' + c.id)).data;
  assert.equal(again.notes, 'persisted in redis'); assert.equal(again.followUpDate, '2026-12-15');
  assert.equal((await call('/api/metrics')).data.followUpsPending, 1);
});

test('concurrent writers do not lose updates (compare-and-set + retry)', async () => {
  const names = Array.from({ length: 8 }, (_, i) => 'Concurrent Co ' + i);
  const rs = await Promise.all(names.map((name) => call('/api/companies', { method: 'POST', body: { name } })));
  assert.deepEqual(rs.map((r) => r.status), names.map(() => 200));
  const list = (await call('/api/companies')).data;
  for (const n of names) assert.ok(list.some((c) => c.name === n), n + ' was lost');
  const ids = list.map((c) => c.id); assert.equal(new Set(ids).size, ids.length);
});

test('CSV import and export work in production (no filesystem writes)', async () => {
  const imp = await call('/api/research/import', { method: 'POST', body: { csv: 'company,funding_round,funding_date,funding_source_url\nProd Import Co,Series A,2026-12-03,https://example.com/a\n' } });
  assert.equal(imp.data.added, 1);
  const exp = await fetch(base + '/api/export/companies.csv', { headers: auth() });
  assert.equal(exp.status, 200); assert.match(exp.headers.get('content-disposition'), /companies\.csv/);
  assert.match(await exp.text(), /Prod Import Co/);
  assert.equal((await fetch(base + '/api/export/leads.csv', { headers: auth() })).status, 200);
  assert.equal((await fetch(base + '/api/research/prompt.md', { headers: auth() })).status, 200);
});

test('file-writing and destructive endpoints are disabled in production', async () => {
  assert.equal((await call('/api/research/prompt/save', { method: 'POST', body: {} })).status, 501);
  const r = await call('/api/reset', { method: 'POST', body: { confirm: 'RESET' } });
  assert.equal(r.status, 403);
  assert.equal((await call('/api/companies')).data.length >= 12, true, 'reset did not run');
  process.env.ALLOW_RESET = '1';
  assert.equal((await call('/api/reset', { method: 'POST', body: { confirm: 'RESET' } })).status, 200);
  delete process.env.ALLOW_RESET;
  assert.equal((await call('/api/companies')).data.length, 12);
});

test('database outage returns a generic 503 and never leaks the token', async () => {
  mock.stats.fail = true;
  const r = await call('/api/companies');
  mock.stats.fail = false;
  assert.equal(r.status, 503);
  assert.ok(!JSON.stringify(r.data).includes('secret-db-token') && !JSON.stringify(r.data).includes('internal detail'));
  assert.equal((await call('/api/companies')).status, 200, 'recovers when the database returns');
});

test('credentials never appear in any response or in the stored document', async () => {
  const bodies = [];
  for (const p of ['/', '/app.js', '/api/meta', '/api/config', '/api/companies', '/api/export/companies.csv']) bodies.push((await fetch(base + p, { headers: auth() }).then((r) => r.text())));
  for (const b of bodies) { assert.ok(!b.includes('secret-db-token')); assert.ok(!b.includes('correct horse')); }
  assert.ok(![...mock.kv.values()][0].includes('secret-db-token'));
});

test('hosted without APP_PASSWORD refuses everything; unreadable data is a 503', async () => {
  const saved = process.env.APP_PASSWORD; delete process.env.APP_PASSWORD;
  const r = await fetch(base + '/api/companies');
  assert.equal(r.status, 503); assert.match((await r.json()).error, /APP_PASSWORD/);
  assert.equal((await fetch(base + '/', { headers: auth() })).status, 503);
  process.env.APP_PASSWORD = saved;
  const key = [...mock.kv.keys()][0]; const good = mock.kv.get(key);
  mock.kv.set(key, '{not json');
  assert.equal((await call('/api/companies')).status, 503);
  mock.kv.set(key, good);
  assert.equal((await call('/api/companies')).status, 200);
});

test('api entry restores the original path that the Vercel rewrite moves into __p', async () => {
  const { restoreUrl } = await import('../api/index.js');
  assert.equal(restoreUrl('/api?__p=/api/health'), '/api/health');
  assert.equal(restoreUrl('/api?__p=/'), '/');
  assert.equal(restoreUrl('/api?__p=/api/companies&x=1'), '/api/companies?x=1');
  assert.equal(restoreUrl('/api/health'), '/api/health');
  const r = await fetch(base + '/api?__p=/api/health');
  assert.equal(r.status, 200);
});

test('PUBLIC_ACCESS=1 is the only way to turn the password off', async () => {
  process.env.PUBLIC_ACCESS = '1';
  assert.equal((await call('/api/companies', { headers: {} })).status, 200);
  delete process.env.PUBLIC_ACCESS;
  assert.equal((await call('/api/companies', { headers: {} })).status, 401);
});
