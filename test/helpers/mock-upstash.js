// Minimal stand-in for Upstash Redis REST (GET, SET [NX], and the compare-and-set EVAL the app uses).
import http from 'node:http';

export async function startMockUpstash({ token = 'test-token' } = {}) {
  const kv = new Map();
  const stats = { calls: 0, fail: false, unauthorized: 0 };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const reply = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };
      stats.calls++;
      if (req.headers.authorization !== `Bearer ${token}`) { stats.unauthorized++; return reply(401, { error: 'unauthorized' }); }
      if (stats.fail) return reply(500, { error: 'internal detail that must never reach the browser: ' + token });
      let a; try { a = JSON.parse(raw); } catch { return reply(400, { error: 'bad json' }); }
      const op = String(a[0]).toUpperCase();
      if (op === 'GET') return reply(200, { result: kv.has(a[1]) ? kv.get(a[1]) : null });
      if (op === 'SET') {
        if (String(a[3] || '').toUpperCase() === 'NX' && kv.has(a[1])) return reply(200, { result: null });
        kv.set(a[1], a[2]); return reply(200, { result: 'OK' });
      }
      if (op === 'EVAL') { // ['EVAL', script, '1', key, expected, next]
        const [, , , key, expected, next] = a;
        if (kv.get(key) === expected) { kv.set(key, next); return reply(200, { result: 1 }); }
        return reply(200, { result: 0 });
      }
      return reply(400, { error: 'unsupported' });
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, token, kv, stats, close: () => new Promise((r) => server.close(r)) };
}
