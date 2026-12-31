import { Router } from 'express';
import { db, TABLES } from '../../db/index.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getAcceptedParticipantIds } from '../../utils/listingParticipants.js';
import { currentChat } from '../../utils/quickPicks.js';

/**
 * Express API routes for dashboard module.
 * @author = kruthinraj
 * @date = 2026-08-27
 */

const router = Router();

const formatMessagePreview = (rawContent) => {
  const text = String(rawContent || '');
  const hasImage = /\[IMG\][\s\S]*?\[\/IMG\]/.test(text);
  const cleaned = text.replace(/\[IMG\][\s\S]*?\[\/IMG\]\s*/g, '').trim();
  if (cleaned) return { text: cleaned, hasImage };
  if (hasImage) return { text: '📷 Sent an image', hasImage: true };
  return { text: '', hasImage: false };
};

/**
 * GET /api/dashboard
 *
 * Returns everything the signed-in student needs:
 *  - active_work:       listings where they are the accepted worker/bidder (to-do work)
 *  - posted:            their own listings (enriched with bid counts and accepted bids)
 *  - bid_history:       every bid placed by user
 *  - payment_pending:   tasks in progress awaiting settlement
 *  - all_involved:      all active tasks user is part of (as owner, worker, or member)
 *  - completed:         listings they participated in that are completed
 *  - conversations:     workspace chats for listings where the user is an owner or accepted participant
 */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const userId = req.user.id;

    // 1-4. Fetch all core user collections in parallel
    const [posted, myBids, myTeamApps, proposedExchanges, receivedExchanges] = await Promise.all([
      db.findMany(TABLES.listings, { owner_id: userId }, { limit: 100 }),
      db.findMany(TABLES.bids, { bidder_id: userId }, { limit: 200 }),
      db.findMany('team_applications', { applicant_id: userId }, { limit: 100 }).catch(() => []),
      db.findMany(TABLES.exchanges, { proposer_id: userId }, { limit: 100 }),
      db.findMany(TABLES.exchanges, { owner_id: userId }, { limit: 100 }),
    ]);
    const allExchanges = [...proposedExchanges, ...receivedExchanges];

    // 5. Enrich posted freelance listings with bids in parallel
    const enrichedPosted = await Promise.all(
      posted.map(async (l) => {
        let bidsCount = 0;
        let acceptedBid = null;
        if (l.mode === 'freelance') {
          const bidsOnListing = await db.findMany(TABLES.bids, { listing_id: l.id }, { limit: 50 });
          bidsCount = bidsOnListing.length;
          acceptedBid = bidsOnListing.find((b) => b.status === 'accepted') || null;
        }
        return {
          ...l,
          bids_count: bidsCount,
          accepted_bid: acceptedBid,
        };
      })
    );

    // Build shared listing cache for all referenced listing IDs (in parallel, zero duplicate queries)
    const listingCache = new Map();
    for (const l of enrichedPosted) {
      listingCache.set(l.id, l);
    }
    const referencedListingIds = new Set([
      ...myBids.map((b) => b.listing_id),
      ...myTeamApps.filter((a) => a.status === 'accepted').map((a) => a.listing_id),
      ...allExchanges.filter((e) => e.status === 'accepted').map((e) => e.listing_id),
    ]);
    await Promise.all(
      Array.from(referencedListingIds).map(async (lid) => {
        if (!lid || listingCache.has(lid)) return;
        const found = await db.findOne(TABLES.listings, { id: lid });
        if (found) listingCache.set(lid, found);
      })
    );

    // 6. Enrich bids with listing details and find active work
    let activeWork = [];
    const completed = [];
    const bidHistory = [];

    for (const bid of myBids) {
      const listing = listingCache.get(bid.listing_id) || null;
      bidHistory.push({ ...bid, listing });

      if (bid.status === 'accepted' && listing) {
        if (listing.status === 'in_progress') activeWork.push(listing);
        if (listing.status === 'completed') completed.push(listing);
      }
    }

    // 7. Check team apps for active work
    for (const app of myTeamApps) {
      if (app.status === 'accepted') {
        const listing = listingCache.get(app.listing_id);
        if (listing) {
          if (listing.status === 'in_progress') activeWork.push(listing);
          if (listing.status === 'completed') completed.push(listing);
        }
      }
    }

    // 8. Check exchanges for active work
    for (const exchange of allExchanges) {
      if (exchange.status === 'accepted') {
        const listing = listingCache.get(exchange.listing_id);
        if (listing) {
          if (listing.status === 'in_progress') activeWork.push(listing);
          if (listing.status === 'completed') completed.push(listing);
        }
      }
    }

    // De-duplicate activeWork
    activeWork = activeWork.reduce((acc, listing) => {
      if (!acc.find((l) => l.id === listing.id)) acc.push(listing);
      return acc;
    }, []);

    // Sort activeWork by deadline (earliest first)
    activeWork.sort((a, b) => {
      if (!a.deadline) return 1;
      if (!b.deadline) return -1;
      return new Date(a.deadline) - new Date(b.deadline);
    });

    // 9. Payment Pending tasks:
    // Listings in progress where user is owner with an accepted bid OR user is accepted freelancer
    const paymentPending = [];
    for (const l of enrichedPosted) {
      if (l.mode === 'freelance' && l.status === 'in_progress' && l.accepted_bid) {
        paymentPending.push({
          ...l,
          role_in_task: 'owner',
          amount: l.accepted_bid.amount,
        });
      }
    }
    for (const l of activeWork) {
      if (l.mode === 'freelance' && l.status === 'in_progress') {
        const myAccepted = myBids.find((b) => b.listing_id === l.id && b.status === 'accepted');
        if (myAccepted && !paymentPending.find((p) => p.id === l.id)) {
          paymentPending.push({
            ...l,
            role_in_task: 'freelancer',
            amount: myAccepted.amount,
          });
        }
      }
    }

    // 10. All Involved: Active work + User's in_progress posted listings
    const activePosted = enrichedPosted.filter((l) => l.status === 'in_progress');
    const allInvolved = [...activePosted, ...activeWork].reduce((acc, listing) => {
      if (!acc.find((l) => l.id === listing.id)) acc.push(listing);
      return acc;
    }, []);

    // 11. Completed listings posted by this user
    const ownCompleted = enrichedPosted.filter((l) => l.status === 'completed');
    const allCompleted = [...completed, ...ownCompleted].reduce((acc, listing) => {
      if (!acc.find((l) => l.id === listing.id)) acc.push(listing);
      return acc;
    }, []);

    // 12. Workspace Conversations (Messages tab)
    // Collect unique listings where user is owner or accepted participant (including open team listings)
    const conversationCandidatesMap = new Map();
    for (const l of enrichedPosted) {
      conversationCandidatesMap.set(l.id, l);
    }
    for (const l of [...activeWork, ...allCompleted]) {
      if (!conversationCandidatesMap.has(l.id)) {
        conversationCandidatesMap.set(l.id, l);
      }
    }
    for (const lid of referencedListingIds) {
      if (!lid || conversationCandidatesMap.has(lid)) continue;
      const isAcceptedBid = myBids.some((b) => b.listing_id === lid && b.status === 'accepted');
      const isAcceptedTeam = myTeamApps.some((a) => a.listing_id === lid && a.status === 'accepted');
      const isAcceptedEx = allExchanges.some((e) => e.listing_id === lid && e.status === 'accepted');
      if (isAcceptedBid || isAcceptedTeam || isAcceptedEx) {
        const cached = listingCache.get(lid);
        if (cached) conversationCandidatesMap.set(lid, cached);
      }
    }

    const userCache = new Map();
    const getSafeUser = async (uid) => {
      if (!uid) return null;
      if (userCache.has(uid)) return userCache.get(uid);
      const u = await db.findOne(TABLES.users, { id: uid });
      const safe = u
        ? { id: u.id, full_name: u.full_name || 'Student', avatar_url: u.avatar_url || '' }
        : null;
      userCache.set(uid, safe);
      return safe;
    };

    const rawConversations = await Promise.all(
      Array.from(conversationCandidatesMap.values()).map(async (listing) => {
        const isOwner = listing.owner_id === userId;
        const [history, acceptedIds] = await Promise.all([
          db.findMany(
            TABLES.messages,
            { listing_id: listing.id },
            { orderBy: 'created_at', ascending: false, limit: 50 }
          ),
          getAcceptedParticipantIds(listing),
        ]);
        const messages = await currentChat(listing, history);

        // Only include owned listings in Messages once a participant is accepted or messages exist
        if (isOwner && acceptedIds.size === 0 && messages.length === 0) {
          return null;
        }
        // Safety check for non-owners: must be an accepted participant
        if (!isOwner && !acceptedIds.has(userId)) {
          return null;
        }

        const otherUserIds = isOwner ? Array.from(acceptedIds) : [listing.owner_id];
        const participants = (await Promise.all(otherUserIds.map(getSafeUser))).filter(Boolean);

        const lastMsg = messages[0] || null;
        let lastMessageObj = null;
        if (lastMsg) {
          const sender = await getSafeUser(lastMsg.sender_id);
          const preview = formatMessagePreview(lastMsg.content);
          lastMessageObj = {
            id: lastMsg.id,
            content: preview.text,
            has_image: preview.hasImage,
            sender_id: lastMsg.sender_id,
            sender_name: lastMsg.sender_id === userId ? 'You' : sender?.full_name || 'Student',
            created_at: lastMsg.created_at,
          };
        }

        return {
          listing_id: listing.id,
          listing_title: listing.title,
          mode: listing.mode,
          status: listing.status,
          is_owner: isOwner,
          participants,
          message_count: messages.length,
          last_message: lastMessageObj,
          updated_at: lastMsg?.created_at || listing.updated_at || listing.created_at,
        };
      })
    );

    const conversations = rawConversations
      .filter(Boolean)
      .sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0));

    res.json({
      active_work: activeWork,
      posted: enrichedPosted,
      bid_history: bidHistory,
      payment_pending: paymentPending,
      all_involved: allInvolved,
      completed: allCompleted,
      conversations,
    });
  })
);

export default router;
