import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { db } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';
import { sendMail } from './mailer.js';

/**
 * Implementation file for otpService.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

/**
 * One-time codes, one row per email address in `otp_codes`.
 *
 * They live in the database because the API can run as several short-lived copies:
 * the copy that checks a code is often not the one that sent it. Only a keyed hash
 * is stored, so the table alone does not reveal a code.
 */
const TABLE = 'otp_codes';

const hash = (email, code) => createHmac('sha256', env.jwtSecret).update(`${email}:${code}`).digest('hex');

const generateCode = () => {
  const max = 10 ** env.otp.length;
  return String(randomInt(0, max)).padStart(env.otp.length, '0');
};

const buildMessage = (code) => ({
  subject: `Your SkillBridge verification code: ${code}`,
  text: [
    'SkillBridge',
    '',
    `Your verification code is: ${code}`,
    '',
    `It expires in ${env.otp.ttlMinutes} minutes and can be used once.`,
    'If you did not request this, you can ignore this email.',
  ].join('\n'),
});

/** Creates a code, stores its hash and hands it to the mailer. */
export async function issueOtp(email) {
  const code = generateCode();

  const row = {
    code_hash: hash(email, code),
    expires_at: new Date(Date.now() + env.otp.ttlMinutes * 60_000).toISOString(),
    attempts: 0,
  };
  // A new code replaces the previous one
  if (!(await db.update(TABLE, { email }, row))) await db.insert(TABLE, { email, ...row });

  const { subject, text } = buildMessage(code);
  const result = await sendMail({ to: email, subject, text });

  return { expiresInMinutes: env.otp.ttlMinutes, ...result };
}

/** Consumes a code. Throws if it is missing, expired, exhausted or wrong. */
export async function verifyOtp(email, code) {
  const entry = await db.findOne(TABLE, { email });

  if (!entry) {
    throw ApiError.badRequest('No code was requested for this email. Request a new one.');
  }
  if (Date.now() > new Date(entry.expires_at).getTime()) {
    await db.remove(TABLE, { email });
    throw ApiError.badRequest('That code has expired. Request a new one.');
  }
  if (entry.attempts >= env.otp.maxAttempts) {
    // The row stays until a new code replaces it, so the limit cannot be reset by trying again
    throw ApiError.tooManyRequests('Too many wrong attempts. Request a new code.');
  }

  // Count the attempt before checking it, and only if nobody else has counted one meanwhile.
  // Otherwise many guesses sent at the same moment could share a single attempt.
  const counted = await db.update(
    TABLE,
    { email, code_hash: entry.code_hash, attempts: entry.attempts },
    { attempts: entry.attempts + 1 }
  );
  if (!counted) throw ApiError.conflict('That code is already being checked. Please try again.');

  if (!timingSafeEqual(Buffer.from(hash(email, String(code))), Buffer.from(entry.code_hash))) {
    throw ApiError.badRequest('That code is not correct.');
  }

  await db.remove(TABLE, { email });
  return true;
}
