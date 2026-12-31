import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertCanJoin, collegeFilter, describeCollege } from '../../utils/campus.js';
import { withOwners } from '../../utils/listingCards.js';
import { isBoosted, isPremium } from '../../services/premiumService.js';
import { notifyCollege, notifyUsers } from '../../services/pushService.js';
import { settlementOf } from './settlement.js';

/**
 * Quick Picks: small, urgent tasks. The first student to tap takes the task, everybody else
 * sees who has it, and the two agree on the details in the chat.
 * A pick is stored as an accepted bid, so chat, payment, reviews and the dashboard need nothing special.
 */
const router = Router();

/** Tasks one student can have waiting, and picked, at the same time. */
const limitFor = (user) => (isPremium(user) ? 6 : 3);
/** How long a picked task stays on the board after its time is up. */
const LATE_MS = 60 * 60 * 1000;

const quickSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).default(''),
  budget: z.number().int().positive().max(100000),
  minutes: z.number().int().min(5).max(360),
});
const priceSchema = z.object({ amount: z.number().int().positive().max(100000) });

/** Without the column the database driver would keep new tasks in memory, where they get lost. */
let ready = false;
async function assertReady() {
  ready ||= await db.hasColumn(TABLES.listings, 'is_quick');
  if (!ready) throw new ApiError(503, 'Quick Picks are not set up yet. Please try again later.');
}

const isOver = (listing) => new Date(listing.deadline).getTime() <= Date.now();

async function loadQuick(id) {
  const listing = await db.findOne(TABLES.listings, { id });
  if (!listing) throw ApiError.notFound('This task was not found');
  if (!listing.is_quick) throw ApiError.badRequest('This is not a quick task');
  return listing;
}

/** Money that already changed hands must not be left behind with the wrong person. */
async function assertNotPaid(listing) {
  if ((await settlementOf(listing)).status !== 'pending') {
    throw ApiError.conflict('This task is already marked as paid');
  }
}

/** GET /api/listings/quick - what is needed right now, and who is already on it. */
router.get(
  '/quick',
  requireAuth,
  asyncHandler(async (req, res) => {
    const where = { ...(await collegeFilter(req.user)), is_quick: true };
    const [open, picked] = await Promise.all(
      ['open', 'in_progress'].map((status) => db.findMany(TABLES.listings, { ...where, status }, { limit: 50 }))
    );
    const shown = [
      ...open.filter((l) => !isOver(l)),
      ...picked.filter((l) => new Date(l.deadline).getTime() > Date.now() - LATE_MS),
    ].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
      return isBoosted(b) - isBoosted(a) || new Date(a.deadline) - new Date(b.deadline);
    });

    const bids = await db.findByIds(TABLES.bids, shown.map((l) => l.accepted_bid_id).filter(Boolean));
    const people = await db.findByIds(TABLES.users, [...new Set(bids.map((b) => b.bidder_id))], 'id, full_name, avatar_url');
    const pickers = new Map(bids.map((b) => [b.id, people.find((p) => p.id === b.bidder_id)]));
    const listings = (await withOwners(shown)).map((l) => {
      const picker = pickers.get(l.accepted_bid_id);
      return { ...l, picked_by: picker ? { id: picker.id, full_name: picker.full_name, avatar_url: picker.avatar_url ?? '' } : null };
    });
    res.json({ listings });
  })
);

