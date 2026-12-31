import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { db, TABLES } from '../../db/index.js';
import { paymentLimiter } from '../../middleware/rateLimiter.js';
import { requirePermission } from '../../middleware/requireAdmin.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { isFromCashfree } from '../../services/cashfree.js';
import * as premium from '../../services/premiumService.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { logAction } from '../../utils/audit.js';
import { viewsLastMonth } from '../../utils/profileViews.js';

const router = Router();
const { publicPurchase } = premium;

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
const id = z.string().uuid();

/** GET /api/payments/config - whether Premium is on, and what it costs. Open to visitors. */
router.get(
  '/config',
  asyncHandler(async (_req, res) => {
    res.json(await premium.premiumConfig());
  })
);

/** POST /api/payments/webhook - messages from Cashfree. The signature is the only way in. */
router.post(
  '/webhook',
  asyncHandler(async (req, res) => {
    if (!isFromCashfree(req.rawBody, req.headers['x-webhook-timestamp'], req.headers['x-webhook-signature'])) {
      throw ApiError.unauthorized('Unknown sender');
    }
    // An error here answers 500, and Cashfree sends the message again later
    await premium.handleWebhook(req.body);
    res.json({ received: true });
  })
);

/** GET /api/payments/mine - the student's pass and what they bought. */
router.get(
  '/mine',
  requireAuth,
  asyncHandler(async (req, res) => {
    if (!(await premium.premiumEnabled())) return res.json({ enabled: false, premium_until: null, credits: 0, views: null, purchases: [] });
    const active = premium.isPremium(req.user);
    const [credits, views, rows] = await Promise.all([
      premium.creditsLeft(req.user),
      active ? viewsLastMonth(req.user.id) : null,
      db.findMany('purchases', { user_id: req.user.id }, { limit: 50 }),
    ]);
    return res.json({
      enabled: true,
      premium_until: active ? req.user.premium_until : null,
      credits,
      views,
      purchases: rows.filter((p) => p.paid_at).map(publicPurchase),
    });
  })
);

const orderSchema = z
  .object({ product: z.enum(['boost', 'urgent', 'pass']), listing_id: id.optional() })
  .refine((o) => (o.product === 'pass') === !o.listing_id, { path: ['listing_id'], message: 'Choose the post to promote' });

async function readOrder(req) {
  const { product, listing_id: listingId } = orderSchema.parse(req.body);
  const listing = listingId ? await db.findOne(TABLES.listings, { id: listingId }) : null;
  if (listingId && !listing) throw ApiError.notFound('This post was not found');
  return { user: req.user, product, listing };
}

/** POST /api/payments/orders - start paying for something. */
router.post(
  '/orders',
  requireAuth,
  paymentLimiter,
  asyncHandler(async (req, res) => {
    const order = await readOrder(req);
    const number = z.object({ phone }).parse(req.body).phone;
    const site = env.corsOrigin.includes(req.headers.origin) ? req.headers.origin : env.corsOrigin[0];
    const { session, purchase } = await premium.startPurchase({ ...order, phone: number, returnUrl: `${site}/payment/return` });
    res.status(201).json({ session_id: session, mode: env.cashfree.mode, purchase: publicPurchase(purchase) });
  })
);

/** POST /api/payments/credit - promote a post with the pass. */
router.post(
  '/credit',
  requireAuth,
  paymentLimiter,
  asyncHandler(async (req, res) => {
    const order = await readOrder(req);
    if (order.product === 'pass') throw ApiError.badRequest('Choose the post to promote');
    res.status(201).json({ purchase: publicPurchase(await premium.spendCredit(order)) });
  })
);

/** GET /api/payments/orders/:id - did my payment arrive? */
router.get(
  '/orders/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const purchase = await db.findOne('purchases', { id: id.parse(req.params.id) });
    if (purchase?.user_id !== req.user.id) throw ApiError.notFound('Payment not found');
    res.json({ purchase: publicPurchase(await premium.sync(purchase)) });
  })
);

/** GET /api/payments/admin/all - everything that was paid for. */
router.get(
  '/admin/all',
  requireAuth,
  requirePermission('payments'),
  asyncHandler(async (_req, res) => {
    if (!(await premium.premiumEnabled())) return res.json({ enabled: false, purchases: [] });
    const rows = (await db.findMany('purchases', {}, { limit: 500 })).filter((p) => p.paid_at);
    const people = await db.findByIds(TABLES.users, [...new Set(rows.map((p) => p.user_id).filter(Boolean))], 'id, full_name');
    const names = new Map(people.map((u) => [u.id, u.full_name || 'Student']));
    return res.json({
      enabled: true,
      mode: env.cashfree.mode,
      purchases: rows.map((p) => ({ ...publicPurchase(p), order_id: p.order_id, note: p.note, buyer: { id: p.user_id, name: names.get(p.user_id) ?? 'Deleted account' } })),
    });
  })
);

/** POST /api/payments/admin/:id/decide - give money back, or ask Cashfree again. */
router.post(
  '/admin/:id/decide',
  requireAuth,
  requirePermission('payments'),
  asyncHandler(async (req, res) => {
    const { decision } = z.object({ decision: z.enum(['refund', 'check']) }).parse(req.body);
    const purchase = await db.findOne('purchases', { id: id.parse(req.params.id) });
    if (!purchase) throw ApiError.notFound('Payment not found');
    const result = decision === 'refund' ? await premium.refund(purchase, 'Refunded by staff') : await premium.sync(purchase, { force: true });
    if (decision === 'refund') await logAction(req, 'payment.refund', `${publicPurchase(purchase).name} ₹${purchase.amount}`, purchase.order_id);
    res.json({ purchase: publicPurchase(result) });
  })
);

export default router;
