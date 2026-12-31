import { randomUUID } from 'node:crypto';
import { env, isCashfreeConfigured } from '../config/env.js';
import { db, TABLES } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';
import * as cashfree from './cashfree.js';

/**
 * Online payments for paid tasks, held by Cashfree until the work is approved.
 *
 *   created -> held -> releasing -> released     the worker is paid
 *                   -> refunding -> refunded     the payer gets the money back
 *                   -> disputed  -> either one   SkillBridge staff decide
 *
 * Rules that keep the money safe:
 *  - The worker's share is fixed when the order is created. Cashfree pays an order
 *    without a split to the owner of the account, which must never happen here.
 *  - Amounts come from the accepted bid, never from the browser.
 *  - A payment counts only after Cashfree's own API says so. The browser coming back
 *    and the webhook are only reasons to ask.
 *  - Every change of status names the status it expects, so two requests at the same
 *    moment cannot both act on one payment.
 */
const PAYMENTS = 'payments';
const ACCOUNTS = 'payout_accounts';
const DAY_MS = 24 * 60 * 60 * 1000;
const ORDER_MINUTES = 60;
/** Waiting for somebody to do something, so the post must stay as it is. */
const OPEN = ['held', 'disputed', 'releasing', 'refunding'];

const partnerFailed = (message) => ApiError.serviceUnavailable(message);

let tablesReady = false;
/** Off without keys, and off without tables: money records may never live in memory. */
export async function paymentsEnabled() {
  if (!isCashfreeConfigured) return false;
  tablesReady ||= (await db.hasTable(PAYMENTS)) && (await db.hasTable(ACCOUNTS));
  if (!tablesReady) console.error('[payments] Off: run db/migrations/2026-12-31_payments.sql first');
  return tablesReady;
}

async function assertEnabled() {
  if (!(await paymentsEnabled())) throw ApiError.serviceUnavailable('Online payments are not available right now');
}

/* ------------------------------------------------------------------ payouts */

const vendorIdOf = (userId) => `sb_${userId.replace(/-/g, '')}`;
const maskUpi = (upi) => upi.replace(/^(.{0,2}).*(@.*)$/, '$1•••$2');

export const publicAccount = (account) =>
  account && {
    status: account.status === 'ACTIVE' ? 'ready' : ['BLOCKED', 'DELETED'].includes(account.status) ? 'blocked' : 'checking',
    destination: account.destination,
  };

/** The student's payout account. Asks Cashfree again until it is approved. */
export async function getPayoutAccount(userId) {
  const account = await db.findOne(ACCOUNTS, { user_id: userId });
  if (!account || account.status === 'ACTIVE') return account;
  return refreshAccount(account);
}

async function refreshAccount(account) {
  try {
    const { status } = await cashfree.getVendor(account.vendor_id);
    if (!status || status === account.status) return account;
    return (await db.update(ACCOUNTS, { user_id: account.user_id }, { status, updated_at: new Date().toISOString() })) ?? account;
  } catch {
    return account;
  }
}

/** Sends a student's payout details to Cashfree. Only a masked destination is kept here. */
export async function savePayoutAccount(user, details) {
  await assertEnabled();
  const vendorId = vendorIdOf(user.id);
  const vendor = {
    status: 'ACTIVE',
    name: details.name,
    email: user.email,
    phone: details.phone,
    verify_account: true,
    // Lets the student add a missing document with Cashfree directly
    dashboard_access: true,
    schedule_option: 1,
    ...(details.upi
      ? { upi: { vpa: details.upi, account_holder: details.name } }
      : { bank: { account_number: details.account_number, account_holder: details.name, ifsc: details.ifsc } }),
    kyc_details: {
      account_type: 'INDIVIDUAL',
      business_type: env.cashfree.vendorCategory,
      pan: details.pan,
      [details.id_type]: details.id_number,
    },
  };

  const known = await db.findOne(ACCOUNTS, { user_id: user.id });
  let result;
  try {
    if (known) {
      result = await cashfree.updateVendor(vendorId, vendor);
    } else {
      result = await cashfree.createVendor({ vendor_id: vendorId, ...vendor }).catch((err) => {
        // An earlier try reached Cashfree but was never saved here
        if (err.status === 409 || /already|exist/i.test(`${err.code} ${err.message}`)) return cashfree.updateVendor(vendorId, vendor);
        throw err;
      });
    }
  } catch (err) {
    if (err.status >= 400 && err.status < 500 && ![401, 403, 429].includes(err.status)) {
      throw ApiError.badRequest(`Cashfree did not accept these details: ${err.message}`);
    }
    throw partnerFailed('Cashfree could not be reached. Nothing was saved. Please try again in a few minutes.');
  }

  const row = {
    status: result.status ?? '',
    destination: details.upi ? maskUpi(details.upi) : `Bank account ending ${details.account_number.slice(-4)}`,
    updated_at: new Date().toISOString(),
  };
  return (
    (await db.update(ACCOUNTS, { user_id: user.id }, row)) ??
    (await db.insert(ACCOUNTS, { user_id: user.id, vendor_id: vendorId, ...row }))
  );
}

