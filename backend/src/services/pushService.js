import webpush from 'web-push';
import { env } from '../config/env.js';
import { db, TABLES } from '../db/index.js';
import { ApiError } from '../utils/ApiError.js';
import { isPremium } from './premiumService.js';

/**
 * Notifications that reach a phone or computer while SkillBridge is closed.
 *
 * The browser gives us a private address at Google, Mozilla, Microsoft or Apple. We send an
 * encrypted message there, and they wake the browser. The key pair that proves the message is
 * ours is made once and kept in the database, next to the addresses it belongs to.
 */
const DEVICES = 'push_devices';
const KEYS = 'server_keys';
const MAX_DEVICES = 5;
const SEND_TIMEOUT_MS = 5000;
/** No request may wait longer than this for notifications. */
const TOTAL_TIMEOUT_MS = 8000;
const SITE = env.corsOrigin.find((o) => o.startsWith('https://')) ?? 'https://skill-bridge-khaki-kappa.vercel.app';

/** The server contacts these addresses itself, so only real notification services are accepted. */
const SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /^web\.push\.apple\.com$/, /\.push\.apple\.com$/];
export function isPushService(address) {
  try {
    const { protocol, hostname, port } = new URL(address);
    return protocol === 'https:' && !port && SERVICES.some((s) => s.test(hostname));
  } catch {
    return false;
  }
}

let keys = null;
/** The key pair, or null while the tables are missing: devices may never be kept in memory. */
export async function pushKeys() {
  if (keys) return keys;
  if (!(await db.hasTable(DEVICES)) || !(await db.hasTable(KEYS))) return null;
  const saved = await db.findOne(KEYS, { name: 'push' });
  if (saved) return (keys = saved.value);
  try {
    keys = (await db.insert(KEYS, { name: 'push', value: webpush.generateVAPIDKeys() })).value;
  } catch {
    // Another copy of the server made the keys at the same moment
    keys = (await db.findOne(KEYS, { name: 'push' }))?.value ?? null;
  }
  return keys;
}

async function sendOne(device, message, pair) {
  const { type: _type, until, silent, ...shown } = message;
  const secondsLeft = until ? Math.round((new Date(until) - Date.now()) / 1000) : 24 * 60 * 60;
  if (secondsLeft <= 0) return;
  const request = webpush.generateRequestDetails(
    { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
    JSON.stringify({ ...shown, silent: Boolean(silent) }),
    { vapidDetails: { subject: SITE, ...pair }, TTL: secondsLeft, urgency: 'high' }
  );
  const response = await fetch(request.endpoint, {
    method: request.method,
    headers: request.headers,
    body: request.body,
    signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
  });
  // The browser was removed, or its permission was taken back
  if ([403, 404, 410].includes(response.status)) await db.remove(DEVICES, { id: device.id });
  else if (!response.ok) console.error('[push]', new URL(device.endpoint).hostname, response.status);
}

async function sendAll(devices, message) {
  const pair = devices.length ? await pushKeys() : null;
  if (!pair) return;
  for (let i = 0; i < devices.length; i += 100) {
    const results = await Promise.allSettled(devices.slice(i, i + 100).map((d) => sendOne(d, message, pair)));
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) console.error('[push]', failed.reason?.name);
  }
}

/**
 * Does slow extra work without making the student wait where the host allows that. Never throws.
 * Vercel stops a function once it has answered, unless it is told about the work.
 */
async function afterwards(work) {
  const job = Promise.race([
    work(),
    new Promise((done) => {
      setTimeout(done, TOTAL_TIMEOUT_MS).unref();
    }),
  ]).catch((err) => console.error('[push]', err?.name));
  const waitUntil = globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil;
  if (waitUntil) waitUntil(job);
  else await job;
}

/** Leaves out people who are blocked or switched this kind off. `wants` can narrow it further. */
async function listening(devices, type, wants) {
  const ids = [...new Set(devices.map((d) => d.user_id))];
  const [people, profiles] = await Promise.all([
    db.findByIds(TABLES.users, ids, 'id, is_blocked, premium_until'),
    db.findByIds('user_profiles', ids, 'user_id, muted_types, alert_words', 'user_id'),
  ]);
  const profileOf = new Map(profiles.map((p) => [p.user_id, p]));
  const yes = new Set(
    people
      .filter((u) => {
        const profile = profileOf.get(u.id) ?? {};
        return !u.is_blocked && !(profile.muted_types ?? []).includes(type) && (!wants || wants(u, profile));
      })
      .map((u) => u.id)
  );
  return devices.filter((d) => yes.has(d.user_id));
}

/** message: { type, title, body, url, until? } */
export const notifyUsers = (userIds, message) =>
  afterwards(async () => {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (!ids.length || !(await pushKeys())) return;
    const devices = await db.findByIds(DEVICES, ids, '*', 'user_id');
    await sendAll(await listening(devices, message.type), message);
  });

const hourInIndia = () => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Kolkata' }).format(new Date()));
const isNight = () => hourInIndia() >= 23 || hourInIndia() < 7;

/** Everybody at one college or campus, without a sound at night. */
export const notifyCollege = (collegeId, except, message, wants) =>
  afterwards(async () => {
    if (!collegeId || !(await pushKeys())) return;
    const devices = (await db.findMany(DEVICES, { college_id: collegeId }, { limit: 1000 })).filter((d) => !except.includes(d.user_id));
    await sendAll(await listening(devices, message.type, wants), { ...message, silent: isNight() });
  });

const escapeWord = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** True when a post contains one of the words, at the start of a word: "design" also finds "designer". */
export function matchesWords(listing, words) {
  const text = [listing.title, listing.description, ...(listing.tags ?? []), listing.skill_offered, listing.skill_wanted].filter(Boolean).join(' ');
  return (words ?? []).some((w) => new RegExp(`(^|[^\\p{L}\\p{N}])${escapeWord(w)}`, 'iu').test(text));
}

/** Tells pass holders about a new post with one of their words in it. */
export const notifyWordAlerts = (listing) =>
  notifyCollege(
    listing.college_id,
    [listing.owner_id],
    { type: 'post_alert', title: 'A new post for you', body: listing.title, url: `/listings/${listing.id}` },
    (user, profile) => isPremium(user) && matchesWords(listing, profile.alert_words)
  );

/** Remembers this browser for this student. A browser belongs to whoever signed in last. */
export async function saveDevice(user, { endpoint, keys: { p256dh, auth } }) {
  if (!(await pushKeys())) throw ApiError.serviceUnavailable('Phone notifications are not set up yet');
  const row = { user_id: user.id, college_id: user.college_id ?? null, p256dh, auth };
  const known = await db.findOne(DEVICES, { endpoint });
  if (known) return db.update(DEVICES, { id: known.id }, row);
  const device = await db.insert(DEVICES, { ...row, endpoint });
  const mine = await db.findMany(DEVICES, { user_id: user.id }, { limit: 50 });
  await Promise.all(mine.filter((d) => d.id !== device.id).slice(MAX_DEVICES - 1).map((d) => db.remove(DEVICES, { id: d.id })));
  return device;
}

/** Shows the student that it works, on this device only. */
export const greet = (device) =>
  afterwards(() => sendAll([device], { title: 'Notifications are on', body: 'You will hear from SkillBridge on this device.', url: '/quick' }));
