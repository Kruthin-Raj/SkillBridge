import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Authorization helpers for administrator-only actions.
 * @author = kruthinraj
 */

/**
 * Returns true only when ADMIN_EMAIL is configured and matches the given email.
 * Fails closed when ADMIN_EMAIL is unset.
 */
export function isAdminEmail(email) {
  if (!env.adminEmail || !email) return false;
  return String(email).trim().toLowerCase() === env.adminEmail;
}

/**
 * Express middleware restricting a route to the configured administrator.
 */
export function requireAdmin(req, _res, next) {
  if (!isAdminEmail(req.user?.email)) {
    return next(ApiError.forbidden('Admin access only'));
  }
  next();
}
