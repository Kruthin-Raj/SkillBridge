import { db, TABLES } from '../db/index.js';

/**
 * When the current pair started talking, or null for ordinary posts.
 * A quick task can pass from one student to the next, and the next one must not read the earlier chat.
 */
export async function pickedAt(listing) {
  if (!listing?.is_quick || !listing.accepted_bid_id) return null;
  const bid = await db.findOne(TABLES.bids, { id: listing.accepted_bid_id });
  return bid ? new Date(bid.created_at) : null;
}

export async function currentChat(listing, messages) {
  const since = await pickedAt(listing);
  return since ? messages.filter((m) => new Date(m.created_at) >= since) : messages;
}