/* ----------------------------------------------------------------- payments */

/** Moves a payment on, but only from one of the statuses in `from`. Null when somebody else was faster. */
async function move(payment, from, status, patch = {}) {
  const now = new Date().toISOString();
  for (const expected of from) {
    const moved = await db.update(PAYMENTS, { id: payment.id, status: expected }, { ...patch, status, status_at: now, updated_at: now });
    if (moved) return moved;
  }
  return null;
}

const reload = (payment) => db.findOne(PAYMENTS, { id: payment.id });
const inDays = (days, start = Date.now()) => new Date(start + days * DAY_MS);

/** Five days after the deadline, but at least a week, and always leaving room for a dispute. */
export function holdDate(deadline, start = Date.now()) {
  const untilDeadline = deadline ? (new Date(deadline).getTime() - start) / DAY_MS : 0;
  return inDays(Math.min(Math.max(untilDeadline + 5, 7), env.cashfree.maxHoldDays - 5), start);
}

export function quote(listing, bid) {
  const amount = Number(bid.amount);
  const fee = Math.round(amount * env.cashfree.feePercent) / 100;
  return { amount, fee, total: Math.round((amount + fee) * 100) / 100, hold_until: holdDate(listing.deadline).toISOString() };
}

/** Tells Cashfree how long to hold the worker's share. */
async function keepHeld(payment, date) {
  try {
    await cashfree.setPayoutDate(payment.order_id, payment.vendor_id, date);
  } catch {
    return payment; // Tried again the next time anybody looks at the payment
  }
  const current = await reload(payment);
  if (['releasing', 'released'].includes(current.status)) {
    // It was released while we were asking, so our later date must not stand
    await cashfree.setPayoutDate(payment.order_id, payment.vendor_id, new Date()).catch(() => {});
    return current;
  }
  return (await db.update(PAYMENTS, { id: payment.id }, { hold_until: date.toISOString(), hold_confirmed: true })) ?? current;
}

/** Cashfree has the money. Keep it for this task, or send it back if the task can no longer take it. */
async function accept(payment) {
  const paid = { paid_at: new Date().toISOString() };
  const listing = payment.listing_id && (await db.findOne(TABLES.listings, { id: payment.listing_id }));
  const others = listing ? await db.findMany(PAYMENTS, { listing_id: listing.id }, { limit: 100 }) : [];
  const alreadyPaid = others.some((p) => p.id !== payment.id && (OPEN.includes(p.status) || p.status === 'released'));
  const wanted = listing?.status === 'in_progress' && listing.accepted_bid_id === payment.bid_id && !alreadyPaid;

  if (wanted) {
    const until = holdDate(listing.deadline);
    try {
      const held = await move(payment, ['created', 'expired'], 'held', { ...paid, hold_until: until.toISOString() });
      return held ? keepHeld(held, until) : reload(payment);
    } catch (err) {
      // The database allows one live payment per task. A second one goes back.
      if (err.dbCode !== '23505') throw err;
    }
  }
  const back = await move(payment, ['created', 'expired'], 'refunding', {
    ...paid,
    note: alreadyPaid ? 'This task was already paid' : 'This task was no longer open for payment',
  });
  return back ? sendRefund(back) : reload(payment);
}

const refundIdOf = (payment) => `rf${payment.id.replace(/-/g, '')}${payment.refund_attempt ?? 1}`;