/** POST /api/listings/quick - ask for something small, soon. */
router.post(
  '/quick',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { minutes, ...task } = quickSchema.parse(req.body);
    await assertReady();
    const college = await describeCollege(req.user.college_id);
    if (!college) throw ApiError.badRequest('Only student accounts can post, because a post belongs to a college');
    if (college.must_choose_campus) throw ApiError.badRequest('Choose your campus before you post');

    const mine = await db.findMany(TABLES.listings, { owner_id: req.user.id, is_quick: true, status: 'open' }, { limit: 50 });
    if (mine.filter((l) => !isOver(l)).length >= limitFor(req.user)) {
      throw ApiError.conflict(`You already have ${limitFor(req.user)} quick tasks waiting. Delete one or let one finish first.`);
    }

    const listing = await db.insert(TABLES.listings, {
      ...task,
      mode: 'freelance',
      is_quick: true,
      tags: [],
      image_url: '',
      // Counted here, because the clock on somebody's phone can be wrong
      deadline: new Date(Date.now() + minutes * 60000).toISOString(),
      owner_id: req.user.id,
      college_id: req.user.college_id,
      status: 'open',
      worker_status: 'todo',
    });
    await notifyCollege(req.user.college_id, [req.user.id], {
      type: 'quick_task',
      title: `₹${listing.budget}: ${listing.title}`,
      body: [`Needed within ${minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`}.`, listing.description].filter(Boolean).join(' '),
      url: `/listings/${listing.id}`,
      until: listing.deadline,
    });
    res.status(201).json({ listing });
  })
);

/** POST /api/listings/:id/pick - the first one to tap gets it. */
router.post(
  '/:id/pick',
  requireAuth,
  asyncHandler(async (req, res) => {
    const listing = await loadQuick(req.params.id);
    if (listing.owner_id === req.user.id) throw ApiError.forbidden('You cannot pick your own task');
    await assertCanJoin(req.user, listing);
    if (listing.status !== 'open') throw ApiError.conflict('Somebody else has just picked this task');
    if (isOver(listing)) throw ApiError.conflict('The time for this task is over');

    const earlier = await db.findOne(TABLES.bids, { listing_id: listing.id, bidder_id: req.user.id });
    if (earlier?.status === 'rejected') throw ApiError.forbidden('The person who posted this task wants somebody else to do it');

    const picks = await db.findMany(TABLES.bids, { bidder_id: req.user.id, status: 'accepted' }, { limit: 100 });
    const tasks = await db.findByIds(TABLES.listings, picks.map((b) => b.listing_id), 'id, status, is_quick');
    if (tasks.filter((l) => l.is_quick && l.status === 'in_progress').length >= limitFor(req.user)) {
      throw ApiError.conflict(`You already have ${limitFor(req.user)} quick tasks to do. Finish or give back one first.`);
    }

    // Only one of two simultaneous taps can find the task still open
    const taken = await db.update(TABLES.listings, { id: listing.id, status: 'open' }, { status: 'in_progress', worker_status: 'todo' });
    if (!taken) throw ApiError.conflict('Somebody else has just picked this task');
    let picked;
    try {
      // One row per student and task, and a new pick needs a new start time for its chat
      if (earlier) await db.remove(TABLES.bids, { id: earlier.id });
      const bid = await db.insert(TABLES.bids, {
        listing_id: listing.id,
        bidder_id: req.user.id,
        amount: taken.budget,
        message: 'Picked this quick task',
        status: 'accepted',
      });
      picked = await db.update(TABLES.listings, { id: listing.id }, { accepted_bid_id: bid.id });
    } catch (err) {
      await db.update(TABLES.listings, { id: listing.id }, { status: 'open', accepted_bid_id: null });
      throw err;
    }
    await notifyUsers([listing.owner_id], {
      type: 'quick_update',
      title: `${req.user.full_name || 'A classmate'} picked your task`,
      body: `${listing.title}. Say hello in the chat.`,
      url: `/listings/${listing.id}`,
    });
    res.json({ listing: picked });
  })
);

/** POST /api/listings/:id/drop - either student ends the pick, and the task is free again. */
router.post(
  '/:id/drop',
  requireAuth,
  asyncHandler(async (req, res) => {
    const listing = await loadQuick(req.params.id);
    const bid = listing.accepted_bid_id && (await db.findOne(TABLES.bids, { id: listing.accepted_bid_id, status: 'accepted' }));
    const isOwner = listing.owner_id === req.user.id;
    if (!isOwner && bid?.bidder_id !== req.user.id) throw ApiError.forbidden('Only the two students on this task can do that');
    if (listing.status !== 'in_progress' || !bid) throw ApiError.conflict('Nobody is working on this task now');
    await assertNotPaid(listing);

    // "rejected" stops the same student from picking it again, "withdrawn" does not
    const ended = await db.update(TABLES.bids, { id: bid.id, status: 'accepted' }, { status: isOwner ? 'rejected' : 'withdrawn' });
    if (!ended) throw ApiError.conflict('Nobody is working on this task now');
    const free = await db.update(
      TABLES.listings,
      { id: listing.id, status: 'in_progress', accepted_bid_id: bid.id },
      { status: 'open', accepted_bid_id: null, worker_status: 'todo' }
    );
    if (!free) {
      await db.update(TABLES.bids, { id: bid.id }, { status: 'accepted' });
      throw ApiError.conflict('This task has just changed. Please look again.');
    }
    await notifyUsers([isOwner ? bid.bidder_id : listing.owner_id], {
      type: 'quick_update',
      title: isOwner ? 'Somebody else will do this task' : `${req.user.full_name || 'Your classmate'} gave back your task`,
      body: isOwner ? `${listing.title}. You can stop working on it.` : `${listing.title}. Others can pick it now.`,
      url: `/listings/${listing.id}`,
    });
    res.json({ listing: free });
  })
);

/** PATCH /api/listings/:id/price - the student who pays changes the price, before or after the pick. */
router.patch(
  '/:id/price',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { amount } = priceSchema.parse(req.body);
    const listing = await loadQuick(req.params.id);
    if (listing.owner_id !== req.user.id) throw ApiError.forbidden('Only the person who posted this task can change the price');
    if (!['open', 'in_progress'].includes(listing.status)) throw ApiError.conflict('This task is finished');
    await assertNotPaid(listing);
    if (amount === listing.budget) return res.json({ listing });

    const updated = await db.update(TABLES.listings, { id: listing.id, status: listing.status }, { budget: amount });
    if (!updated) throw ApiError.conflict('This task has just changed. Please look again.');
    if (updated.status === 'in_progress' && updated.accepted_bid_id) {
      await db.update(TABLES.bids, { id: updated.accepted_bid_id }, { amount });
      await db.insert(TABLES.messages, {
        listing_id: listing.id,
        sender_id: req.user.id,
        content: `I changed the price from ₹${listing.budget} to ₹${amount}.`,
      });
    }
    return res.json({ listing: updated });
  })
);

export default router;
