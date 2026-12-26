/** Works out money in and out from the dashboard data. Only finished tasks count as paid. */
export function earningsFrom({ bid_history: bids = [], posted = [], payment_pending: pending = [] }) {
  const incoming = bids
    .filter((b) => b.status === 'accepted' && b.listing?.status === 'completed')
    .map((b) => ({ id: b.id, listing: b.listing, amount: b.amount, date: b.listing.updated_at || b.updated_at || b.created_at, kind: 'in' }));
  const outgoing = posted
    .filter((l) => l.status === 'completed' && l.accepted_bid)
    .map((l) => ({ id: l.accepted_bid.id, listing: l, amount: l.accepted_bid.amount, date: l.updated_at || l.created_at, kind: 'out' }));
  const sum = (rows) => rows.reduce((total, r) => total + (r.amount || 0), 0);
  return {
    entries: [...incoming, ...outgoing].sort((a, b) => new Date(b.date) - new Date(a.date)),
    earned: sum(incoming),
    spent: sum(outgoing),
    waiting: sum(pending.filter((p) => p.role_in_task === 'freelancer')),
    finished: incoming.length,
  };
}
