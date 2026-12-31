import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../../middleware/requireAuth.js';
import { greet, isPushService, pushKeys, saveDevice } from '../../services/pushService.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

const router = Router();

const endpoint = z.string().max(1000).refine(isPushService, 'This browser is not supported');
const base64 = (length) => z.string().regex(/^[\w-]+=*$/).refine((v) => Buffer.from(v, 'base64url').length === length, 'Not a valid key');
const deviceSchema = z.object({ endpoint, keys: z.object({ p256dh: base64(65), auth: base64(16) }), welcome: z.boolean().default(false) });

/** GET /api/push/key - what a browser needs before it can say yes. Null while this is not set up. */
router.get(
  '/key',
  requireAuth,
  asyncHandler(async (_req, res) => {
    res.json({ key: (await pushKeys())?.publicKey ?? null });
  })
);

/** POST /api/push/devices - send notifications to this browser. Repeated on every visit. */
router.post(
  '/devices',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { welcome, ...details } = deviceSchema.parse(req.body);
    const device = await saveDevice(req.user, details);
    if (welcome) await greet(device);
    res.json({ success: true });
  })
);

export default router;
