import { randomUUID } from 'node:crypto';
import { env, isPremiumSwitchedOn } from '../config/env.js';
import { db, TABLES } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';
import * as cashfree from './cashfree.js';
import { notifyCollege } from './pushService.js';

/**
 * The paid extras of SkillBridge. This money belongs to the owner of the site.
 * Students still pay each other for tasks directly, and nothing here touches that.
 *
 *   created -> paid -> refunding -> refunded
 *           -> expired
 *
 *  - Prices come from this file, never from the browser.
 *  - A purchase counts only after Cashfree's own API says it is paid. The browser coming
 *    back and the webhook are only reasons to ask.
 *  - What somebody has is always worked out from all their paid purchases, so doing it
 *    twice, or two payments at the same moment, cannot add or lose time.
 */
export const PRODUCTS = {
  boost: { name: 'Boost', price: 19, hours: 24 },
  urgent: { name: 'Urgent', price: 5 },
  pass: { name: 'Premium pass', price: 49, days: 30, credits: 5 },
};
const PURCHASES = 'purchases';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const ORDER_MINUTES = 60;
/** A pass can be renewed in its last week. */
const RENEW_DAYS = 7;

const time = (value) => (value ? new Date(value).getTime() : 0);
export const isPremium = (user) => time(user?.premium_until) > Date.now();
export const isBoosted = (listing) => time(listing?.boosted_until) > Date.now();

let ready = false;
/** Off without the switch and the keys, and off without tables: records of money may never live in memory. */
export async function premiumEnabled() {
  if (!isPremiumSwitchedOn) return false;
  ready ||=
    (await db.hasTable(PURCHASES)) &&
    (await db.hasColumn(TABLES.listings, 'boosted_until')) &&
    (await db.hasColumn(TABLES.users, 'premium_until'));
  if (!ready) console.error('[premium] Off: run db/migrations/2026-12-31_quick_picks_alerts_premium.sql first');
  return ready;
}

async function assertEnabled() {
  if (!(await premiumEnabled())) throw ApiError.serviceUnavailable('Premium is not available right now');
}

/** Moves a purchase on, but only from one of the statuses in `from`. Null when another request was faster. */
async function move(purchase, from, status, patch = {}) {
  for (const expected of from) {
    const moved = await db.update(PURCHASES, { id: purchase.id, status: expected }, { ...patch, status, updated_at: new Date().toISOString() });
    if (moved) return moved;
  }
  return null;
}
const reload = (purchase) => db.findOne(PURCHASES, { id: purchase.id });

/** Puts paid periods one after the other: buying early adds time instead of wasting it. */
function periods(purchases, length) {
  let end = 0;
  return purchases
    .filter((p) => p.status === 'paid')
    .sort((a, b) => time(a.paid_at) - time(b.paid_at))
    .map((p) => {
      const start = Math.max(end, time(p.paid_at));
      end = start + length;
      return { start, end };
    });
}
const lastEnd = (list) => (list.length ? new Date(list.at(-1).end).toISOString() : null);

async function passPeriods(userId) {
  return periods(await db.findMany(PURCHASES, { user_id: userId, product: 'pass' }, { limit: 200 }), PRODUCTS.pass.days * DAY_MS);
}

/** Gives a paid purchase its effect, or takes it away after a refund. Safe to repeat. */
async function apply(purchase) {
  if (purchase.product === 'pass') {
    if (purchase.user_id) await db.update(TABLES.users, { id: purchase.user_id }, { premium_until: lastEnd(await passPeriods(purchase.user_id)) });
  } else if (purchase.listing_id) {
    const bought = await db.findMany(PURCHASES, { listing_id: purchase.listing_id, product: purchase.product }, { limit: 200 });
    const listing = await db.findOne(TABLES.listings, { id: purchase.listing_id });
    const paid = bought.some((p) => p.status === 'paid');
    const until = purchase.product === 'boost' ? lastEnd(periods(bought, PRODUCTS.boost.hours * HOUR_MS)) : paid ? listing?.deadline : null;
    if (listing) await db.update(TABLES.listings, { id: listing.id }, { boosted_until: until });
  }
  return (await db.update(PURCHASES, { id: purchase.id }, { applied: true })) ?? purchase;
}

/** Why this post cannot be promoted now, or an empty string. */
export function promoteProblem(listing, product) {
  if (product === 'urgent' && !listing.is_quick) return 'Only quick tasks can be marked as urgent';
  if (product === 'boost' && listing.is_quick) return 'Quick tasks cannot be boosted. Mark it as urgent instead.';
  if (listing.status !== 'open' || (listing.deadline && time(listing.deadline) <= Date.now())) return 'This post is not open any more';
  return '';
}

