import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { db, TABLES } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';
import { isAdminEmail } from './requireAdmin.js';
import { recordUserActivity } from '../services/loginTracker.js';

/**
 * Express middleware for requireAuth.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

/** Links an older account without a college to the one its email address belongs to. */
async function linkCollege(user) {
  if (isAdminEmail(user.email)) return null;
  const college = await db.findOne(TABLES.colleges, { domain: String(user.email).split('@')[1] ?? '' });
  if (!college) return null;
  await db.update(TABLES.users, { id: user.id }, { college_id: college.id });
  await db.updateMany(TABLES.listings, { owner_id: user.id }, { college_id: college.id });
  return college.id;
}

/**
 * Reads the Bearer token, verifies it and puts the caller on `req.user`.
 * Every route that touches user-owned data must sit behind this.
 */
export async function requireAuth(req, _res, next) {
  let token = null;

  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    token = header.substring(7).trim();
    if (token === 'null' || token === 'undefined') token = null;
  } else if (req.query.token && req.query.token !== 'null' && req.query.token !== 'undefined') {
    // Fallback for SSE EventSource which cannot send custom headers
    token = req.query.token.trim();
  }

  if (!token) {
    return next(ApiError.unauthorized('Missing Bearer token'));
  }

  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const userId = payload.sub;

    // Check if the user has been blocked
    const userRecord = await db.findOne(TABLES.users, { id: userId });
    if (!userRecord) return next(ApiError.unauthorized('User not found (please sign in again)'));
    if (userRecord.is_blocked) {
      return next(ApiError.unauthorized('Your account has been blocked. Please contact support.'));
    }

    // The college comes from the account, not the token, so a change of campus applies at once
    const collegeId = userRecord.college_id || (await linkCollege(userRecord));
    req.user = { id: userId, email: payload.email, college_id: collegeId, full_name: userRecord.full_name, premium_until: userRecord.premium_until ?? null };
    // Real-time last seen tracking
    recordUserActivity(userId).catch(() => {});
    return next();
  } catch (err) {
    if (err instanceof ApiError) return next(err);
    return next(ApiError.unauthorized('Invalid or expired token'));
  }
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, college_id: user.college_id || null }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}
