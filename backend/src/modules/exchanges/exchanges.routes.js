import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { withOwners } from '../../utils/listingCards.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanJoin, collegeFilter } from '../../utils/campus.js';
import { notifyUsers } from '../../services/pushService.js';

/**
 * Express API routes for exchanges module.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const router = Router();

const proposeSchema = z.object({
  listing_id: z.string().min(1),
  message: z.string().trim().min(5).max(500),
});

const editSchema = z.object({
  message: z.string().trim().min(5, 'Message must be at least 5 characters').max(500),
});

const normalise = (skill) => String(skill).trim().toLowerCase();

const isMissingEditedColumnError = (err) =>
  err?.dbCode === '42703' ||
  err?.dbCode === 'PGRST204' ||
  Boolean(err?.rawMessage?.includes('is_edited')) ||
  Boolean(err?.message?.includes('is_edited'));

const resolveEdited = (ex) =>
  typeof ex?.is_edited === 'boolean'
    ? ex.is_edited
    : typeof ex?.message === 'string' && ex.message.startsWith('[EDITED] ');

const cleanExchangeMessage = (msg) =>
  typeof msg === 'string' && msg.startsWith('[EDITED] ')
    ? msg.slice('[EDITED] '.length)
    : msg || '';

const normalizeExchange = (ex) => {
  if (!ex) return ex;
  return {
    ...ex,
    is_edited: resolveEdited(ex),
    message: cleanExchangeMessage(ex.message),
  };
};

/**
 * Matching engine (slide 7, week 6).
 *
 * A listing is a match when the swap works both ways: what they offer is what
 * you want, and what you offer is what they want. This is the naive version -
 * exact skill-name matching. Week 6 can widen it to synonyms or partial matches.
 */
router.get(
  '/matches',
  requireAuth,
  asyncHandler(async (req, res) => {
    const me = await db.findOne(TABLES.users, { id: req.user.id });
    if (!me) throw ApiError.unauthorized('User not found (please sign in again)');

    const iOffer = (me.skills_offered ?? []).map(normalise);
    const iWant = (me.skills_wanted ?? []).map(normalise);

    if (!iOffer.length || !iWant.length) {
      return res.json({
        matches: [],
        hint: 'Add at least one skill you can teach and one you want to learn to get matches.',
      });
    }

    const open = await db.findMany(
      TABLES.listings,
      { ...(await collegeFilter(req.user)), mode: 'exchange', status: 'open' },
      { limit: 200 }
    );

    const matches = open
      .filter((listing) => listing.owner_id !== req.user.id)
      .map((listing) => {
        const theyOffer = normalise(listing.skill_offered);
        const theyWant = normalise(listing.skill_wanted);
        const theyTeachWhatIWant = iWant.includes(theyOffer);
        const iTeachWhatTheyWant = iOffer.includes(theyWant);

        return {
          listing,
          theyTeachWhatIWant,
          iTeachWhatTheyWant,
          // 2 = a clean two-way swap, 1 = only one direction lines up.
          score: Number(theyTeachWhatIWant) + Number(iTeachWhatTheyWant),
        };
      })
      .filter((match) => match.score > 0)
      .sort((a, b) => b.score - a.score);

    // Cards show who posted each swap
    const listings = await withOwners(matches.map((match) => match.listing));
    res.json({ matches: matches.map((match, i) => ({ ...match, listing: listings[i] })) });
  })
);

/** GET /api/exchanges - swaps you are part of, either side. */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const [proposed, received] = await Promise.all([
      db.findMany(TABLES.exchanges, { proposer_id: req.user.id }, { limit: 100 }),
      db.findMany(TABLES.exchanges, { owner_id: req.user.id }, { limit: 100 }),
    ]);

    const combined = [...proposed, ...received];
    const listingCache = new Map();
    const userCache = new Map();

    const getListing = async (id) => {
      if (!id) return null;
      if (listingCache.has(id)) return listingCache.get(id);
      const found = await db.findOne(TABLES.listings, { id });
      const safe = found
        ? {
            id: found.id,
            title: found.title,
            skill_offered: found.skill_offered,
            skill_wanted: found.skill_wanted,
            status: found.status,
          }
        : null;
      listingCache.set(id, safe);
      return safe;
    };

    const getUser = async (id) => {
      if (!id) return null;
      if (userCache.has(id)) return userCache.get(id);
      const found = await db.findOne(TABLES.users, { id });
      const safe = found
        ? { id: found.id, full_name: found.full_name || 'Student', avatar_url: found.avatar_url || '' }
        : null;
      userCache.set(id, safe);
      return safe;
    };

    const exchanges = await Promise.all(
      combined.map(async (ex) => {
        const clean = normalizeExchange(ex);
        const otherId = clean.proposer_id === req.user.id ? clean.owner_id : clean.proposer_id;
        const [listing, other_user] = await Promise.all([getListing(clean.listing_id), getUser(otherId)]);
        return { ...clean, listing, other_user };
      })
    );

    exchanges.sort((a, b) => new Date(b.updated_at || b.created_at || 0) - new Date(a.updated_at || a.created_at || 0));

    res.json({ exchanges });
  })
);