async function assertCanGet(user, product, listing) {
  if (product === 'pass') {
    if (time(user.premium_until) - Date.now() > RENEW_DAYS * DAY_MS) throw ApiError.conflict('Your pass is still running. You can renew it in its last week.');
    return;
  }
  if (!listing || listing.owner_id !== user.id) throw ApiError.forbidden('Only the person who posted this can promote it');
  const problem = promoteProblem(listing, product);
  if (problem) throw ApiError.conflict(problem);
  if (isBoosted(listing)) throw ApiError.conflict('This post is already promoted');
}

/** Tells classmates once more about a quick task that is now urgent. */
async function announce(purchase) {
  if (purchase.product !== 'urgent') return;
  const listing = await db.findOne(TABLES.listings, { id: purchase.listing_id });
  if (!listing) return;
  await notifyCollege(listing.college_id, [listing.owner_id], {
    type: 'quick_task',
    title: `Urgent, ₹${listing.budget}: ${listing.title}`,
    body: listing.description || 'Tap to pick this task',
    url: `/listings/${listing.id}`,
    until: listing.deadline,
  });
}

/** Cashfree has the money. Hand over what was bought, or send the money back if that is no longer possible. */
async function accept(purchase) {
  const paidAt = new Date().toISOString();
  if (purchase.product !== 'pass') {
    const listing = purchase.listing_id && (await db.findOne(TABLES.listings, { id: purchase.listing_id }));
    const twice = purchase.product === 'urgent' && isBoosted(listing);
    if (!listing || twice || promoteProblem(listing, purchase.product)) {
      const back = await move(purchase, ['created', 'expired'], 'refunding', { paid_at: paidAt, note: twice ? 'Paid twice' : 'The post was closed before the payment arrived' });
      return back ? sendRefund(back) : reload(purchase);
    }
  }
  const paid = await move(purchase, ['created', 'expired'], 'paid', { paid_at: paidAt });
  if (!paid) return reload(purchase);
  const done = await apply(paid);
  await announce(done);
  return done;
}

const refundIdOf = (purchase) => `rf${purchase.id.replace(/-/g, '')}`;

/** Creates the refund, or reads it if it exists. Safe to repeat: the refund ID stays the same. */
async function sendRefund(purchase) {
  const refundId = refundIdOf(purchase);
  let refund;
  try {
    refund = await cashfree.getRefund(purchase.order_id, refundId).catch((err) => {
      if (err.status !== 404) throw err;
      return cashfree.createRefund(purchase.order_id, { refund_amount: purchase.amount, refund_id: refundId, refund_note: 'SkillBridge refund' });
    });
  } catch {
    // Stays "refunding" and is tried again the next time anybody looks at it
    return purchase;
  }
  if (refund.refund_status === 'SUCCESS') return (await move(purchase, ['refunding'], 'refunded')) ?? reload(purchase);
  if (['CANCELLED', 'REJECTED'].includes(refund.refund_status)) {
    return (await db.update(PURCHASES, { id: purchase.id }, { note: 'Cashfree did not carry out the refund. Do it in their dashboard.' })) ?? purchase;
  }
  return purchase;
}

/** Brings one purchase up to date with Cashfree. */
export async function sync(purchase, { force = false } = {}) {
  if (purchase.status === 'created' || (force && purchase.status === 'expired')) {
    let order;
    try {
      order = await cashfree.getOrder(purchase.order_id);
    } catch (err) {
      // Cashfree never received this order, so nobody can pay it any more
      const old = Date.now() - time(purchase.created_at) > ORDER_MINUTES * 60_000;
      return err.status === 404 && old ? ((await move(purchase, ['created'], 'expired')) ?? reload(purchase)) : purchase;
    }
    if (order.order_status === 'PAID') {
      if (Number(order.order_amount) !== Number(purchase.amount) || order.order_currency !== 'INR') {
        console.error('[premium] The amount paid does not match the order', purchase.order_id);
        return purchase;
      }
      return accept(purchase);
    }
    if (['EXPIRED', 'TERMINATED'].includes(order.order_status)) return (await move(purchase, ['created'], 'expired')) ?? reload(purchase);
    return purchase;
  }
  if (purchase.status === 'refunding') return sendRefund(purchase);
  // The server stopped between the payment and handing it over
  if (purchase.status === 'paid' && !purchase.applied) return apply(purchase);
  return purchase;
}

