import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStorage, UpstashStorage, createStorage, StorageError } from '../lib/storage.js';
import { startMockUpstash } from './helpers/mock-upstash.js';

test('FileStorage: compare-and-set semantics', async () => {
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'st-')), 'db.json');
  const s = new FileStorage(f);
  assert.equal(await s.read(), null);
  assert.equal(await s.write('a', null), true);
  assert.equal(await s.write('b', null), false, 'create-only fails when data exists');
  assert.equal(await s.write('b', 'a'), true);
  assert.equal(await s.write('c', 'a'), false, 'stale write is rejected');
  assert.equal(await s.read(), 'b');
});

test('UpstashStorage: round trip and CAS against the REST protocol', async () => {
  const m = await startMockUpstash();
  const s = new UpstashStorage(m.url, m.token, 'k');
  assert.equal(await s.read(), null);
  assert.equal(await s.write('{"v":1}', null), true);
  assert.equal(await s.write('{"v":9}', null), false);
  assert.equal(await s.write('{"v":2}', '{"v":1}'), true);
  assert.equal(await s.write('{"v":3}', '{"v":1}'), false);
  assert.equal(await s.read(), '{"v":2}');
  assert.equal(m.kv.get('k'), '{"v":2}');
  await m.close();
});

test('UpstashStorage: bad token and provider errors become StorageError without leaking details', async () => {
  const m = await startMockUpstash({ token: 'right' });
  await assert.rejects(new UpstashStorage(m.url, 'wrong').read(), (e) => e instanceof StorageError && !/wrong|right/.test(e.message));
  m.stats.fail = true;
  await assert.rejects(new UpstashStorage(m.url, 'right').read(), (e) => e instanceof StorageError && !/internal detail|right/.test(e.message));
  await m.close();
  await assert.rejects(new UpstashStorage('http://127.0.0.1:9', 'x').read(), /unreachable/i);
});

test('UpstashStorage refuses plain-http remote hosts', () => {
  assert.throws(() => new UpstashStorage('http://example.com', 't'), /https/);
  assert.doesNotThrow(() => new UpstashStorage('https://x.upstash.io', 't'));
});

test('createStorage: backend selection and fail-closed hosted behaviour', () => {
  const p = '/tmp/x.json';
  assert.equal(createStorage({}, p).kind, 'file');
  assert.equal(createStorage({ UPSTASH_REDIS_REST_URL: 'https://a.io', UPSTASH_REDIS_REST_TOKEN: 't' }, p).kind, 'upstash');
  assert.equal(createStorage({ KV_REST_API_URL: 'https://a.io', KV_REST_API_TOKEN: 't' }, p).kind, 'upstash', 'Vercel KV variable names work');
  assert.throws(() => createStorage({ VERCEL: '1' }, p), /No persistent database configured/);
  assert.throws(() => createStorage({ NODE_ENV: 'production' }, p), /No persistent database configured/);
  assert.throws(() => createStorage({ VERCEL: '1', STORAGE: 'file' }, p), /not persistent/);
  assert.equal(createStorage({ VERCEL: '1', ALLOW_FILE_STORAGE: '1' }, p).kind, 'file');
  assert.throws(() => createStorage({ STORAGE: 'upstash' }, p), /needs UPSTASH/);
});
