import { isAdminEmail, getStaffAccess } from '../middleware/requireAdmin.js';
import { db, TABLES } from '../db/index.js';
import { ApiError } from './ApiError.js';

/**
 * Who can see whom.
 *
 * Posts and students carry a `college_id`, and people only see their own college.
 * Some colleges share one email domain between cities, for example `vit.ac.in`.
 * Those can be split into campuses. A campus is a row in `colleges` whose domain
 * is `<college domain>/<campus>`, so it has its own id and every college filter
 * separates campuses without extra work. No email address can contain that `/`,
 * so signing up always finds the college itself, never a campus.
 */
const SEPARATOR = '/';

export const isCampus = (college) => college.domain.includes(SEPARATOR);
const parentDomain = (college) => college.domain.split(SEPARATOR)[0];

const slug = (name) =>
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

const allColleges = () => db.findMany(TABLES.colleges, {}, { orderBy: 'name', ascending: true, limit: 1000 });

/** Every college, each with its `campuses`. */
export async function collegesWithCampuses() {
  const rows = await allColleges();
  return rows
    .filter((c) => !isCampus(c))
    .map((c) => ({ ...c, campuses: rows.filter((r) => isCampus(r) && parentDomain(r) === c.domain) }));
}

/** Names for a list of students: Map of college id to "College" or "College, Campus". */
export async function collegeNames() {
  const names = new Map();
  for (const college of await collegesWithCampuses()) {
    names.set(college.id, college.name);
    for (const campus of college.campuses) names.set(campus.id, `${college.name}, ${campus.name}`);
  }
  return names;
}

/** The student's college for their own screens. `campuses` is filled only while they still have to choose. */
export async function describeCollege(collegeId) {
  if (!collegeId) return null;
  const colleges = await collegesWithCampuses();
  const college = colleges.find((c) => c.id === collegeId || c.campuses.some((x) => x.id === collegeId));
  if (!college) return null;
  const campus = college.campuses.find((c) => c.id === collegeId);
  const mustChoose = !campus && college.campuses.length > 0;
  return {
    name: college.name,
    campus: campus?.name ?? '',
    must_choose_campus: mustChoose,
    campuses: mustChoose ? college.campuses.map(({ id, name }) => ({ id, name })) : [],
  };
}

/** Moves a student, with their posts, to another campus of the same college. */
export async function moveToCampus(user, campusId) {
  const college = (await collegesWithCampuses()).find(
    (c) => c.id === user.college_id || c.campuses.some((x) => x.id === user.college_id)
  );
  const campus = college?.campuses.find((c) => c.id === campusId);
  if (!campus) throw ApiError.badRequest('Choose a campus of your own college');
  await db.update(TABLES.users, { id: user.id }, { college_id: campus.id });
  await db.updateMany(TABLES.listings, { owner_id: user.id }, { college_id: campus.id });
  await db.updateMany('push_devices', { user_id: user.id }, { college_id: campus.id });
  return campus;
}

/** Splits a college into campuses, or adds more. Students choose theirs the next time they open the site. */
export async function addCampuses(collegeId, names) {
  const college = (await collegesWithCampuses()).find((c) => c.id === collegeId);
  if (!college) throw ApiError.notFound('College not found');
  const taken = new Set(college.campuses.map((c) => c.domain));
  const rows = [];
  for (const name of names) {
    const domain = `${college.domain}${SEPARATOR}${slug(name)}`;
    if (!slug(name)) throw ApiError.badRequest('Use letters or numbers in campus names');
    if (taken.has(domain)) throw ApiError.conflict(`${name} is already on the list`);
    taken.add(domain);
    rows.push({ domain, name });
  }
  if (taken.size < 2) throw ApiError.badRequest('Add at least two campuses, or students would have nothing to choose from');
  for (const row of rows) await db.insert(TABLES.colleges, row);
  return college;
}

/**
 * Removes a campus. Its students and posts go back to the college, and the students choose again.
 * With fewer than two campuses left there is nothing to separate, so the last one goes too.
 */
export async function removeCampus(campusId) {
  const college = (await collegesWithCampuses()).find((c) => c.campuses.some((x) => x.id === campusId));
  if (!college) throw ApiError.notFound('Campus not found');
  const removing = college.campuses.length <= 2 ? college.campuses : college.campuses.filter((c) => c.id === campusId);
  for (const campus of removing) {
    // Move people first: deleting a college row deletes the posts that point to it
    await db.updateMany(TABLES.users, { college_id: campus.id }, { college_id: college.id });
    await db.updateMany(TABLES.listings, { college_id: campus.id }, { college_id: college.id });
    await db.updateMany('push_devices', { college_id: campus.id }, { college_id: college.id });
    await db.remove(TABLES.colleges, { id: campus.id });
  }
  return college;
}

/** True for the student's own college or campus. Nobody shares one until they have chosen their campus. */
async function sameCollege(user, row) {
  if (!user.college_id || user.college_id !== row.college_id) return false;
  return !(await describeCollege(user.college_id))?.must_choose_campus;
}

/** The college filter for a list of posts or students. The owner of the site sees all of them. */
export async function collegeFilter(user) {
  if (isAdminEmail(user.email)) return {};
  // Without a college there is nothing to show, and `null` must never mean "everything"
  const college = await describeCollege(user.college_id);
  if (!college) throw ApiError.forbidden('Your account is not linked to a college. Please contact support.');
  if (college.must_choose_campus) throw ApiError.forbidden('Choose your campus first to see its posts and students');
  return { college_id: user.college_id };
}

/** Throws unless this person may open the post. Work that already started stays open to both sides. */
export async function assertCanSeeListing(user, listing) {
  if (listing.owner_id === user.id || (await sameCollege(user, listing))) return;
  if ((await getStaffAccess(user)).permissions.includes('listings')) return;
  const involved = await Promise.all([
    db.findOne(TABLES.bids, { listing_id: listing.id, bidder_id: user.id }),
    db.findOne(TABLES.exchanges, { listing_id: listing.id, proposer_id: user.id }),
    db.findOne('team_applications', { listing_id: listing.id, applicant_id: user.id }),
  ]);
  if (!involved.some(Boolean)) throw ApiError.forbidden('This post belongs to another college or campus');
}

/** Throws unless this person may bid on, apply to or propose a swap for the post. */
export async function assertCanJoin(user, listing) {
  if (!(await sameCollege(user, listing))) throw ApiError.forbidden('This post belongs to another college or campus');
}

export async function assertCanSeeUser(viewer, user) {
  if (viewer.id === user.id || (await sameCollege(viewer, user))) return;
  if ((await getStaffAccess(viewer)).permissions.includes('users')) return;
  throw ApiError.forbidden('This student belongs to another college or campus');
}
