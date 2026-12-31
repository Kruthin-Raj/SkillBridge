/**
 * Turns on Easy Split for your Cashfree TEST account, once.
 * Run it from the backend folder: node scripts/cashfreeSandbox.js
 * It reads the keys from .env and never works with production keys.
 */
import { env, isCashfreeConfigured } from '../src/config/env.js';

const call = async (method, path) => {
  const response = await fetch(`https://sandbox.cashfree.com/pg/simulate/easy-split/${path}`, {
    method,
    headers: { 'x-client-id': env.cashfree.appId, 'x-client-secret': env.cashfree.secretKey, 'x-api-version': '2026-01-01' },
  });
  return { code: response.status, body: await response.json().catch(() => ({})) };
};

if (!isCashfreeConfigured || env.cashfree.mode !== 'sandbox') {
  console.log('Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY to your test keys in backend/.env, with CASHFREE_MODE=sandbox.');
  process.exit(1);
}

let { code, body } = await call('GET', 'status');
if (code === 401 || code === 403) {
  console.log('Cashfree did not accept these keys. Check that they are the test keys.');
  process.exit(1);
}
// Cashfree warns against enabling twice, so this happens only when it is clearly off
if (code === 404 || body.status === 'NOT_ACTIVE') {
  const enabled = await call('POST', 'enable');
  if (enabled.code !== 202) {
    console.log(`Cashfree answered ${enabled.code}: ${enabled.body.message ?? 'no message'}`);
    process.exit(1);
  }
  for (let i = 0; i < 12 && body.status !== 'ACTIVE'; i += 1) {
    await new Promise((done) => setTimeout(done, 5000));
    ({ code, body } = await call('GET', 'status'));
  }
}
console.log(body.status === 'ACTIVE' ? 'Easy Split is on. You can test payments.' : `Easy Split is not on yet (${body.status ?? code}). Run this again in a few minutes.`);
