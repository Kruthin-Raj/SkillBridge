import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes.js';
import usersRoutes from '../modules/users/users.routes.js';
import quickRoutes from '../modules/listings/quick.routes.js';
import listingsRoutes from '../modules/listings/listings.routes.js';
import bidsRoutes from '../modules/bids/bids.routes.js';
import exchangesRoutes from '../modules/exchanges/exchanges.routes.js';
import teamsRoutes from '../modules/teams/teams.routes.js';
import reviewsRoutes from '../modules/reviews/reviews.routes.js';
import dashboardRoutes from '../modules/dashboard/dashboard.routes.js';
import notificationsRoutes from '../modules/notifications/notifications.routes.js';
import messagesRoutes from '../modules/messages/messages.routes.js';
import reportsRoutes from '../modules/reports/reports.routes.js';
import adminRoutes from '../modules/admin/admin.routes.js';
import supportRoutes from '../modules/support/support.routes.js';
import searchRoutes from '../modules/search/search.routes.js';
import collegesRoutes from '../modules/colleges/colleges.routes.js';
import downloadRoutes from '../modules/download/download.routes.js';
import savedRoutes from '../modules/saved/saved.routes.js';
import pushRoutes from '../modules/push/push.routes.js';
import paymentsRoutes from '../modules/payments/payments.routes.js';
import announcementsRoutes from '../modules/announcements/announcements.routes.js';

/**
 * Implementation file for index.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const router = Router();

router.use('/auth', authRoutes);
router.use('/users', usersRoutes);
// Before the others, so that "quick" is not taken for the id of a post
router.use('/listings', quickRoutes);
router.use('/listings', listingsRoutes);
router.use('/bids', bidsRoutes);
router.use('/exchanges', exchangesRoutes);
router.use('/teams', teamsRoutes);
router.use('/reviews', reviewsRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/messages', messagesRoutes);
router.use('/reports', reportsRoutes);
router.use('/admin', adminRoutes);
router.use('/support', supportRoutes);
router.use('/search', searchRoutes);
router.use('/colleges', collegesRoutes);
router.use('/download', downloadRoutes);
router.use('/saved', savedRoutes);
router.use('/announcements', announcementsRoutes);
router.use('/payments', paymentsRoutes);
router.use('/push', pushRoutes);

export default router;
