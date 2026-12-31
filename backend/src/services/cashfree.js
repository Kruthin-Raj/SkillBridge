import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';

/**
 * The only file that talks to Cashfree.
 * Docs: https://www.cashfree.com/docs/api-reference/payments/latest/orders/create
 */
const API_VERSION = '2026-01-01';
const TIMEOUT_MS = 8000;
const HOSTS = { sandbox: 'https://sandbox.cashfree.com/pg', production: 'https://api.cashfree.com/pg' };

export class CashfreeError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = 'CashfreeError';
    /** 0 when no answer came back, so the request may or may not have worked. */
    this.status = status;
    this.code = code;
  }
}

async function call(method, path, body) {
  let response;
  let data;
  try {
    response = await fetch(HOSTS[env.cashfree.mode] + path, {
      method,
      headers: {
        'x-client-id': env.cashfree.appId,
        'x-client-secret': env.cashfree.secretKey,
        'x-api-version': API_VERSION,
        'Content-Type': 'application/json',
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = await response.json().catch(() => ({}));
  } catch (err) {
    console.error('[cashfree]', method, path, err.name);
    throw new CashfreeError(0, 'no_answer', 'The payment partner did not answer');
  }
  if (!response.ok) {
    // The message can repeat what a student typed, so only the code is logged
    console.error('[cashfree]', method, path, response.status, data.code ?? '');
    throw new CashfreeError(response.status, data.code ?? '', data.message ?? 'The payment partner refused the request');
  }
  return data;
}

export const createOrder = (order) => call('POST', '/orders', order);
export const getOrder = (orderId) => call('GET', `/orders/${orderId}`);

export const createRefund = (orderId, refund) => call('POST', `/orders/${orderId}/refunds`, refund);
export const getRefund = (orderId, refundId) => call('GET', `/orders/${orderId}/refunds/${refundId}`);

export function isFromCashfree(rawBody, timestamp, signature) {
  if (!rawBody || !timestamp || !signature || !env.cashfree.secretKey) return false;
  const expected = createHmac('sha256', env.cashfree.secretKey).update(`${timestamp}${rawBody}`).digest();
  const given = Buffer.from(String(signature), 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
