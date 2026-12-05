import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertListingParticipant } from '../../utils/listingParticipants.js';

/**
 * Express API routes for messages module.
 * @author = kruthinraj
 * @date = 2026-08-29
 */

const router = Router();

const sendSchema = z.object({
  content: z.string().min(1).max(1000),
});

/** GET /api/messages/:listing_id - retrieve chat history */
router.get(
  '/:listing_id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listing_id } = req.params;
    await assertListingParticipant(listing_id, req.user.id);

    // Using a large limit since we don't have pagination yet
    const messages = await db.findMany(
      TABLES.messages,
      { listing_id },
      { orderBy: 'created_at', ascending: true, limit: 500 }
    );

    // Enrich messages with sender info
    const enriched = await Promise.all(
      messages.map(async (msg) => {
        const sender = await db.findOne(TABLES.users, { id: msg.sender_id });
        return {
          ...msg,
          sender: {
            id: sender?.id,
            full_name: sender?.full_name,
            avatar_url: sender?.avatar_url,
          },
        };
      })
    );

    res.json({ messages: enriched });
  })
);

/** POST /api/messages/:listing_id - send a new message */
router.post(
  '/:listing_id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listing_id } = req.params;
    const { content } = sendSchema.parse(req.body);

    await assertListingParticipant(listing_id, req.user.id);

    const message = await db.insert(TABLES.messages, {
      listing_id,
      sender_id: req.user.id,
      content,
    });

    const sender = await db.findOne(TABLES.users, { id: req.user.id });
    
    res.status(201).json({
      message: {
        ...message,
        sender: {
          id: sender.id,
          full_name: sender.full_name,
          avatar_url: sender.avatar_url,
        },
      },
    });
  })
);

export default router;
