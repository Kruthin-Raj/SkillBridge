import { db, TABLES } from '../../db/index.js';
import { currentChat } from '../../utils/quickPicks.js';

/** Where two students are with paying each other directly. */
const store = new Map();

/** A quick task can pass to another student, whose payment starts from nothing. */
const keyOf = (listing) => (listing.is_quick ? `${listing.id}:${listing.accepted_bid_id}` : listing.id);

export async function settlementOf(listing) {
  const key = keyOf(listing);
  if (store.has(key)) return store.get(key);
  const keep = (state) => {
    store.set(key, state);
    return state;
  };

  if (listing.status === 'completed') {
    return keep({ status: 'confirmed', method: 'upi', upi_id: '', updated_at: listing.updated_at || new Date().toISOString() });
  }

  // The server may have restarted, but the notices are still in the chat
  try {
    const messages = await db.findMany(
      TABLES.messages,
      { listing_id: listing.id },
      { orderBy: 'created_at', ascending: false, limit: 30 }
    );
    for (const m of await currentChat(listing, messages)) {
      const text = m.content || '';
      if (text.includes('Payment Confirmed')) return keep({ status: 'confirmed', method: 'upi', upi_id: '', updated_at: m.created_at });
      if (text.includes('paid in Cash') || text.includes('💵 Cash')) return keep({ status: 'sent', method: 'cash', upi_id: '', updated_at: m.created_at });
      if (text.includes('sent via UPI') || text.includes('💳 UPI')) return keep({ status: 'sent', method: 'upi', upi_id: '', updated_at: m.created_at });
    }
  } catch {
    // Without the chat it counts as not paid yet
  }
  return { status: 'pending', method: 'upi', upi_id: '', updated_at: null };
}

export function saveSettlement(listing, patch) {
  const key = keyOf(listing);
  const updated = {
    ...(store.get(key) || { status: 'pending', method: 'upi', upi_id: '' }),
    ...patch,
    updated_at: new Date().toISOString(),
  };
  store.set(key, updated);
  return updated;
}
