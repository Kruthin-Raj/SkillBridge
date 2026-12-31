import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * The only file that talks to Cashfree.
 * Docs: https://www.cashfree.com/docs/payments/split/overview
 */
const API_VERSION = '2026-01-01';
const TIMEOUT_MS = 8000;
const HOSTS = {
  sandbox: { api: 'https://sandbox.cashfree.com/pg', legacy: 'https://test.cashfree.com' },
  production: { api: 'https://api.cashfree.com/pg', legacy: 'https://api.cashfree.com' },
};

export class CashfreeError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'CashfreeError';
    /** 0 when no answer came back, so the request may or may not have worked. */
    this.status = status;
    this.code = code;
  }
}

async function call(method, url, body, idempotencyKey) {
  let response;
  let data;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'x-client-id': env.cashfree.appId,
        'x-client-secret': env.cashfree.secretKey,
        'x-api-version': API_VERSION,
        'Content-Type': 'application/json',
        ...(idempotencyKey && { 'x-idempotency-key': idempotencyKey }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json().catch(() => ({}));
  } catch (err) {
    console.error('[cashfree]', method, new URL(url).pathname, err.name);
    throw new CashfreeError(0, 'no_answer', 'The payment partner did not answer');
  }
  if (!response.ok) {
    // The message can repeat what a student typed, such as a PAN, so only the code is logged
    console.error('[cashfree]', method, new URL(url).pathname, response.status, data.code ?? '');
    throw new CashfreeError(response.status, data.code ?? '', data.message ?? 'The payment partner refused the request');
  }
  return data;
}

const api = (method, path, body, key) => call(method, HOSTS[env.cashfree.mode].api + path, body, key);

export const createOrder = (order) => api('POST', '/orders', order);
export const getOrder = (orderId) => api('GET', `/orders/${orderId}`);

export const createRefund = (orderId, refund) => api('POST', `/orders/${orderId}/refunds`, refund);
export const getRefund = (orderId, refundId) => api('GET', `/orders/${orderId}/refunds/${refundId}`);

export const createVendor = (vendor) => api('POST', '/easy-split/vendors', vendor);
export const updateVendor = (vendorId, vendor) => api('PATCH', `/easy-split/vendors/${vendorId}`, vendor);
export const getVendor = (vendorId) => api('GET', `/easy-split/vendors/${vendorId}`);

/** Cashfree reads this date as Indian time, without a time zone. */
const indianTime = (date) =>
  new Date(date.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');

/** Sets when a student may be paid for an order: later to hold the money, now to release it. */
export async function setPayoutDate(orderId, vendorId, date) {
  const url = `${HOSTS[env.cashfree.mode].legacy}/api/v2/easy-split/orders/${orderId}/settlement-eligibility/vendors/${vendorId}`;
  const data = await call('PUT', url, { settlementEligibilityDateUpdate: indianTime(date) });
  // This older API can report a failure inside a successful answer
  if (data.status !== 'OK') {
    console.error('[cashfree] payout date', data.subCode ?? '');
    throw new CashfreeError(400, String(data.subCode ?? ''), 'The payment partner did not change the payout date');
  }
}

export function isFromCashfree(rawBody, timestamp, signature) {
  if (!rawBody || !timestamp || !signature || !env.cashfree.secretKey) return false;
  const expected = createHmac('sha256', env.cashfree.secretKey).update(`${timestamp}${rawBody}`).digest();
  const given = Buffer.from(String(signature), 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
