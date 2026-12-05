import rateLimit from 'express-rate-limit';

/**
 * Rate-limiting middleware for authentication endpoints.
 * @author = kruthinraj
 */

const createAuthLimiter = ({ windowMs, limit, message, skipSuccessfulRequests = false }) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    message: { error: message },
  });

/** Blocks brute-force password guessing: max 10 failed login attempts per 15 min per IP. */
export const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please wait 15 minutes and try again.',
});

/** Prevents OTP email flooding and password-reset abuse: max 5 requests per 15 min per IP. */
export const otpLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many verification requests. Please wait 15 minutes and try again.',
});
