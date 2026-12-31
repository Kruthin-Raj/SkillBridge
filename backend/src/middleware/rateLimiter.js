import rateLimit, { ipKeyGenerator } from 'express-rate-limit';

/**
 * Rate-limiting middleware for authentication endpoints.
 * Keys by IP + email so multiple students sharing one campus Wi-Fi IP
 * do not block each other, while brute-force attempts on one account are stopped.
 * @author = kruthinraj
 */

const emailAndIpKey = (req) => {
  const ipKey = ipKeyGenerator(req.ip || 'unknown');
  const email =
    typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  return email ? `${ipKey}:${email}` : ipKey;
};

const createAuthLimiter = ({
  windowMs,
  limit,
  message,
  skipSuccessfulRequests = false,
  keyGenerator = emailAndIpKey,
}) =>
  rateLimit({
    windowMs,
    limit,
    keyGenerator,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skipSuccessfulRequests,
    message: { error: message },
  });

/** Blocks brute-force password guessing: max 10 failed login attempts per 15 min per IP+email. */
export const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  message: 'Too many failed login attempts. Please wait 15 minutes and try again.',
});

/** Prevents OTP email flooding: max 5 code requests per 15 min per IP+email. */
export const otpLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  message: 'Too many code requests. Please wait 15 minutes and try again.',
});

/** Separate budget for OTP verification (/register & /reset-password) so code requests do not consume verification allowance. */
export const otpVerifyLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: 'Too many verification attempts. Please wait 15 minutes and try again.',
});

/** High-ceiling IP safety net against single-IP automated floods while allowing large campus Wi-Fi NATs. */
export const authIpFloodLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  keyGenerator: (req) => ipKeyGenerator(req.ip || 'unknown'),
  message: 'Too many authentication requests from this network. Please try again in a few minutes.',
});

/** Stops a signed-in student from flooding the payment partner. Use after requireAuth. */
export const paymentLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (req) => req.user.id,
  message: 'Too many payment requests. Please wait a few minutes and try again.',
});
