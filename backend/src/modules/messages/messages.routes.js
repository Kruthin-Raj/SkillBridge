import { Router } from 'express';
import { z } from 'zod';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { assertListingParticipant } from '../../utils/listingParticipants.js';
import { currentChat } from '../../utils/quickPicks.js';
import { notifyUsers } from '../../services/pushService.js';

/**
 * Express API routes for messages module.
 * @author = kruthinraj
 * @date = 2026-08-29
 */

const router = Router();

/** A picture travels inside the message, before the text. */
const PICTURE = /^\[IMG\]data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+\[\/IMG\]/;
const textOf = (content) => content.replace(PICTURE, '').trim();

const sendSchema = z.object({
  content: z
    .string()
    .min(1)
    .max(300000, 'This picture is too large')
    .refine((c) => textOf(c).length <= 1000, 'A message can have up to 1,000 characters'),
});

/** GET /api/messages/:listing_id - retrieve chat history */
router.get(
  '/:listing_id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { listing_id } = req.params;
    const { listing } = await assertListingParticipant(listing_id, req.user.id);

    // Using a large limit since we don't have pagination yet
    const history = await db.findMany(
      TABLES.messages,
      { listing_id },
      { orderBy: 'created_at', ascending: true, limit: 500 }
    );

    const messages = await currentChat(listing, history);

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

    const { listing, acceptedIds } = await assertListingParticipant(listing_id, req.user.id);

    const message = await db.insert(TABLES.messages, {
      listing_id,
      sender_id: req.user.id,
      content,
    });

    const sender = await db.findOne(TABLES.users, { id: req.user.id });
    const text = textOf(content);
    await notifyUsers([listing.owner_id, ...acceptedIds].filter((id) => id !== req.user.id), {
      type: 'message',
      title: sender.full_name || 'New message',
      body: text ? text.slice(0, 120) : 'Sent a picture',
      url: `/listings/${listing_id}`,
    });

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
