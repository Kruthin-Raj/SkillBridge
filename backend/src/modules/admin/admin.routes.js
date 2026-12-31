import { Router } from 'express';
import { db, TABLES } from '../../db/index.js';
import { ApiError } from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { requireAuth } from '../../middleware/requireAuth.js';
import {
  STAFF_PERMISSIONS,
  getStaffAccess,
  isAdminEmail,
  requirePermission,
  requireStaff,
} from '../../middleware/requireAdmin.js';
import { z } from 'zod';
import { logAction } from '../../utils/audit.js';
import { addCampuses, collegeNames, collegesWithCampuses, moveToCampus, removeCampus } from '../../utils/campus.js';
import { withOwners } from '../../utils/listingCards.js';
import { sanitizeUser } from '../auth/auth.service.js';
import { assertNoOpenPayment } from '../../services/paymentsService.js';
import { getUserLastLogin } from '../../services/loginTracker.js';
import {
  getAllCollegeRequests,
  approveCollegeRequest,
  rejectCollegeRequest,
  deleteCollegeRequest,
} from '../../services/collegeRequestsService.js';

/**
 * Express API routes for admin module.
 * @author = kruthinraj
 * @date = 2026-09-03
 */

const router = Router();

/** Staff can act on students. Only the owner can act on staff, and nobody on the owner. */
async function assertCanModerate(req, target) {
  const access = await getStaffAccess(target);
  if (access.role === 'admin') throw ApiError.forbidden('The owner account cannot be changed here');
  if (access.role && !isAdminEmail(req.user.email)) {
    throw ApiError.forbidden('Only the owner can warn or block staff');
  }
}

const LISTING_MODE_KEYS = ['freelance', 'exchange', 'team'];
const LISTING_COLUMNS =
  'id, owner_id, mode, title, tags, budget, deadline, people_required, skill_offered, skill_wanted, status, created_at';
const DAY_MS = 24 * 60 * 60 * 1000;

