import 'dotenv/config';

/**
 * Implementation file for env.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const toBool = (value, fallback = false) => {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

const toList = (value, fallback) =>
  (value || fallback)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  corsOrigin: toList(process.env.CORS_ORIGIN, 'http://localhost:5173'),

  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  adminEmail: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),


  otp: {
    length: 6,
    ttlMinutes: Number(process.env.OTP_TTL_MINUTES || 10),
    maxAttempts: 5,
  },

  mail: {
    driver: (process.env.MAIL_DRIVER || 'console').toLowerCase(),
    from: process.env.MAIL_FROM || 'SkillBridge <no-reply@skillbridge.local>',
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: Number(process.env.SMTP_PORT || 587),
      secure: toBool(process.env.SMTP_SECURE, false),
      user: process.env.SMTP_USER || '',
      pass: process.env.SMTP_PASS || '',
    },
  },

  supabase: {
    url: process.env.SUPABASE_URL || '',
    serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  },

  // Online payments stay off until both keys are set
  cashfree: {
    appId: process.env.CASHFREE_APP_ID || '',
    secretKey: process.env.CASHFREE_SECRET_KEY || '',
    mode: process.env.CASHFREE_MODE === 'production' ? 'production' : 'sandbox',
    /** Added to the price and shown to the payer first. It stays in the owner's Cashfree account. */
    feePercent: Math.min(Math.max(Number(process.env.PAYMENT_FEE_PERCENT) || 0, 0), 10),
    /** The longest Cashfree may hold a payment, which is also how long a dispute can last. */
    maxHoldDays: Math.min(Math.max(Number(process.env.PAYMENT_MAX_HOLD_DAYS) || 30, 10), 45),
    vendorCategory: process.env.CASHFREE_VENDOR_CATEGORY || 'Miscellaneous',
  },
};

export const isDev = env.nodeEnv !== 'production';
export const isCashfreeConfigured = Boolean(env.cashfree.appId && env.cashfree.secretKey);
export const isSupabaseConfigured = Boolean(env.supabase.url && env.supabase.serviceKey);

/**
 * Fail loudly in production if the placeholders were never replaced.
 * In development we only warn, so the project runs straight after `npm install`.
 */
export function assertConfig() {
  const problems = [];

  if (env.jwtSecret === 'dev-only-insecure-secret-change-me') {
    problems.push('JWT_SECRET is unset and is using the insecure development default.');
  }
  if (!isSupabaseConfigured) {
    problems.push('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are unset - using the in-memory store.');
  }
  if (env.mail.driver === 'console') {
    problems.push('MAIL_DRIVER=console - OTPs are printed to this terminal instead of emailed.');
  }

  if (!env.adminEmail) {
    console.warn('[config] ADMIN_EMAIL is unset - admin endpoints are disabled until configured.');
  }

  if (!problems.length) return;

  if (isDev) {
    console.warn('\n[config] Development notes:');
    problems.forEach((p) => console.warn(`  - ${p}`));
    console.warn('');
  } else {
    console.error('\n[config] Refusing to start in production:');
    problems.forEach((p) => console.error(`  - ${p}`));
    process.exit(1);
  }
}
