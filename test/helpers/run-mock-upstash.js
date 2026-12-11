// Dev helper: node test/helpers/run-mock-upstash.js  -> local stand-in for Upstash so you can rehearse production mode offline.
import { startMockUpstash } from './mock-upstash.js';
const m = await startMockUpstash({ token: process.env.MOCK_TOKEN || 'local-test-token' });
console.log(`Mock Upstash at ${m.url} (token: ${m.token})`);