/** GET /api/admin/overview - numbers, chart and queues for the first admin page. */
router.get(
  '/overview',
  requireAuth,
  requireStaff,
  asyncHandler(async (req, res) => {
    const all = { limit: 1000 };
    const [users, listings, bids, reports, tickets, requests] = await Promise.all([
      db.findMany(TABLES.users, {}, { ...all, columns: 'id, email, is_blocked, created_at' }),
      db.findMany(TABLES.listings, {}, { ...all, columns: LISTING_COLUMNS }),
      db.findMany(TABLES.bids, {}, { ...all, columns: 'id, listing_id, amount, status, created_at' }),
      db.findMany(TABLES.reports, {}, { ...all, columns: 'id, created_at' }),
      db.findMany(TABLES.support_tickets, {}, { ...all, columns: 'id, status, created_at' }),
      req.staff.permissions.includes('colleges') ? getAllCollegeRequests() : [],
    ]);
    const students = users.filter((u) => !isAdminEmail(u.email));
    const byStatus = (status) => listings.filter((l) => l.status === status).length;
    const completed = new Set(listings.filter((l) => l.status === 'completed').map((l) => l.id));

    // Days follow the time in India, where the campuses are
    const dayOf = (value) => new Date(new Date(value).getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const chart = Array.from({ length: 14 }, (_, i) => ({
      date: dayOf(Date.now() - (13 - i) * DAY_MS),
      students: 0,
      posts: 0,
      bids: 0,
    }));
    const days = new Map(chart.map((d) => [d.date, d]));
    for (const [key, rows] of [['students', students], ['posts', listings], ['bids', bids]]) {
      for (const row of rows) {
        const day = row.created_at && days.get(dayOf(row.created_at));
        if (day) day[key] += 1;
      }
    }

    res.json({
      kpis: {
        students: students.length,
        blocked: students.filter((u) => u.is_blocked).length,
        open_posts: byStatus('open'),
        in_progress: byStatus('in_progress'),
        completed: byStatus('completed'),
        bids: bids.length,
        paid_value: bids
          .filter((b) => b.status === 'accepted' && completed.has(b.listing_id))
          .reduce((sum, b) => sum + (b.amount || 0), 0),
      },
      modes: LISTING_MODE_KEYS.map((mode) => ({ mode, count: listings.filter((l) => l.mode === mode).length })),
      queues: {
        reports: reports.length,
        tickets: tickets.filter((t) => t.status === 'open' || t.status === 'in_progress').length,
        college_requests: requests.filter((r) => r.status === 'pending').length,
      },
      chart,
      recent_posts: await withOwners(listings.slice(0, 6)),
    });
  })
);

/** GET /api/admin/listings - every post, whatever its status. */
router.get(
  '/listings',
  requireAuth,
  requirePermission('listings'),
  asyncHandler(async (_req, res) => {
    const listings = await db.findMany(TABLES.listings, {}, { limit: 500, columns: LISTING_COLUMNS });
    res.json({ listings: await withOwners(listings.map(({ image_url, description, ...l }) => l)) });
  })
);

/** GET /api/admin/activity - what staff have done, newest first. */
router.get(
  '/activity',
  requireAuth,
  requirePermission('activity'),
  asyncHandler(async (_req, res) => {
    res.json({ activity: await db.findMany('audit_logs', {}, { limit: 200 }) });
  })
);

/** GET /api/admin/staff - people the owner has given a role. */
router.get(
  '/staff',
  requireAuth,
  requirePermission('staff'),
  asyncHandler(async (_req, res) => {
    const rows = await db.findMany('staff_roles', {}, { limit: 100 });
    const staff = await Promise.all(
      rows.map(async (r) => {
        const u = await db.findOne(TABLES.users, { id: r.user_id });
        return u && { user_id: u.id, full_name: u.full_name, email: u.email, role: r.role, created_at: r.created_at };
      })
    );
    res.json({ staff: staff.filter(Boolean) });
  })
);

/** PUT /api/admin/staff - give an existing account a role, or change it. */
router.put(
  '/staff',
  requireAuth,
  requirePermission('staff'),
  asyncHandler(async (req, res) => {
    const { email, role } = z
      .object({ email: z.string().trim().toLowerCase().email(), role: z.enum(Object.keys(STAFF_PERMISSIONS)) })
      .parse(req.body);
    const user = await db.findOne(TABLES.users, { email });
    if (!user) throw ApiError.notFound('No account uses that email. Ask them to register first.');
    if (isAdminEmail(email)) throw ApiError.badRequest('The owner already has full access');
    const existing = await db.findOne('staff_roles', { user_id: user.id });
    if (existing) await db.update('staff_roles', { user_id: user.id }, { role });
    else await db.insert('staff_roles', { user_id: user.id, role });
    await logAction(req, 'staff.set', email, role);
    res.json({ success: true });
  })
);

router.delete(
  '/staff/:userId',
  requireAuth,
  requirePermission('staff'),
  asyncHandler(async (req, res) => {
    await db.remove('staff_roles', { user_id: req.params.userId });
    const user = await db.findOne(TABLES.users, { id: req.params.userId });
    await logAction(req, 'staff.remove', user?.email || req.params.userId);
    res.json({ success: true });
  })
);

/** GET /api/admin/users - Get all users with last login and activity status (Admin only) */
router.get(
  '/users',
  requireAuth,
  requirePermission('users'),
  asyncHandler(async (req, res) => {
    const users = await db.findMany(
      TABLES.users,
      {},
      { orderBy: 'created_at', ascending: false, limit: 1000 }
    );
    const names = await collegeNames();
    // Exclude the admin from the management list
    const filteredUsers = users.filter((u) => !isAdminEmail(u.email));

    const enrichedUsers = filteredUsers.map((u) => {
      const lastLogin = getUserLastLogin(u);
      const lastLoginDate = lastLogin ? new Date(lastLogin) : new Date(u.created_at || 0);
      const now = Date.now();
      const diffMs = Math.max(0, now - lastLoginDate.getTime());
      const diffMinutes = Math.floor(diffMs / (1000 * 60));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      // Real-time online & last seen status:
      // Online Now: active within the last 10 minutes
      const isOnline = !u.is_blocked && diffMinutes <= 10;
      // Seen Today: active within the last 24 hours
      const isSeenToday = !u.is_blocked && diffHours < 24;

      return {
        ...sanitizeUser(u),
        college_name: names.get(u.college_id) ?? '',
        last_seen_at: lastLogin,
        last_login_at: lastLogin,
        is_online: isOnline,
        is_seen_today: isSeenToday,
        is_active: isOnline || isSeenToday,
        diff_minutes: diffMinutes,
        diff_hours: diffHours,
        diff_days: diffDays,
      };
    });

    res.json({ users: enrichedUsers });
  })
);

/** GET /api/admin/reports - Get all reports (Admin only) */
router.get(
  '/reports',
  requireAuth,
  requirePermission('reports'),
  asyncHandler(async (req, res) => {
    const reports = await db.findMany(
      TABLES.reports,
      {},
      { orderBy: 'created_at', ascending: false, limit: 100 }
    );

    const userIds = [...new Set(reports.flatMap(r => [r.reported_user_id, r.reporter_id]))];
    const listingIds = [...new Set(reports.filter(r => r.listing_id).map(r => r.listing_id))];
    
    const users = await Promise.all(userIds.map(id => db.findOne(TABLES.users, { id })));
    const listings = await Promise.all(listingIds.map(id => db.findOne(TABLES.listings, { id })));
    
    const userMap = users.reduce((acc, u) => { if (u) acc[u.id] = u; return acc; }, {});
    const listingMap = listings.reduce((acc, l) => { if (l) acc[l.id] = l; return acc; }, {});

    const enrichedReports = reports.map(r => ({
      ...r,
      reported_email: userMap[r.reported_user_id]?.email,
      reported_name: userMap[r.reported_user_id]?.full_name,
      reporter_email: userMap[r.reporter_id]?.email,
      reporter_name: userMap[r.reporter_id]?.full_name,
      listing_title: listingMap[r.listing_id]?.title,
    }));

    res.json({ reports: enrichedReports });
  })
);

/** POST /api/admin/users/:id/warn - Warn a user (Admin only) */
router.post(
  '/users/:id/warn',
  requireAuth,
  requirePermission('users'),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const { message = '', image_url = '' } = req.body || {};
    
    const user = await db.findOne(TABLES.users, { id: userId });
    
    if (!user) throw ApiError.notFound('User not found');
    await assertCanModerate(req, user);

    const newCount = (user.warnings_count || 0) + 1;
    const updatedUser = await db.update(
      TABLES.users,
      { id: userId },
      { warnings_count: newCount, updated_at: new Date().toISOString() }
    );
    
    await db.insert(TABLES.admin_actions, {
      user_id: userId,
      action: 'warn',
      message,
      image_url,
    });

    await logAction(req, 'user.warn', user.full_name || user.email, message);
    res.json({ user: sanitizeUser(updatedUser) });
  })
);

