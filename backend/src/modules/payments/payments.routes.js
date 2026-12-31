import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.js';
import { db, TABLES } from '../../db/index.js';
import { paymentLimiter } from '../../middleware/rateLimiter.js';
import { requirePermission } from '../../middleware/requireAdmin.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { isFromCashfree } from '../../services/cashfree.js';
import * as payments from '../../services/paymentsService.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { logAction } from '../../utils/audit.js';

const router = Router();
const { publicAccount, publicPayment } = payments;

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a 10-digit Indian mobile number');
const upper = (pattern, message) => z.string().trim().toUpperCase().regex(pattern, message);

const payoutSchema = z
  .object({
    name: z.string().trim().regex(/^[A-Za-z][A-Za-z ./&-]{2,99}$/, 'Use the name on your bank account, in English letters'),
    phone,
    upi: z.string().trim().max(100).regex(/^[\w.-]+@[\w.]+$/, 'A UPI ID looks like name@bank').optional(),
    account_number: z.string().trim().regex(/^\d{6,18}$/, 'Enter the account number, digits only').optional(),
    ifsc: upper(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'An IFSC looks like HDFC0001234').optional(),
    pan: upper(/^[A-Z]{3}P[A-Z]\d{4}[A-Z]$/, 'Enter your own PAN, like ABCPE1234F'),
    id_type: z.enum(['driving_license', 'voter_id', 'passport_number']),
    id_number: upper(/^[A-Z0-9 /-]{6,20}$/, 'Check the number on your ID'),
    consent: z.literal(true, { errorMap: () => ({ message: 'Agree to send these details to Cashfree' }) }),
  })
  .refine((d) => Boolean(d.upi) !== Boolean(d.account_number && d.ifsc), {
    path: ['upi'],
    message: 'Give a UPI ID, or an account number with its IFSC',
  });

/** GET /api/payments/config - what the site may promise. Open to visitors. */
router.get(
  '/config',
  asyncHandler(async (_req, res) => {
    res.json({
      enabled: await payments.paymentsEnabled(),
      mode: env.cashfree.mode,
      fee_percent: env.cashfree.feePercent,
      max_hold_days: env.cashfree.maxHoldDays,
    });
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
    await payments.handleWebhook(req.body);
    res.json({ received: true });
  })
);

router.get(
  '/payout-account',
  requireAuth,
  asyncHandler(async (req, res) => {
    const enabled = await payments.paymentsEnabled();
    res.json({ enabled, account: enabled ? publicAccount(await payments.getPayoutAccount(req.user.id)) : null });
  })
);

router.put(
  '/payout-account',
  requireAuth,
  paymentLimiter,
  asyncHandler(async (req, res) => {
    const details = payoutSchema.parse(req.body);
    res.json({ account: publicAccount(await payments.savePayoutAccount(req.user, details)) });
  })
);

/** The task, its accepted bid and which side the caller is on. Nobody else may look. */
async function loadTask(listingId, userId) {
  const listing = await db.findOne(TABLES.listings, { id: listingId });
  if (!listing) throw ApiError.notFound('Listing not found');
  const bid =
    listing.mode === 'freelance' && listing.accepted_bid_id
      ? await db.findOne(TABLES.bids, { id: listing.accepted_bid_id, status: 'accepted' })
      : null;
  const role = listing.owner_id === userId ? 'payer' : bid?.bidder_id === userId ? 'payee' : null;
  if (!role) throw ApiError.forbidden('Only the two students working on this task can see its payment');
  return { listing, bid, role };
}

/** GET /api/payments/listings/:id - everything the payment card shows. */
router.get(
  '/listings/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listing, bid, role } = await loadTask(req.params.id, req.user.id);
    const enabled = await payments.paymentsEnabled();
    if (!enabled || !bid) return res.json({ enabled: false, role, payment: null });
    const payment = await payments.paymentForListing(listing.id);
    const account = publicAccount(await payments.getPayoutAccount(bid.bidder_id));
    return res.json({
      enabled,
      mode: env.cashfree.mode,
      role,
      payment: publicPayment(payment),
      quote: payments.quote(listing, bid),
      payee_ready: account?.status === 'ready',
    });
  })
);

