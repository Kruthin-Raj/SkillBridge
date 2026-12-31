import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { env } from '../../config/env.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanSeeUser, collegeFilter, describeCollege, moveToCampus } from '../../utils/campus.js';
import { detailsSchema, getDetails, getHiddenUserIds, PREMIUM_DETAILS, saveDetails, toPublicDetails } from '../../utils/userProfile.js';
import { countView } from '../../utils/profileViews.js';
import { isPremium } from '../../services/premiumService.js';
import { sanitizeUser } from '../auth/auth.service.js';

/**
 * Express API routes for users module.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const router = Router();

const profileSchema = z.object({
  full_name: z.string().min(2).max(80).optional(),
  bio: z.string().max(500).optional(),
  skills_offered: z.array(z.string().min(1).max(40)).max(20).optional(),
  skills_wanted: z.array(z.string().min(1).max(40)).max(20).optional(),
  upi_id: z.string().max(80).optional(),
});

const avatarSchema = z.object({
  avatar_url: z.string().max(150000, 'Image is too large (max ~100 KB)'),
});

/** Never leak another student's email address. */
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

import { fuzzyFilterAndSort } from '../../utils/fuzzySearch.js';

/** GET /api/users/search?q=... - search for public users with typo tolerance. */
router.get(
  '/search',
  requireAuth,
  asyncHandler(async (req, res) => {
    const q = req.query.q || '';
    if (!q.trim()) {
      return res.json({ users: [] });
    }
    
    const inMyCollege = await collegeFilter(req.user);

    try {
      const [found, hidden] = await Promise.all([
        db.findMany(TABLES.users, inMyCollege, { limit: 200 }),
        getHiddenUserIds(),
      ]);
      const eligibleUsers = found.filter(
        (u) => !u.is_blocked && !hidden.has(u.id) && u.email !== env.adminEmail
      );
      const userTextExtractor = (u) => [
        u.full_name || '',
        u.bio || '',
        Array.isArray(u.skills_offered) ? u.skills_offered.join(' ') : '',
        Array.isArray(u.skills_wanted) ? u.skills_wanted.join(' ') : '',
      ].join(' ');

      const matched = fuzzyFilterAndSort(eligibleUsers, q, userTextExtractor, 0.55);
      const users = matched.map(toPublicProfile).slice(0, 30);
      res.json({ users });
    } catch (err) {
      if (err instanceof ApiError) throw err;
      console.error('[User Search Error]', err);
      throw new ApiError(503, "Shhh... it's bedtime right now! 😴 I'm busy taking a quick nap, try again later.");
    }
  })
);

/** GET /api/users/me/details - headline, links, portfolio and preferences. */
router.get(
  '/me/details',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.json({ details: await getDetails(req.user.id) });
  })
);

/** PATCH /api/users/me/details - save any part of them. */
router.patch(
  '/me/details',
  requireAuth,
  asyncHandler(async (req, res) => {
    const patch = detailsSchema.parse(req.body);
    if (PREMIUM_DETAILS.some((key) => patch[key]?.length) && !isPremium(req.user)) throw ApiError.forbidden('This is part of the Premium pass');
    res.json({ details: await saveDetails(req.user.id, patch) });
  })
);

/** PUT /api/users/me/campus - a student picks their campus, once. Later changes go through staff. */
router.put(
  '/me/campus',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { campus_id } = z.object({ campus_id: z.string().uuid() }).parse(req.body);
    const college = await describeCollege(req.user.college_id);
    if (!college?.must_choose_campus) throw ApiError.forbidden('Your campus is already set. Contact support to change it.');
    await moveToCampus(req.user, campus_id);
    res.json({ college: await describeCollege(campus_id) });
  })
);

/** GET /api/users/:id - public profile with the trust score (slide 9). */
router.get(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await db.findOne(TABLES.users, { id: req.params.id });
    if (!user) throw ApiError.notFound('User not found');
    await assertCanSeeUser(req.user, user);
    const details = toPublicDetails(await getDetails(user.id), isPremium(user));
    await countView(user.id, req.user.id);
    const college = await describeCollege(user.college_id);
    res.json({
      user: { ...toPublicProfile(user), ...details, college: [college?.name, college?.campus].filter(Boolean).join(', ') },
    });
  })
);

/** PATCH /api/users/me - edit your own profile. */
router.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const patch = profileSchema.parse(req.body);
    let user;
    try {
      user = await db.update(TABLES.users, { id: req.user.id }, patch);
    } catch (err) {
      const isMissingUpiColumn =
        patch.upi_id &&
        (err?.dbCode === '42703' ||
          err?.dbCode === 'PGRST204' ||
          err?.rawMessage?.includes('upi_id') ||
          err?.message?.includes('upi_id'));
      if (isMissingUpiColumn) {
        const fallbackPatch = { ...patch };
        delete fallbackPatch.upi_id;
        user = await db.update(TABLES.users, { id: req.user.id }, fallbackPatch);
      } else {
        throw err;
      }
    }
    if (!user) throw ApiError.notFound('User not found');
    res.json({ user: sanitizeUser(user) });
  })
);

/** PATCH /api/users/me/avatar - upload a profile picture as base64. */
router.patch(
  '/me/avatar',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { avatar_url } = avatarSchema.parse(req.body);
    const user = await db.update(TABLES.users, { id: req.user.id }, { avatar_url });
    if (!user) throw ApiError.notFound('User not found');
    res.json({ user: sanitizeUser(user) });
  })
);

export default router;