/** POST /api/admin/users/:id/block - Block a user (Admin only) */
router.post(
  '/users/:id/block',
  requireAuth,
  requirePermission('users'),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const { message = '', image_url = '' } = req.body || {};
    
    if (userId === req.user.id) {
      throw ApiError.badRequest('You cannot block yourself');
    }

    const user = await db.findOne(TABLES.users, { id: userId });
    if (!user) throw ApiError.notFound('User not found');
    await assertCanModerate(req, user);

    const updatedUser = await db.update(TABLES.users, { id: userId }, { is_blocked: true, updated_at: new Date().toISOString() });

    await db.insert(TABLES.admin_actions, {
      user_id: userId,
      action: 'block',
      message,
      image_url,
    });

    await logAction(req, 'user.block', user.full_name || user.email, message);
    res.json({ success: true, user: sanitizeUser(updatedUser) });
  })
);

/** POST /api/admin/users/:id/unblock - Unblock a user (Admin only) */
router.post(
  '/users/:id/unblock',
  requireAuth,
  requirePermission('users'),
  asyncHandler(async (req, res) => {
    const userId = req.params.id;
    const { message = '', image_url = '' } = req.body || {};
    
    const user = await db.findOne(TABLES.users, { id: userId });
    if (!user) throw ApiError.notFound('User not found');
    await assertCanModerate(req, user);

    const updatedUser = await db.update(TABLES.users, { id: userId }, { is_blocked: false, updated_at: new Date().toISOString() });

    await db.insert(TABLES.admin_actions, {
      user_id: userId,
      action: 'unblock',
      message,
      image_url,
    });

    await logAction(req, 'user.unblock', user.full_name || user.email, message);
    res.json({ success: true, user: sanitizeUser(updatedUser) });
  })
);

/** DELETE /api/admin/reports/:id - Delete a report (Admin only) */
router.delete(
  '/reports/:id',
  requireAuth,
  requirePermission('reports'),
  asyncHandler(async (req, res) => {
    const reportId = req.params.id;
    
    const report = await db.findOne(TABLES.reports, { id: reportId });
    if (!report) throw ApiError.notFound('Report not found');

    await db.remove(TABLES.reports, { id: reportId });
    await logAction(req, 'report.dismiss', report.reason, report.description);

    res.json({ success: true });
  })
);

