import { db } from '../db/index.js';

const TABLE = 'profile_views';
const DAY_MS = 24 * 60 * 60 * 1000;

/** Remembers that a classmate opened a profile, at most once a day. Never stops the page from opening. */
export async function countView(userId, viewerId) {
  if (userId === viewerId) return;
  try {
    const now = new Date().toISOString();
    const seen = await db.findOne(TABLE, { user_id: userId, viewer_id: viewerId });
    if (!seen) await db.insert(TABLE, { user_id: userId, viewer_id: viewerId, seen_at: now });
    else if (Date.now() - new Date(seen.seen_at) > DAY_MS) await db.update(TABLE, { id: seen.id }, { seen_at: now });
  } catch (err) {
    console.error('[profile views]', err?.name);
  }
}

/** How many different classmates looked in the last 30 days. Who they were is never told. */
export async function viewsLastMonth(userId) {
  const rows = await db.findMany(TABLE, { user_id: userId }, { orderBy: 'seen_at', limit: 1000, columns: 'seen_at' });
  return rows.filter((r) => Date.now() - new Date(r.seen_at) < 30 * DAY_MS).length;
}
