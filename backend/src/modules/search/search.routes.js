import { Router } from 'express';
import { db, TABLES } from '../../db/index.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { collegeFilter } from '../../utils/campus.js';
import { withOwners } from '../../utils/listingCards.js';
import { getHiddenUserIds } from '../../utils/userProfile.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { fuzzyFilterAndSort } from '../../utils/fuzzySearch.js';

/**
 * Express API routes for unified search with typo-tolerance.
 * @author = kruthinraj
 * @date = 2026-10-15
 */

const router = Router();

/** Never leak another student's sensitive info. */
const toPublicProfile = (user) => ({
  id: user.id,
  full_name: user.full_name,
  bio: user.bio,
  avatar_url: user.avatar_url ?? '',
  skills_offered: user.skills_offered ?? [],
  skills_wanted: user.skills_wanted ?? [],
  rating_average: user.rating_average ?? 0,
  rating_count: user.rating_count ?? 0,
  created_at: user.created_at,
});

/**
 * GET /api/search?q=...&type=all|users|posts
 * Returns typo-tolerant matches for users and posts accessible to the requester.
 */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const q = (req.query.q || '').trim();
    const type = req.query.type || 'all'; // 'all' | 'users' | 'posts'

    if (!q) {
      return res.json({ query: '', users: [], listings: [], total: 0 });
    }

    const inMyCollege = await collegeFilter(req.user);

    try {
      let matchedUsers = [];
      let matchedListings = [];

      // 1. Search Users if requested
      if (type === 'all' || type === 'users') {
        const [rawUsers, hidden] = await Promise.all([
          db.findMany(TABLES.users, inMyCollege, { limit: 200 }),
          getHiddenUserIds(),
        ]);
        const eligibleUsers = rawUsers.filter(
          (u) => !u.is_blocked && !hidden.has(u.id) && u.email !== env.adminEmail
        );
        const userTextExtractor = (u) => [
          u.full_name || '',
          u.bio || '',
          Array.isArray(u.skills_offered) ? u.skills_offered.join(' ') : '',
          Array.isArray(u.skills_wanted) ? u.skills_wanted.join(' ') : '',
        ].join(' ');

        matchedUsers = fuzzyFilterAndSort(eligibleUsers, q, userTextExtractor, 0.55)
          .map(toPublicProfile)
          .slice(0, 30);
      }

      // 2. Search Listings/Posts if requested (Only active, open tasks; completed tasks are visible via user profile only)
      if (type === 'all' || type === 'posts') {
        const rawListings = await db.findMany(
          TABLES.listings,
          { status: 'open', ...inMyCollege },
          { limit: 200 }
        );
        const now = new Date();
        const activeListings = rawListings.filter(
          (l) => !(l.mode === 'freelance' && l.deadline && new Date(l.deadline) <= now)
        );
        const listingsWithOwner = await withOwners(activeListings);

        const listingTextExtractor = (l) => [
          l.title || '',
          l.description || '',
          Array.isArray(l.tags) ? l.tags.join(' ') : '',
          l.skill_offered || '',
          l.skill_wanted || '',
          l.mode || '',
          l.owner?.full_name || '',
        ].join(' ');

        matchedListings = fuzzyFilterAndSort(listingsWithOwner, q, listingTextExtractor, 0.55)
          .slice(0, 30);
      }

      res.json({
        query: q,
        users: matchedUsers,
        listings: matchedListings,
        total: matchedUsers.length + matchedListings.length,
      });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      console.error('[Unified Search Error]', err);
      throw new ApiError(503, "Shhh... it's bedtime right now! 😴 I'm busy taking a quick nap, try again later.");
    }
  })
);

export default router;