/** POST /api/exchanges - propose a swap against an exchange listing. */
router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listing_id, message } = proposeSchema.parse(req.body);

    const listing = await db.findOne(TABLES.listings, { id: listing_id });
    if (!listing) throw ApiError.notFound('Listing not found');
    await assertCanJoin(req.user, listing);
    if (listing.mode !== 'exchange') throw ApiError.badRequest('That listing is not a skill exchange');
    if (listing.status !== 'open') throw ApiError.conflict('This listing is no longer open');
    if (listing.owner_id === req.user.id) {
      throw ApiError.forbidden('You cannot propose a swap on your own listing');
    }

    const existing = await db.findOne(TABLES.exchanges, {
      listing_id,
      proposer_id: req.user.id,
    });
    if (existing) {
      if (existing.status === 'accepted') {
        throw ApiError.conflict('Your swap proposal for this listing has already been accepted.');
      }
      if (existing.status === 'declined') {
        throw ApiError.conflict('Your previous swap proposal for this listing was declined.');
      }
      throw ApiError.conflict('You have already proposed a swap for this listing.');
    }

    const exchange = await db.insert(TABLES.exchanges, {
      listing_id,
      owner_id: listing.owner_id,
      proposer_id: req.user.id,
      message,
      status: 'pending',
    });
    await notifyUsers([listing.owner_id], { type: 'exchange_proposal', title: `${req.user.full_name || 'A student'} wants to swap skills`, body: listing.title, url: '/exchanges' });
    res.status(201).json({ exchange: normalizeExchange(exchange) });
  })
);

/** PATCH /api/exchanges/:id - proposer edits the message of their pending swap proposal. */
router.patch(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { message } = editSchema.parse(req.body);

    const exchange = await db.findOne(TABLES.exchanges, { id: req.params.id });
    if (!exchange) throw ApiError.notFound('Exchange not found');
    if (exchange.proposer_id !== req.user.id) {
      throw ApiError.forbidden('You can only edit your own swap proposals');
    }
    if (exchange.status !== 'pending') {
      throw ApiError.conflict('Cannot edit a swap proposal that is no longer pending');
    }

    const listing = await db.findOne(TABLES.listings, { id: exchange.listing_id });
    if (!listing || listing.status !== 'open') {
      throw ApiError.conflict('Cannot edit a swap proposal for a listing that is no longer open');
    }

    const now = new Date().toISOString();
    let updated;
    try {
      updated = await db.update(
        TABLES.exchanges,
        { id: exchange.id },
        { message, is_edited: true, updated_at: now }
      );
    } catch (err) {
      if (!isMissingEditedColumnError(err)) throw err;
      updated = await db.update(
        TABLES.exchanges,
        { id: exchange.id },
        { message: `[EDITED] ${message}`, updated_at: now }
      );
    }

    res.json({ exchange: normalizeExchange(updated) });
  })
);

/** POST /api/exchanges/:id/accept - the listing owner agrees to the swap. */
router.post(
  '/:id/accept',
  requireAuth,
  asyncHandler(async (req, res) => {
    const exchange = await db.findOne(TABLES.exchanges, { id: req.params.id });
    if (!exchange) throw ApiError.notFound('Exchange not found');
    if (exchange.owner_id !== req.user.id) {
      throw ApiError.forbidden('Only the listing owner can accept this swap');
    }
    if (exchange.status === 'accepted') {
      throw ApiError.conflict('This swap proposal has already been accepted');
    }
    if (exchange.status !== 'pending') {
      throw ApiError.conflict('This swap proposal is no longer pending');
    }

    const listing = await db.findOne(TABLES.listings, { id: exchange.listing_id });
    if (!listing) throw ApiError.notFound('Listing not found');
    if (listing.status !== 'open') {
      throw ApiError.conflict('This listing is no longer open');
    }

    const updated = await db.update(TABLES.exchanges, { id: exchange.id }, { status: 'accepted' });
    await db.update(TABLES.listings, { id: exchange.listing_id }, { status: 'in_progress' });
    await notifyUsers([exchange.proposer_id], { type: 'exchange_proposal', title: 'Your swap was accepted', body: 'Agree on times in the chat.', url: `/listings/${exchange.listing_id}` });
    res.json({ exchange: normalizeExchange(updated) });
  })
);

export default router;
