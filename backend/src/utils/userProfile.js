import { z } from 'zod';
import { db } from '../db/index.js';

const TABLE = 'user_profiles';

/** Only web links, so a profile can never carry a `javascript:` address. */
const webUrl = z
  .string()
  .trim()
  .max(300)
  .url('Enter a full link, starting with https://')
  .refine((v) => /^https?:\/\//i.test(v), 'Links must start with http:// or https://');

export const MUTABLE_TYPES = [
  'message', 'post_alert', 'quick_task', 'quick_update', 'new_bid', 'bid_accepted', 'bid_rejected', 'exchange_proposal', 'team_application',
  'team_accepted', 'team_removed', 'listing_completed', 'announcement',
];

/** Colours for the top of a profile, and words to watch new posts for. Both belong to the pass. */
export const COVERS = ['violet', 'orange', 'blue', 'rose', 'ink', 'sun'];
export const PREMIUM_DETAILS = ['cover', 'alert_words'];

export const detailsSchema = z
  .object({
    headline: z.string().trim().max(90),
    department: z.string().trim().max(60),
    study_year: z.string().trim().max(20),
    links: z.array(z.object({ label: z.string().trim().min(1).max(30), url: webUrl })).max(5),
    portfolio: z
      .array(
        z.object({
          title: z.string().trim().min(2).max(80),
          description: z.string().trim().max(300).default(''),
          url: z.union([z.literal(''), webUrl]).default(''),
        })
      )
      .max(8),
    cover: z.enum(['', ...COVERS]),
    alert_words: z.array(z.string().trim().min(2).max(30)).max(10),
    show_in_search: z.boolean(),
    show_department: z.boolean(),
    muted_types: z.array(z.enum(MUTABLE_TYPES)).max(MUTABLE_TYPES.length),
  })
  .partial();

const DEFAULTS = {
  headline: '',
  department: '',
  study_year: '',
  links: [],
  portfolio: [],
  show_in_search: true,
  show_department: true,
  muted_types: [],
};
const PREMIUM_DEFAULTS = { cover: '', alert_words: [] };

const pick = (row) =>
  Object.fromEntries(Object.entries({ ...DEFAULTS, ...PREMIUM_DEFAULTS }).map(([key, fallback]) => [key, row?.[key] ?? fallback]));

export async function getDetails(userId) {
  return pick(await db.findOne(TABLE, { user_id: userId }));
}

export async function saveDetails(userId, patch) {
  const existing = await db.findOne(TABLE, { user_id: userId });
  const row = existing
    ? await db.update(TABLE, { user_id: userId }, patch)
    : await db.insert(TABLE, { ...DEFAULTS, ...patch, user_id: userId });
  return pick(row);
}

/** What other people may see. Privacy choices and muted types stay private. */
export function toPublicDetails(details, premium = false) {
  const { headline, department, study_year, links, portfolio, show_department } = details;
  return {
    headline,
    links,
    portfolio,
    cover: premium ? details.cover : '',
    department: show_department ? department : '',
    study_year: show_department ? study_year : '',
  };
}

export async function getHiddenUserIds() {
  const rows = await db.findMany(TABLE, { show_in_search: false }, { limit: 1000, columns: 'user_id' });
  return new Set(rows.map((r) => r.user_id));
}
