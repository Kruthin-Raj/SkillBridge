import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanSeeListing, collegeFilter } from '../../utils/campus.js';
import { withOwners } from '../../utils/listingCards.js';

/** Posts a student has saved to come back to. */
const router = Router();
const TABLE = 'saved_listings';

router.use(requireAuth);

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { college_id } = await collegeFilter(req.user);
    const rows = await db.findMany(TABLE, { user_id: req.user.id }, { limit: 100 });
    const ids = rows.map((r) => r.listing_id);
    const byId = new Map((await db.findByIds(TABLES.listings, ids)).map((l) => [l.id, l]));
    const listings = await withOwners(ids.map((id) => byId.get(id)).filter((l) => l && (!college_id || l.college_id === college_id)));
    res.json({ listings, ids: listings.map((l) => l.id) });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { listing_id } = z.object({ listing_id: z.string().uuid() }).parse(req.body);
    const listing = await db.findOne(TABLES.listings, { id: listing_id });
    if (!listing) throw ApiError.notFound('Listing not found');
    await assertCanSeeListing(req.user, listing);
    const key = { user_id: req.user.id, listing_id };
    if (!(await db.findOne(TABLE, key))) await db.insert(TABLE, key);
    res.status(201).json({ saved: true });
  })
);

router.delete(
  '/:listingId',
  asyncHandler(async (req, res) => {
    await db.remove(TABLE, { user_id: req.user.id, listing_id: req.params.listingId });
    res.json({ saved: false });
  })
);

export default router;