/** Creates the refund, or reads it if it exists. Safe to repeat: the refund ID stays the same. */
async function sendRefund(payment) {
  const refundId = refundIdOf(payment);
  let refund;
  try {
    refund = await cashfree.getRefund(payment.order_id, refundId).catch((err) => {
      if (err.status !== 404) throw err;
      return cashfree.createRefund(payment.order_id, {
        refund_amount: Number(payment.total),
        refund_id: refundId,
        refund_note: 'SkillBridge task refund',
        refund_splits: [{ vendor_id: payment.vendor_id, amount: Number(payment.amount) }],
      });
    });
  } catch (err) {
    // Without an answer the refund may exist, so it stays "refunding" and is checked again later
    if (err.status < 400 || err.status >= 500 || err.status === 429) return payment;
    return (await move(payment, ['refunding'], 'disputed', { dispute_reason: payment.dispute_reason || 'The refund could not be sent', note: 'Cashfree refused the refund' })) ?? reload(payment);
  }
  if (refund.refund_status === 'SUCCESS') {
    return (await move(payment, ['refunding'], 'refunded')) ?? reload(payment);
  }
  if (['CANCELLED', 'REJECTED'].includes(refund.refund_status)) {
    return (
      (await move(payment, ['refunding'], 'disputed', {
        refund_attempt: (payment.refund_attempt ?? 1) + 1,
        dispute_reason: payment.dispute_reason || 'The refund did not go through',
        note: 'Cashfree cancelled the refund',
      })) ?? reload(payment)
    );
  }
  return payment;
}

/** Brings one payment up to date with Cashfree. */
export async function sync(payment, { force = false } = {}) {
  if (payment.status === 'created' || (force && payment.status === 'expired')) {
    let order;
    try {
      order = await cashfree.getOrder(payment.order_id);
    } catch (err) {
      // Cashfree never received this order, so nobody can pay it any more
      const old = Date.now() - new Date(payment.created_at).getTime() > ORDER_MINUTES * 60_000;
      return err.status === 404 && old ? ((await move(payment, ['created'], 'expired')) ?? reload(payment)) : payment;
    }
    if (order.order_status === 'PAID') {
      if (Number(order.order_amount) !== Number(payment.total) || order.order_currency !== 'INR') {
        console.error('[payments] The amount paid does not match the order', payment.order_id);
        return payment;
      }
      return accept(payment);
    }
    if (['EXPIRED', 'TERMINATED'].includes(order.order_status)) return (await move(payment, ['created'], 'expired')) ?? reload(payment);
    return payment;
  }
  if (payment.status === 'refunding') return sendRefund(payment);
  if (['held', 'disputed'].includes(payment.status)) {
    // Cashfree pays the worker by itself on this date
    if (new Date(payment.hold_until) <= new Date()) {
      return (await move(payment, [payment.status], 'released', { note: 'Released on the date shown' })) ?? reload(payment);
    }
    if (!payment.hold_confirmed) return keepHeld(payment, new Date(payment.hold_until));
  }
  return payment;
}

/** The payment that matters for a task: a live one first, then the newest. */
export async function paymentForListing(listingId) {
  const rows = await db.findMany(PAYMENTS, { listing_id: listingId }, { limit: 100 });
  const synced = [];
  for (const row of rows) synced.push(await sync(row));
  const live = synced.find((p) => OPEN.includes(p.status) || p.status === 'released');
  return live ?? synced.find((p) => p.status !== 'expired') ?? null;
}

/** Stops a change that would leave somebody's money hanging. */
export async function assertNoOpenPayment(listingId) {
  const rows = await db.findMany(PAYMENTS, { listing_id: listingId }, { limit: 100 });
  if (rows.some((p) => OPEN.includes(p.status))) {
    throw ApiError.conflict('Money for this task is being held. Release or refund the payment first.');
  }
}

export async function hasOnlinePayment(listingId) {
  const rows = await db.findMany(PAYMENTS, { listing_id: listingId }, { limit: 100 });
  return rows.some((p) => OPEN.includes(p.status) || p.status === 'released');
}

