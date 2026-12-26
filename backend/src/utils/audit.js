import { db } from '../db/index.js';

/** Records what a member of staff did. A failed write never blocks the action itself. */
export async function logAction(req, action, target = '', detail = '') {
  try {
    await db.insert('audit_logs', {
      actor_id: req.user.id,
      actor_email: req.user.email,
      action,
      target: String(target).slice(0, 200),
      detail: String(detail).slice(0, 500),
    });
  } catch (err) {
    console.error('[audit]', err.message);
  }
}
