import { db, TABLES } from '../db/index.js';

const OWNER_COLUMNS = 'id, full_name, avatar_url, rating_average, rating_count';

/** Adds the poster's public name, photo and rating to each listing. */
export async function withOwners(listings) {
  const ids = [...new Set(listings.map((l) => l.owner_id).filter(Boolean))];
  const users = await db.findByIds(TABLES.users, ids, OWNER_COLUMNS);
  const owners = new Map(
    users.map((u) => [
      u.id,
      {
        id: u.id,
        full_name: u.full_name,
        avatar_url: u.avatar_url ?? '',
        rating_average: u.rating_average ?? 0,
        rating_count: u.rating_count ?? 0,
      },
    ])
  );
  return listings.map((l) => ({ ...l, owner: owners.get(l.owner_id) || null }));
}