/** DELETE /api/admin/listings/:id - Delete a listing (Admin only) */
router.delete(
  '/listings/:id',
  requireAuth,
  requirePermission('listings'),
  asyncHandler(async (req, res) => {
    const listingId = req.params.id;
    
    const listing = await db.findOne(TABLES.listings, { id: listingId });
    if (!listing) throw ApiError.notFound('Listing not found');
    await assertNoOpenPayment(listingId);

    await db.remove(TABLES.listings, { id: listingId });
    await logAction(req, 'listing.remove', listing.title);

    res.json({ success: true });
  })
);

/** GET /api/admin/colleges - Get all colleges */
router.get(
  '/colleges',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const colleges = (await collegesWithCampuses()).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    res.json({ colleges });
  })
);

/** POST /api/admin/colleges - Create a new college */
router.post(
  '/colleges',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const rawDomain = typeof req.body?.domain === 'string' ? req.body.domain.trim().toLowerCase().replace(/^@+/, '') : '';
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (!rawDomain || !rawName) throw ApiError.badRequest('Domain and Name are required');
    if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(rawDomain)) {
      throw ApiError.badRequest('Please provide a valid college domain (e.g. university.edu.in)');
    }

    // Check if domain exists
    const existing = await db.findOne(TABLES.colleges, { domain: rawDomain });
    if (existing) throw ApiError.conflict('College domain already exists');

    const college = await db.insert(TABLES.colleges, { domain: rawDomain, name: rawName });
    await logAction(req, 'college.add', rawDomain);
    res.status(201).json({ college });
  })
);

/** DELETE /api/admin/colleges/:domain - Delete a college */
router.delete(
  '/colleges/:domain',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const { domain } = req.params;
    const college = (await collegesWithCampuses()).find((c) => c.domain === domain);
    if (!college) throw ApiError.notFound('College not found');

    // The owner's own account must survive, even when it uses this college's email domain
    await db.updateMany(TABLES.users, { email: String(req.user.email).toLowerCase() }, { college_id: null });
    // Delete the students of the college and of each campus. Their posts, bids and
    // messages go with them (ON DELETE CASCADE)
    for (const { id } of [...college.campuses, college]) {
      await db.remove(TABLES.users, { college_id: id });
      await db.remove(TABLES.colleges, { id });
    }
    await logAction(req, 'college.delete', domain);
    res.json({ success: true });
  })
);

/** POST /api/admin/colleges/:id/campuses - split a college that shares one email domain. */
router.post(
  '/colleges/:id/campuses',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const { names } = z.object({ names: z.array(z.string().trim().min(2).max(60)).min(1).max(30) }).parse(req.body);
    const college = await addCampuses(req.params.id, names);
    await logAction(req, 'campus.add', college.name, names.join(', '));
    res.status(201).json({ success: true });
  })
);

/** DELETE /api/admin/campuses/:id - nobody is deleted, students choose a campus again. */
router.delete(
  '/campuses/:id',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const college = await removeCampus(req.params.id);
    await logAction(req, 'campus.remove', college.name);
    res.json({ success: true });
  })
);

/** PUT /api/admin/users/:id/campus - correct a student's campus. */
router.put(
  '/users/:id/campus',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const { campus_id } = z.object({ campus_id: z.string().uuid() }).parse(req.body);
    const user = await db.findOne(TABLES.users, { id: req.params.id });
    if (!user) throw ApiError.notFound('User not found');
    const campus = await moveToCampus(user, campus_id);
    await logAction(req, 'user.campus', user.full_name || user.email, campus.name);
    res.json({ success: true });
  })
);

/** GET /api/admin/college-requests - Get all student college access requests */
router.get(
  '/college-requests',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const requests = await getAllCollegeRequests();
    res.json({ requests });
  })
);

/** POST /api/admin/college-requests/:id/approve - Approve college request & send email notification */
router.post(
  '/college-requests/:id/approve',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const result = await approveCollegeRequest(req.params.id, req.user?.email);
    await logAction(req, 'college.approve', req.params.id);
    res.json(result);
  })
);

/** POST /api/admin/college-requests/:id/reject - Reject college request & send explanation email */
router.post(
  '/college-requests/:id/reject',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    const { reason } = req.body;
    const result = await rejectCollegeRequest(req.params.id, reason);
    await logAction(req, 'college.reject', req.params.id, reason);
    res.json(result);
  })
);

/** DELETE /api/admin/college-requests/:id - Delete a college request */
router.delete(
  '/college-requests/:id',
  requireAuth,
  requirePermission('colleges'),
  asyncHandler(async (req, res) => {
    await deleteCollegeRequest(req.params.id);
    res.json({ success: true });
  })
);

export default router;
