// Storage adapters. The app keeps one JSON document; adapters only read and write its text.
//   FileStorage    local development (data/db.json)
//   UpstashStorage Redis over HTTPS (REST), for Vercel. Credentials stay server-side in env vars.
// write(next, prev) is a compare-and-set: it returns false if the stored text changed since it was read.
import fs from 'node:fs';
import path from 'node:path';

export class StorageError extends Error {
  constructor(message, cause) { super(message); this.name = 'StorageError'; this.cause = cause; }
}

export class FileStorage {
  constructor(file) { this.file = file; this.kind = 'file'; }
  async read() { return fs.existsSync(this.file) ? fs.readFileSync(this.file, 'utf8') : null; }
  async write(next, prev) {
    const cur = await this.read();
    if ((cur ?? null) !== (prev ?? null)) return false;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, next);
    fs.renameSync(tmp, this.file);
    return true;
  }
  async backup(suffix) { if (fs.existsSync(this.file)) fs.copyFileSync(this.file, this.file.replace(/\.json$/, '') + suffix + '.json'); }
}

const CAS_SCRIPT = "if redis.call('GET', KEYS[1]) == ARGV[1] then redis.call('SET', KEYS[1], ARGV[2]) return 1 else return 0 end";

export class UpstashStorage {
  constructor(url, token, key = 'volopay-growth:db', fetchImpl = fetch) {
    if (!/^https:\/\//i.test(url) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?/i.test(url)) throw new StorageError('Database URL must be https');
    this.url = url.replace(/\/+$/, ''); this.token = token; this.key = key; this.kind = 'upstash'; this.fetch = fetchImpl;
  }
  async cmd(args) {
    let res;
    try {
      res = await this.fetch(this.url, {
        method: 'POST', headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(args), signal: AbortSignal.timeout(8000),
      });
    } catch (e) { throw new StorageError('Database unreachable', e); }
    let data;
    try { data = await res.json(); } catch { throw new StorageError(`Database returned an invalid response (${res.status})`); }
    if (!res.ok || data.error) throw new StorageError(`Database error (${res.status})`); // never echo the provider's message: it may include request details
    return data.result;
  }
  async read() { const v = await this.cmd(['GET', this.key]); return v == null ? null : String(v); }
  async write(next, prev) {
    if (prev == null) return (await this.cmd(['SET', this.key, next, 'NX'])) === 'OK';
    return (await this.cmd(['EVAL', CAS_SCRIPT, '1', this.key, prev, next])) === 1;
  }
  async backup() { /* remote data is never migrated destructively */ }
}

export function isHosted(env = process.env) { return !!(env.VERCEL || env.NODE_ENV === 'production'); }

export function createStorage(env = process.env, dbPath) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  const forced = env.STORAGE;
  const noFile = () => isHosted(env) && !env.ALLOW_FILE_STORAGE;
  if (forced === 'file') {
    if (noFile()) throw new StorageError('File storage is not persistent on a hosted deployment. Configure the database (see README).');
    return new FileStorage(dbPath);
  }
  if (forced === 'upstash' || (!forced && url && token)) {
    if (!url || !token) throw new StorageError('STORAGE=upstash needs UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN');
    return new UpstashStorage(url, token, env.DB_KEY || 'volopay-growth:db');
  }
  if (noFile()) {
    throw new StorageError('No persistent database configured. Set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN (see README).');
  }
  return new FileStorage(dbPath);
}