/** Opens a Cashfree order for a task and returns what the checkout needs. */
export async function startPayment({ user, listing, bid, phone, returnUrl }) {
  await assertEnabled();
  if (listing.status !== 'in_progress') throw ApiError.conflict('You can pay online while the task is in progress');

  const current = await paymentForListing(listing.id);
  if (current && (OPEN.includes(current.status) || current.status === 'released')) throw ApiError.conflict('This task is already paid online');

  const account = await getPayoutAccount(bid.bidder_id);
  if (account?.status !== 'ACTIVE') throw ApiError.conflict('This student has not finished setting up online payments yet');

  const price = quote(listing, bid);
  if (current?.status === 'created' && Number(current.total) === price.total && current.bid_id === bid.id && current.vendor_id === account.vendor_id) {
    const order = await cashfree.getOrder(current.order_id).catch(() => null);
    const minutesLeft = order ? (new Date(order.order_expiry_time) - Date.now()) / 60000 : 0;
    if (order?.order_status === 'ACTIVE' && minutesLeft > 10) return { session: order.payment_session_id, payment: current };
  }

  // Saved before Cashfree knows about it, so a payment can never arrive for an unknown order
  const payment = await db.insert(PAYMENTS, {
    listing_id: listing.id,
    listing_title: listing.title,
    bid_id: bid.id,
    payer_id: user.id,
    payee_id: bid.bidder_id,
    vendor_id: account.vendor_id,
    order_id: `sb_${randomUUID().replace(/-/g, '')}`,
    amount: price.amount,
    fee: price.fee,
    total: price.total,
    status: 'created',
    status_at: new Date().toISOString(),
    refund_attempt: 1,
    hold_confirmed: false,
  });
  try {
    const order = await cashfree.createOrder({
      order_id: payment.order_id,
      order_amount: price.total,
      order_currency: 'INR',
      customer_details: { customer_id: user.id.replace(/-/g, ''), customer_phone: phone },
      order_meta: { return_url: returnUrl },
      order_expiry_time: new Date(Date.now() + ORDER_MINUTES * 60_000).toISOString(),
      order_note: 'SkillBridge student task',
      order_splits: [{ vendor_id: account.vendor_id, amount: price.amount }],
    });
    return { session: order.payment_session_id, payment };
  } catch (err) {
    if (err.status) await move(payment, ['created'], 'expired', { note: 'The order was not created' });
    throw partnerFailed('The payment page could not be opened. You have not been charged. Please try again.');
  }
}

/** Pays the worker, then closes the task. */
export async function release(payment) {
  const moving = await move(payment, ['held', 'disputed', 'releasing'], 'releasing');
  if (!moving) throw ApiError.conflict('This payment can no longer be released');
  try {
    await cashfree.setPayoutDate(payment.order_id, payment.vendor_id, new Date());
  } catch {
    await move(payment, ['releasing'], payment.status === 'disputed' ? 'disputed' : 'held');
    throw partnerFailed('Cashfree did not confirm the release. The money is still held. Please try again.');
  }
  const released = (await move(payment, ['releasing'], 'released')) ?? (await reload(payment));
  if (payment.listing_id) {
    await db.update(TABLES.listings, { id: payment.listing_id, status: 'in_progress' }, { status: 'completed' });
  }
  return released;
}

export async function refund(payment, note = '') {
  const moving = await move(payment, ['held', 'disputed'], 'refunding', { note });
  if (!moving) throw ApiError.conflict('This payment can no longer be refunded');
  return sendRefund(moving);
}

/** Stops the automatic release for as long as Cashfree allows, so staff can decide. */
export async function dispute(payment, userId, reason) {
  const until = inDays(env.cashfree.maxHoldDays, new Date(payment.paid_at).getTime());
  const disputed = await move(payment, ['held'], 'disputed', {
    dispute_reason: reason,
    disputed_by: userId,
    hold_until: until.toISOString(),
    hold_confirmed: false,
  });
  if (!disputed) throw ApiError.conflict('This payment can no longer be reported');
  return keepHeld(disputed, until);
}

/** A signed message from Cashfree. It is only a hint: the answer always comes from their API. */
export async function handleWebhook(event) {
  const data = event?.data ?? {};
  const vendorId = data.merchant_vendor_id;
  if (vendorId) {
    const account = await db.findOne(ACCOUNTS, { vendor_id: String(vendorId) });
    if (account) await refreshAccount(account);
    return;
  }
  const orderId = data.order?.order_id ?? data.refund?.order_id;
  if (!orderId) return;
  const payment = await db.findOne(PAYMENTS, { order_id: String(orderId) });
  if (payment) await sync(payment, { force: true });
}

export const publicPayment = (payment) =>
  payment && {
    id: payment.id,
    amount: Number(payment.amount),
    fee: Number(payment.fee),
    total: Number(payment.total),
    status: payment.status,
    paid_at: payment.paid_at ?? null,
    status_at: payment.status_at,
    hold_until: payment.hold_until ?? null,
    hold_confirmed: Boolean(payment.hold_confirmed),
    dispute_reason: payment.dispute_reason ?? '',
    disputed_by: payment.disputed_by ?? null,
    note: payment.note ?? '',
  };
