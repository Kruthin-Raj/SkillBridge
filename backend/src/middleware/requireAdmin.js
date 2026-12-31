import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Admin and staff access.
 *
 * The owner is whoever signs in with ADMIN_EMAIL and can do everything.
 * The owner can give other accounts a staff role, stored in `staff_roles`,
 * which opens only the sections listed below.
 */
export const STAFF_PERMISSIONS = {
  moderator: ['users', 'reports', 'listings'],
  support: ['support'],
  editor: ['announcements'],
};

export const ALL_PERMISSIONS = [
  'users', 'reports', 'listings', 'support', 'announcements', 'colleges', 'staff', 'activity', 'payments',
];

/**
 * Returns true only when ADMIN_EMAIL is configured and matches the given email.
 * Fails closed when ADMIN_EMAIL is unset.
 */
export function isAdminEmail(email) {
  if (!env.adminEmail || !email) return false;
  return String(email).trim().toLowerCase() === env.adminEmail;
}

/** The caller's role and what it allows. Students get `{ role: null, permissions: [] }`. */
export async function getStaffAccess(user) {
  if (isAdminEmail(user?.email)) return { role: 'admin', permissions: ALL_PERMISSIONS };
  if (!user?.id) return { role: null, permissions: [] };
  const row = await db.findOne('staff_roles', { user_id: user.id });
  const permissions = Object.hasOwn(STAFF_PERMISSIONS, row?.role ?? '') ? STAFF_PERMISSIONS[row.role] : null;
  return permissions ? { role: row.role, permissions } : { role: null, permissions: [] };
}

export async function hasPermission(user, permission) {
  return (await getStaffAccess(user)).permissions.includes(permission);
}

/** Lets the request through when the caller holds `permission`. Use after requireAuth. */
export const requirePermission = (permission) => async (req, _res, next) => {
  try {
    if (!(await hasPermission(req.user, permission))) {
      return next(ApiError.forbidden('You do not have access to this section'));
    }
    return next();
  } catch (err) {
    return next(err);
  }
};

/** Lets any member of staff through, whatever their role. */
export async function requireStaff(req, _res, next) {
  try {
    const access = await getStaffAccess(req.user);
    if (!access.role) return next(ApiError.forbidden('Admin access only'));
    req.staff = access;
    return next();
  } catch (err) {
    return next(err);
  }
}
