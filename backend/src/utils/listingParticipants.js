import { db, TABLES } from '../db/index.js';
import { ApiError } from './ApiError.js';

/**
 * Resolves accepted non-owner participant IDs for a listing across all modes.
 * @author = kruthinraj
 */
export async function getAcceptedParticipantIds(listing) {
  const ids = new Set();
  if (!listing) return ids;

  if (listing.mode === 'freelance') {
    const bids = await db.findMany(TABLES.bids, {
      listing_id: listing.id,
      status: 'accepted',
    });
    bids.forEach((b) => ids.add(b.bidder_id));
  } else if (listing.mode === 'exchange') {
    const exchanges = await db.findMany(TABLES.exchanges, {
      listing_id: listing.id,
      status: 'accepted',
    });
    exchanges.forEach((ex) => ids.add(ex.proposer_id));
  } else if (listing.mode === 'team') {
    const apps = await db.findMany('team_applications', {
      listing_id: listing.id,
      status: 'accepted',
    });
    apps.forEach((app) => ids.add(app.applicant_id));
  }

  return ids;
}

/**
 * Ensures the caller is either the listing owner or an accepted participant.
 */
export async function assertListingParticipant(listingId, userId, forbiddenMessage) {
  const listing = await db.findOne(TABLES.listings, { id: listingId });
  if (!listing) throw ApiError.notFound('Listing not found');

  const acceptedIds = await getAcceptedParticipantIds(listing);
  const isParticipant = listing.owner_id === userId || acceptedIds.has(userId);
  if (!isParticipant) {
    throw ApiError.forbidden(forbiddenMessage || 'You are not a participant in this listing');
  }

  return { listing, acceptedIds };
}