/** Opens a Cashfree order and returns what the checkout needs. */
export async function startPurchase({ user, product, listing, phone, returnUrl }) {
  await assertEnabled();
  await assertCanGet(user, product, listing);

  const mine = await db.findMany(PURCHASES, { user_id: user.id, product, status: 'created' }, { limit: 20 });
  for (const earlier of mine.filter((p) => (p.listing_id ?? null) === (listing?.id ?? null))) {
    const current = await sync(earlier);
    if (current.status === 'paid') throw ApiError.conflict('You have already paid for this');
    if (current.status !== 'created') continue;
    const order = await cashfree.getOrder(current.order_id).catch(() => null);
    const minutesLeft = order ? (time(order.order_expiry_time) - Date.now()) / 60_000 : 0;
    if (order?.order_status === 'ACTIVE' && minutesLeft > 10 && current.amount === PRODUCTS[product].price) {
      return { session: order.payment_session_id, purchase: current };
    }
  }

  // Saved before Cashfree knows about it, so a payment can never arrive for an unknown order
  const id = randomUUID();
  const purchase = await db.insert(PURCHASES, {
    id,
    user_id: user.id,
    listing_id: listing?.id ?? null,
    product,
    amount: PRODUCTS[product].price,
    title: listing?.title ?? '',
    order_id: `sb_${id.replace(/-/g, '')}`,
    status: 'created',
    applied: false,
    note: '',
  });
  try {
    const order = await cashfree.createOrder({
      order_id: purchase.order_id,
      order_amount: purchase.amount,
      order_currency: 'INR',
      customer_details: { customer_id: user.id.replace(/-/g, ''), customer_phone: phone },
      order_meta: { return_url: `${returnUrl}?purchase=${purchase.id}` },
      order_expiry_time: new Date(Date.now() + ORDER_MINUTES * 60_000).toISOString(),
      order_note: `SkillBridge ${PRODUCTS[product].name}`,
    });
    return { session: order.payment_session_id, purchase };
  } catch (err) {
    if (err.status) await move(purchase, ['created'], 'expired', { note: 'The order was not created' });
    throw ApiError.serviceUnavailable('The payment page could not be opened. You have not been charged. Please try again.');
  }
}

/** Free promotions left in the current 30 days of the pass. */
export async function creditsLeft(user) {
  if (!isPremium(user)) return 0;
  const now = Date.now();
  const current = (await passPeriods(user.id)).find((p) => p.start <= now && now < p.end);
  if (!current) return 0;
  const recent = await db.findMany(PURCHASES, { user_id: user.id, amount: 0 }, { limit: 50 });
  return Math.max(0, PRODUCTS.pass.credits - recent.filter((p) => time(p.paid_at) >= current.start).length);
}

/** Promotes a post with the pass, without paying again. */
export async function spendCredit({ user, product, listing }) {
  await assertEnabled();
  await assertCanGet(user, product, listing);
  if (!(await creditsLeft(user))) throw ApiError.forbidden('You have no free promotions left');
  const purchase = await db.insert(PURCHASES, {
    user_id: user.id,
    listing_id: listing.id,
    product,
    amount: 0,
    title: listing.title,
    order_id: null,
    status: 'paid',
    applied: false,
    note: 'Part of the pass',
    paid_at: new Date().toISOString(),
  });
  const done = await apply(purchase);
  await announce(done);
  return done;
}

/** Staff give the money back, which also ends what was bought. */
export async function refund(purchase, note) {
  if (!purchase.amount) throw ApiError.conflict('This was part of a pass, so there is nothing to refund');
  const moving = await move(purchase, ['paid'], 'refunding', { note });
  if (!moving) throw ApiError.conflict('Only a paid purchase can be refunded');
  await apply(moving);
  return sendRefund(moving);
}

/** A signed message from Cashfree. It is only a hint: the answer always comes from their API. */
export async function handleWebhook(event) {
  const orderId = event?.data?.order?.order_id ?? event?.data?.refund?.order_id;
  if (!orderId || !(await premiumEnabled())) return;
  const purchase = await db.findOne(PURCHASES, { order_id: String(orderId) });
  if (purchase) await sync(purchase, { force: true });
}

export const publicPurchase = (p) => ({
  id: p.id,
  product: p.product,
  name: PRODUCTS[p.product].name,
  amount: p.amount,
  title: p.title,
  listing_id: p.listing_id,
  status: p.status,
  paid_at: p.paid_at ?? null,
  created_at: p.created_at,
});

/** What the site may offer. Open to visitors. */
export async function premiumConfig() {
  const enabled = await premiumEnabled();
  return { enabled, mode: env.cashfree.mode, products: enabled ? PRODUCTS : {} };
}
