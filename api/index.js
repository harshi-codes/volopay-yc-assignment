// Vercel serverless entry. vercel.json rewrites every path here so authentication covers the UI as well as the API.
// The rewrite rewrites req.url to the function path, so the original path travels in the `__p` query parameter.
import { handle } from '../lib/http.js';

export function restoreUrl(rawUrl) {
  const u = new URL(rawUrl, 'http://localhost');
  if (!u.searchParams.has('__p')) return rawUrl;
  const p = '/' + String(u.searchParams.get('__p')).replace(/^\/+/, '');
  u.searchParams.delete('__p');
  const q = u.searchParams.toString();
  return p + (q ? '?' + q : '');
}

export default function handler(req, res) {
  req.url = restoreUrl(req.url);
  return handle(req, res);
}
