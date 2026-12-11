// Vercel serverless entry. vercel.json rewrites every path here so authentication covers the UI as well as the API.
import { handle } from '../lib/http.js';

export default function handler(req, res) {
  return handle(req, res);
}