/** POST /api/payments/listings/:id/order - the owner of the task starts paying. */
router.post(
  '/listings/:id/order',
  requireAuth,
  paymentLimiter,
  asyncHandler(async (req, res) => {
    const body = z.object({ phone }).parse(req.body);
    const { listing, bid, role } = await loadTask(req.params.id, req.user.id);
    if (role !== 'payer') throw ApiError.forbidden('Only the person who posted this task can pay for it');
    if (!bid) throw ApiError.conflict('Accept a bid before you pay');
    const site = env.corsOrigin.includes(req.headers.origin) ? req.headers.origin : env.corsOrigin[0];
    const { session, payment } = await payments.startPayment({
      user: req.user,
      listing,
      bid,
      phone: body.phone,
      returnUrl: `${site}/payment/return?task=${listing.id}`,
    });
    res.status(201).json({ session_id: session, mode: env.cashfree.mode, payment: publicPayment(payment) });
  })
);

/** Loads a payment for one of its two students. Others are told it does not exist. */
async function ownPayment(req) {
  const payment = await db.findOne('payments', { id: z.string().uuid().parse(req.params.id) });
  const role = payment?.payer_id === req.user.id ? 'payer' : payment?.payee_id === req.user.id ? 'payee' : null;
  if (!role) throw ApiError.notFound('Payment not found');
  return { payment, role };
}

/** POST /api/payments/:id/release - the payer is happy with the work. */
router.post(
  '/:id/release',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { payment, role } = await ownPayment(req);
    if (role !== 'payer') throw ApiError.forbidden('Only the person who paid can release the money');
    res.json({ payment: publicPayment(await payments.release(payment)) });
  })
);

/** POST /api/payments/:id/refund - the worker gives the money back. The payer has to ask or report. */
router.post(
  '/:id/refund',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { payment, role } = await ownPayment(req);
    if (role !== 'payee') throw ApiError.forbidden('Only the student doing the work can return the money. Report a problem instead.');
    res.json({ payment: publicPayment(await payments.refund(payment, 'Returned by the student')) });
  })
);

/** POST /api/payments/:id/dispute - either student asks SkillBridge to decide. */
router.post(
  '/:id/dispute',
  requireAuth,
  paymentLimiter,
  asyncHandler(async (req, res) => {
    const { reason } = z.object({ reason: z.string().trim().min(10, 'Tell us what went wrong').max(1000) }).parse(req.body);
    const { payment } = await ownPayment(req);
    res.json({ payment: publicPayment(await payments.dispute(payment, req.user.id, reason)) });
  })
);

/** GET /api/payments/admin/all - every payment that reached Cashfree, disputes first. */
router.get(
  '/admin/all',
  requireAuth,
  requirePermission('payments'),
  asyncHandler(async (_req, res) => {
    if (!(await payments.paymentsEnabled())) return res.json({ enabled: false, payments: [] });
    const rows = (await db.findMany('payments', {}, { limit: 500 })).filter((p) => p.paid_at);
    const ids = [...new Set(rows.flatMap((p) => [p.payer_id, p.payee_id]).filter(Boolean))];
    const names = new Map((await db.findByIds(TABLES.users, ids, 'id, full_name')).map((u) => [u.id, u.full_name || 'Student']));
    const list = rows.map((p) => ({
      ...publicPayment(p),
      order_id: p.order_id,
      listing_id: p.listing_id,
      listing_title: p.listing_title,
      payer: { id: p.payer_id, name: names.get(p.payer_id) ?? 'Deleted account' },
      payee: { id: p.payee_id, name: names.get(p.payee_id) ?? 'Deleted account' },
    }));
    list.sort((a, b) => (b.status === 'disputed') - (a.status === 'disputed'));
    return res.json({ enabled: true, mode: env.cashfree.mode, payments: list });
  })
);

/** POST /api/payments/admin/:id/decide - staff end a dispute, or bring a stuck payment up to date. */
router.post(
  '/admin/:id/decide',
  requireAuth,
  requirePermission('payments'),
  asyncHandler(async (req, res) => {
    const { decision } = z.object({ decision: z.enum(['release', 'refund', 'check']) }).parse(req.body);
    const payment = await db.findOne('payments', { id: z.string().uuid().parse(req.params.id) });
    if (!payment) throw ApiError.notFound('Payment not found');
    // Undisputed money belongs to the two students to settle
    if (decision !== 'check' && payment.status !== 'disputed') throw ApiError.conflict('Only a reported payment needs a decision');
    let result;
    if (decision === 'release') result = await payments.release(payment);
    else if (decision === 'refund') result = await payments.refund(payment, 'Refunded after a report');
    else if (payment.status === 'releasing') result = await payments.release(payment);
    else result = await payments.sync(payment, { force: true });
    if (decision !== 'check') await logAction(req, `payment.${decision}`, payment.listing_title, payment.order_id);
    res.json({ payment: publicPayment(result) });
  })
);

export default router;
