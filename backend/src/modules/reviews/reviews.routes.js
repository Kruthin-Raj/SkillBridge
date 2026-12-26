import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanSeeListing, assertCanSeeUser } from '../../utils/campus.js';
import { getAcceptedParticipantIds } from '../../utils/listingParticipants.js';

/**
 * Express API routes for reviews module.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const router = Router();

const reviewSchema = z.object({
  listing_id: z.string().min(1),
  reviewee_id: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).default(''),
  image_url: z.string().max(500000, 'Image is too large').optional().default(''),
});

const isMissingImageColumnError = (err) =>
  err?.dbCode === '42703' ||
  err?.dbCode === 'PGRST204' ||
  Boolean(err?.rawMessage?.includes('image_url')) ||
  Boolean(err?.message?.includes('image_url'));

const normalizeReview = (review) => {
  if (!review) return review;
  const rawComment = typeof review.comment === 'string' ? review.comment : '';
  const imgMatch = rawComment.match(/\[IMG\](data:image\/[^;]+;base64,[^\]]+)\[\/IMG\]/);
  const extractedImage = imgMatch ? imgMatch[1] : '';
  const cleanComment = rawComment.replace(/\[IMG\]data:image\/[^;]+;base64,[^\]]+\[\/IMG\]\n?/g, '').trim();

  return {
    ...review,
    comment: cleanComment,
    image_url: review.image_url || extractedImage || '',
  };
};

async function enrichReviews(rawReviews) {
  const userCache = new Map();
  const listingCache = new Map();

  const getUser = async (id) => {
    if (!id) return null;
    if (userCache.has(id)) return userCache.get(id);
    const u = await db.findOne(TABLES.users, { id });
    const safe = u
      ? { id: u.id, full_name: u.full_name || 'Student', avatar_url: u.avatar_url || '' }
      : null;
    userCache.set(id, safe);
    return safe;
  };

  const getListing = async (id) => {
    if (!id) return null;
    if (listingCache.has(id)) return listingCache.get(id);
    const l = await db.findOne(TABLES.listings, { id });
    const safe = l ? { id: l.id, title: l.title, mode: l.mode } : null;
    listingCache.set(id, safe);
    return safe;
  };

  const enriched = await Promise.all(
    rawReviews.map(async (r) => {
      const clean = normalizeReview(r);
      const [reviewer, reviewee, listing] = await Promise.all([
        getUser(clean.reviewer_id),
        getUser(clean.reviewee_id),
        getListing(clean.listing_id),
      ]);
      return {
        ...clean,
        reviewer,
        reviewee,
        listing,
      };
    })
  );

  enriched.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
  return enriched;
}

/**
 * Recomputes exact average and count from all stored reviews for a user.
 */
async function applyRating(userId) {
  const user = await db.findOne(TABLES.users, { id: userId });
  if (!user) throw ApiError.notFound('The person you are reviewing does not exist');

  const allReviews = await db.findMany(TABLES.reviews, { reviewee_id: userId }, { limit: 1000 });
  const count = allReviews.length;
  const total = allReviews.reduce((sum, r) => sum + Number(r.rating || 0), 0);
  const average = count > 0 ? Number((total / count).toFixed(2)) : 0;

  return db.update(
    TABLES.users,
    { id: userId },
    { rating_count: count, rating_average: average }
  );
}

/** GET /api/reviews?user_id=... | ?reviewer_id=... | ?listing_id=... */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { user_id: userId, reviewer_id: reviewerId, listing_id: listingId } = req.query;

    if (!userId && !reviewerId && !listingId) {
      throw ApiError.badRequest('user_id, reviewer_id, or listing_id query parameter is required');
    }

    for (const id of [userId, reviewerId].filter(Boolean)) {
      const user = await db.findOne(TABLES.users, { id });
      if (!user) throw ApiError.notFound('User not found');
      await assertCanSeeUser(req.user, user);
    }
    if (listingId) {
      const listing = await db.findOne(TABLES.listings, { id: listingId });
      if (!listing) throw ApiError.notFound('Listing not found');
      await assertCanSeeListing(req.user, listing);
    }

    const where = {};
    if (userId) where.reviewee_id = userId;
    if (reviewerId) where.reviewer_id = reviewerId;
    if (listingId) where.listing_id = listingId;

    const raw = await db.findMany(TABLES.reviews, where, { limit: 100 });
    const reviews = await enrichReviews(raw);
    res.json({ reviews });
  })
);

/** POST /api/reviews - rate the other side once the work is done. */
router.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const payload = reviewSchema.parse(req.body);

    if (payload.reviewee_id === req.user.id) {
      throw ApiError.forbidden('You cannot review yourself');
    }

    const listing = await db.findOne(TABLES.listings, { id: payload.listing_id });
    if (!listing) throw ApiError.notFound('Listing not found');
    if (listing.status !== 'completed') {
      throw ApiError.conflict('You can only review a listing that is marked completed');
    }

    const acceptedIds = await getAcceptedParticipantIds(listing);
    const isParticipant = (uid) => listing.owner_id === uid || acceptedIds.has(uid);
    if (!isParticipant(req.user.id)) {
      throw ApiError.forbidden('Only participants in this listing can submit a review');
    }
    if (!isParticipant(payload.reviewee_id)) {
      throw ApiError.badRequest('You can only review another participant of this listing');
    }

    const existing = await db.findOne(TABLES.reviews, {
      listing_id: payload.listing_id,
      reviewer_id: req.user.id,
    });
    if (existing) throw ApiError.conflict('You have already reviewed this listing');

    const baseRow = {
      listing_id: payload.listing_id,
      reviewee_id: payload.reviewee_id,
      reviewer_id: req.user.id,
      rating: payload.rating,
      comment: payload.comment || '',
    };

    const hasImage = Boolean(payload.image_url);
    let review;
    if (hasImage) {
      try {
        review = await db.insert(TABLES.reviews, { ...baseRow, image_url: payload.image_url });
      } catch (err) {
        if (!isMissingImageColumnError(err)) throw err;
        // Fallback when public.reviews does not yet have an image_url column
        const embeddedComment = `[IMG]${payload.image_url}[/IMG]${baseRow.comment ? `\n${baseRow.comment}` : ''}`;
        review = await db.insert(TABLES.reviews, { ...baseRow, comment: embeddedComment });
      }
    } else {
      review = await db.insert(TABLES.reviews, baseRow);
    }

    const reviewee = await applyRating(payload.reviewee_id);
    const [enriched] = await enrichReviews([review]);

    res.status(201).json({ review: enriched, reviewee });
  })
);

export default router;
