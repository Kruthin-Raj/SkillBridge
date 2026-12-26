import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { logAction } from '../../utils/audit.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import { requirePermission } from '../../middleware/requireAdmin.js';

/** Notices and event banners written by staff and shown to every student. */
const router = Router();
const TABLE = 'announcements';
const staffOnly = [requireAuth, requirePermission('announcements')];

const optionalDate = z.union([z.string().datetime(), z.null()]);
const schema = z.object({
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().max(400).default(''),
  link_url: z
    .string()
    .trim()
    .max(300)
    .refine((v) => v === '' || /^\/(?![/\\])/.test(v) || /^https?:\/\//i.test(v), 'Use a page like /browse or a full https:// link')
    .default(''),
  tone: z.enum(['info', 'event', 'alert']).default('info'),
  starts_at: optionalDate.default(null),
  ends_at: optionalDate.default(null),
  is_active: z.boolean().default(true),
});

export async function getLiveAnnouncements() {
  const now = Date.now();
  const rows = await db.findMany(TABLE, { is_active: true }, { limit: 30 });
  return rows.filter(
    (a) =>
      (!a.starts_at || new Date(a.starts_at).getTime() <= now) &&
      (!a.ends_at || new Date(a.ends_at).getTime() > now)
  );
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const live = await getLiveAnnouncements();
    res.json({ announcements: live.slice(0, 5).map(({ created_by, ...a }) => a) });
  })
);

router.get(
  '/all',
  staffOnly,
  asyncHandler(async (_req, res) => {
    res.json({ announcements: await db.findMany(TABLE, {}, { limit: 100 }) });
  })
);

router.post(
  '/',
  staffOnly,
  asyncHandler(async (req, res) => {
    const announcement = await db.insert(TABLE, { ...schema.parse(req.body), created_by: req.user.id });
    await logAction(req, 'announcement.create', announcement.title);
    res.status(201).json({ announcement });
  })
);

router.put(
  '/:id',
  staffOnly,
  asyncHandler(async (req, res) => {
    const announcement = await db.update(TABLE, { id: req.params.id }, schema.parse(req.body));
    if (!announcement) throw ApiError.notFound('Announcement not found');
    await logAction(req, 'announcement.update', announcement.title);
    res.json({ announcement });
  })
);

router.delete(
  '/:id',
  staffOnly,
  asyncHandler(async (req, res) => {
    const existing = await db.findOne(TABLE, { id: req.params.id });
    if (!existing) throw ApiError.notFound('Announcement not found');
    await db.remove(TABLE, { id: existing.id });
    await logAction(req, 'announcement.delete', existing.title);
    res.json({ success: true });
  })
);

export default router;
