import { Router } from 'express';
import { db, TABLES } from '../../db/index.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { getLiveAnnouncements } from '../announcements/announcements.routes.js';
import { getDetails } from '../../utils/userProfile.js';
import { isPremium } from '../../services/premiumService.js';
import { matchesWords } from '../../services/pushService.js';

/**
 * Express API routes for notifications module.
 * @author = kruthinraj
 * @date = 2026-08-27
 */

const router = Router();

/** Quick tasks waiting at the student's college, and who picked or gave back their own. */
async function buildQuickNews(user, myBids, myQuickTasks) {
  const news = [];
  const bids = myQuickTasks.flatMap(({ l, bids: list }) => list.map((bid) => ({ bid, listing: l })));
  const names = new Map(
    (await db.findByIds(TABLES.users, [...new Set(bids.map(({ bid }) => bid.bidder_id))], 'id, full_name')).map((u) => [u.id, u.full_name || 'A student'])
  );
  for (const { bid, listing } of bids) {
    const name = names.get(bid.bidder_id) ?? 'A student';
    if (bid.status === 'accepted') {
      news.push({ id: `quick-picked-${bid.id}`, type: 'quick_update', message: `${name} picked your task "${listing.title}"`, listing_id: listing.id, created_at: bid.created_at });
    } else if (bid.status === 'withdrawn') {
      news.push({ id: `quick-dropped-${bid.id}`, type: 'quick_update', message: `${name} gave back your task "${listing.title}"`, listing_id: listing.id, created_at: bid.updated_at || bid.created_at });
    }
  }

  if (!user?.college_id) return news;
  const open = await db
    .findMany(
      TABLES.listings,
      { college_id: user.college_id, is_quick: true, status: 'open' },
      { limit: 30, columns: 'id, owner_id, title, budget, deadline, created_at, updated_at' }
    )
    .catch(() => []);
  const tried = new Set(myBids.map((b) => b.listing_id));
  for (const l of open) {
    const minutes = Math.ceil((new Date(l.deadline) - Date.now()) / 60000);
    if (minutes <= 0 || l.owner_id === user.id || tried.has(l.id)) continue;
    const time = minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`;
    news.push({ id: `quick-${l.id}`, type: 'quick_task', message: `Quick task for ₹${l.budget}: "${l.title}", ${time} left`, listing_id: l.id, created_at: l.updated_at || l.created_at });
  }
  return news;
}

/**
 * Build notification objects by scanning recent activity relevant to the user.
 * This is a computed view — no dedicated notifications table needed.
 */
async function buildNotifications(userId) {
  const notifications = [];

  const [user, myListings, myBids, exchanges, myTeamApps, adminActions, myQuick] = await Promise.all([
    db.findOne(TABLES.users, { id: userId }),
    db.findMany(
      TABLES.listings,
      { owner_id: userId },
      // Pictures live in the row, so they are left out of a query that runs all day
      { limit: 100, columns: 'id, title, mode, status, created_at, updated_at' }
    ),
    db.findMany(TABLES.bids, { bidder_id: userId }, { limit: 100 }),
    db.findMany(TABLES.exchanges, { owner_id: userId }, { limit: 100 }),
    db.findMany('team_applications', { applicant_id: userId }, { limit: 100 }).catch(() => []),
    db.findMany(TABLES.admin_actions, { user_id: userId }, { limit: 50 }).catch(() => []),
    // Asked separately: naming a missing column above would empty the whole list
    db.findMany(TABLES.listings, { owner_id: userId, is_quick: true }, { limit: 100, columns: 'id' }).catch(() => []),
  ]);
  const myQuickIds = new Set(myQuick.map((l) => l.id));

  const lastRead = user?.last_read_at ? new Date(user.last_read_at) : new Date(0);

  const listingCache = new Map();
  for (const l of myListings) {
    listingCache.set(l.id, l);
  }

  // Fetch bids/apps on user's listings + missing listings referenced by bids/exchanges/teams in parallel
  const missingListingIds = new Set();
  for (const bid of myBids) {
    if ((bid.status === 'accepted' || bid.status === 'rejected') && !listingCache.has(bid.listing_id)) {
      missingListingIds.add(bid.listing_id);
    }
  }
  for (const ex of exchanges) {
    if (!listingCache.has(ex.listing_id)) missingListingIds.add(ex.listing_id);
  }
  for (const app of myTeamApps) {
    if ((app.status === 'accepted' || app.status === 'removed') && !listingCache.has(app.listing_id)) {
      missingListingIds.add(app.listing_id);
    }
  }

  const [bidsPerListing, appsPerTeamListing] = await Promise.all([
    Promise.all(
      myListings.map((l) =>
        l.mode === 'freelance'
          ? db.findMany(TABLES.bids, { listing_id: l.id }, { limit: 50 }).then((bids) => ({ l, bids }))
          : Promise.resolve({ l, bids: [] })
      )
    ),
    Promise.all(
      myListings
        .filter((l) => l.mode === 'team')
        .map((l) =>
          db.findMany('team_applications', { listing_id: l.id }, { limit: 50 }).then((apps) => ({ l, apps }))
        )
    ),
    Promise.all(
      Array.from(missingListingIds).map(async (lid) => {
        if (!lid) return;
        const found = await db.findOne(TABLES.listings, { id: lid });
        if (found) listingCache.set(lid, found);
      })
    ),
  ]);

  const quickNews = await buildQuickNews(user, myBids, bidsPerListing.filter(({ l }) => myQuickIds.has(l.id)));
  notifications.push(...quickNews.map((n) => ({ ...n, read: new Date(n.created_at) <= lastRead })));

  // 1. New bids on user's listings
  for (const { l: listing, bids } of bidsPerListing) {
    if (myQuickIds.has(listing.id)) continue;
    for (const bid of bids) {
      notifications.push({
        id: `bid-${bid.id}`,
        type: 'new_bid',
        message: `New bid of ₹${bid.amount} on "${listing.title}"`,
        listing_id: listing.id,
        created_at: bid.created_at,
        read: new Date(bid.created_at) <= lastRead,
      });
    }
  }

  // 2. Bid accepted/rejected on listings user bid on
  for (const bid of myBids) {
    if (listingCache.get(bid.listing_id)?.is_quick) {
      if (bid.status === 'rejected') {
        notifications.push({
          id: `quick-ended-${bid.id}`,
          type: 'quick_update',
          message: `Somebody else will do "${listingCache.get(bid.listing_id).title}". You can stop working on it`,
          listing_id: bid.listing_id,
          created_at: bid.updated_at || bid.created_at,
          read: new Date(bid.updated_at || bid.created_at) <= lastRead,
        });
      }
      continue;
    }
    if (bid.status === 'accepted') {
      const listing = listingCache.get(bid.listing_id);
      notifications.push({
        id: `bid-accepted-${bid.id}`,
        type: 'bid_accepted',
        message: `Your bid was accepted on "${listing?.title || 'a listing'}"`,
        listing_id: bid.listing_id,
        created_at: bid.updated_at || bid.created_at,
        read: new Date(bid.updated_at || bid.created_at) <= lastRead,
      });
    }
    if (bid.status === 'rejected') {
      const listing = listingCache.get(bid.listing_id);
      notifications.push({
        id: `bid-rejected-${bid.id}`,
        type: 'bid_rejected',
        message: `Your bid was not selected on "${listing?.title || 'a listing'}"`,
        listing_id: bid.listing_id,
        created_at: bid.updated_at || bid.created_at,
        read: new Date(bid.updated_at || bid.created_at) <= lastRead,
      });
    }
  }

  // 3. Exchange proposals on user's listings
  for (const ex of exchanges) {
    const listing = listingCache.get(ex.listing_id);
    notifications.push({
      id: `exchange-${ex.id}`,
      type: 'exchange_proposal',
      message: `New swap proposal on "${listing?.title || 'a listing'}"`,
      listing_id: ex.listing_id,
      created_at: ex.created_at,
      read: new Date(ex.created_at) <= lastRead,
    });
  }

  // 3.5 Team applications on user's listings
  for (const { l: listing, apps } of appsPerTeamListing) {
    for (const app of apps) {
      notifications.push({
        id: `team-app-${app.id}`,
        type: 'team_application',
        message: `New application for your team on "${listing.title}"`,
        listing_id: listing.id,
        created_at: app.created_at,
        read: new Date(app.created_at) <= lastRead,
      });
    }
  }

  // 3.6 Team application status updates for the user
  for (const app of myTeamApps) {
    if (app.status === 'accepted') {
      const listing = listingCache.get(app.listing_id);
      notifications.push({
        id: `team-accepted-${app.id}`,
        type: 'team_accepted',
        message: `You have been selected for the team "${listing?.title || 'a listing'}"!`,
        listing_id: app.listing_id,
        created_at: app.updated_at || app.created_at,
        read: new Date(app.updated_at || app.created_at) <= lastRead,
      });
    }
    if (app.status === 'removed') {
      const listing = listingCache.get(app.listing_id);
      notifications.push({
        id: `team-removed-${app.id}`,
        type: 'team_removed',
        message: `You have been removed from the team "${listing?.title || 'a listing'}"`,
        listing_id: app.listing_id,
        created_at: app.updated_at || app.created_at,
        read: new Date(app.updated_at || app.created_at) <= lastRead,
      });
    }
  }

  // 4. Listings completed (that user posted)
  for (const listing of myListings) {
    if (listing.status === 'completed') {
      notifications.push({
        id: `completed-${listing.id}`,
        type: 'listing_completed',
        message: `"${listing.title}" has been marked as completed`,
        listing_id: listing.id,
        created_at: listing.updated_at || listing.created_at,
        read: new Date(listing.updated_at || listing.created_at) <= lastRead,
      });
    }
  }

  // 5. Admin Warnings and Unblocks
  for (const action of adminActions) {
    if (action.action === 'warn') {
      notifications.push({
        id: `warn-${action.id}`,
        type: 'admin_warning',
        message: `Admin Warning: ${action.message || 'Please review community guidelines.'}`,
        image_url: action.image_url || undefined,
        created_at: action.created_at,
        read: new Date(action.created_at) <= lastRead,
      });
    } else if (action.action === 'unblock') {
      notifications.push({
        id: `unblock-${action.id}`,
        type: 'admin_unblock',
        message: `Account Unblocked: ${action.message || 'You have been unblocked by the administration.'}`,
        image_url: action.image_url || undefined,
        created_at: action.created_at,
        read: new Date(action.created_at) <= lastRead,
      });
    }
  }

  // Sort newest first
  const [announcements, details] = await Promise.all([getLiveAnnouncements(), getDetails(userId)]);
  for (const a of announcements) {
    const at = a.starts_at || a.created_at;
    notifications.push({
      id: `announcement-${a.id}`,
      type: 'announcement',
      message: a.body ? `${a.title}: ${a.body}` : a.title,
      link_url: a.link_url || undefined,
      created_at: at,
      read: new Date(at) <= lastRead,
    });
  }

  // New posts with one of the words a pass holder is watching for
  if (isPremium(user) && details.alert_words.length && user.college_id) {
    const recent = await db.findMany(
      TABLES.listings,
      { college_id: user.college_id, status: 'open' },
      { limit: 50, columns: 'id, owner_id, title, description, tags, skill_offered, skill_wanted, is_quick, created_at' }
    );
    for (const l of recent) {
      if (l.is_quick || l.owner_id === userId || !matchesWords(l, details.alert_words)) continue;
      notifications.push({ id: `alert-${l.id}`, type: 'post_alert', message: `A new post for you: "${l.title}"`, listing_id: l.id, created_at: l.created_at, read: new Date(l.created_at) <= lastRead });
    }
  }

  // Types the student switched off in Settings. Messages from admins always arrive.
  const muted = new Set(details.muted_types);
  const wanted = notifications.filter((n) => !muted.has(n.type));
  wanted.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return wanted;
}

/** GET /api/notifications — all events relevant to the signed-in user. */
router.get(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const notifications = await buildNotifications(req.user.id);
    const unread_count = notifications.filter((n) => !n.read).length;
    res.json({ notifications, unread_count });
  })
);

/** PATCH /api/notifications/read — mark everything as read. */
router.patch(
  '/read',
  requireAuth,
  asyncHandler(async (req, res) => {
    await db.update(TABLES.users, { id: req.user.id }, { last_read_at: new Date().toISOString() });
    res.json({ success: true });
  })
);

/** GET /api/notifications/stream — SSE for live unread count. */
router.get(
  '/stream',
  requireAuth,
  asyncHandler(async (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    // Send an immediate update
    const notifications = await buildNotifications(req.user.id);
    let lastCount = notifications.filter((n) => !n.read).length;
    res.write(`data: ${JSON.stringify({ unread_count: lastCount })}\n\n`);

    // Poll every 12 seconds without overlapping slow DB requests
    let polling = false;
    const intervalId = setInterval(async () => {
      if (polling) return;
      polling = true;
      try {
        const notifs = await buildNotifications(req.user.id);
        const count = notifs.filter((n) => !n.read).length;
        if (count !== lastCount) {
          lastCount = count;
          res.write(`data: ${JSON.stringify({ unread_count: count })}\n\n`);
        }
      } catch (err) {
        console.error('SSE Poll error:', err);
      } finally {
        polling = false;
      }
    }, 12000);

    req.on('close', () => {
      polling = true;
      clearInterval(intervalId);
    });
  })
);

export default router;
