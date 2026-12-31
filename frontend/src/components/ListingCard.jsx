import { Link } from 'react-router-dom';
import { ArrowRight, Clock, Star } from 'lucide-react';
import { CATEGORIES, categoriesOf } from '../lib/categories';
import { postPath } from '../lib/demoPosts';
import { deadlineInfo, formatINR, isBoosted, timeAgo } from '../lib/format';
import SaveButton from './SaveButton';
import { Avatar, BoostBadge, MODES, ModeBadge, QuickBadge, Skeleton, StatusBadge } from './ui';

function Headline({ listing }) {
  if (listing.mode === 'freelance') {
    return <span className="font-display text-xl font-extrabold tabular-nums">{formatINR(listing.budget)}</span>;
  }
  if (listing.mode === 'team') {
    return (
      <span className="text-sm font-bold text-team">
        {listing.people_required} {listing.people_required === 1 ? 'person' : 'people'} needed
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-exchange">
      <span className="truncate">{listing.skill_offered}</span>
      <ArrowRight className="h-3.5 w-3.5 shrink-0" aria-label="for" />
      <span className="truncate">{listing.skill_wanted}</span>
    </span>
  );
}

/** One post in a grid. The whole card opens the post; saving it does not. */
export default function ListingCard({ listing, note = listing.demo ? 'Example' : '' }) {
  const deadline = deadlineInfo(listing.deadline);
  const category = CATEGORIES.find((c) => c.key === categoriesOf(listing)[0]);
  const Icon = category?.icon ?? MODES[listing.mode]?.icon;
  const closed = listing.status !== 'open' || deadline?.ended;

  return (
    <article className={`card card-link group relative flex h-full flex-col overflow-hidden !p-0 ${closed ? 'opacity-80' : ''}`}>
      {listing.image_url ? (
        <img src={listing.image_url} alt="" loading="lazy" className="h-36 w-full border-b border-cw-border object-cover" />
      ) : (
        <div className={`h-1.5 ${MODES[listing.mode]?.fill}`} />
      )}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {listing.is_quick ? <QuickBadge /> : <ModeBadge mode={listing.mode} />}
            {listing.status === 'open' && isBoosted(listing) && <BoostBadge urgent={listing.is_quick} />}
            {listing.status !== 'open' && <StatusBadge status={listing.status} />}
            {note && <span className="rounded-md bg-sun px-2 py-0.5 text-xs font-bold text-ink">{note}</span>}
          </div>
          {!listing.demo && <SaveButton listingId={listing.id} className="relative z-10 -mr-1 -mt-1 !h-9 !w-9" />}
        </div>

        <h3 className="mt-2 text-base font-bold leading-snug">
          <Link to={postPath(listing)} className="after:absolute after:inset-0 group-hover:text-cw-accent">
            {listing.title}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm text-cw-text-2">{listing.description}</p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {(listing.tags ?? []).slice(0, 3).map((tag, i) => (
            <span key={`${tag}${i}`} className="chip">
              {i === 0 && Icon && <Icon className="h-3 w-3" aria-hidden="true" />}
              {tag}
            </span>
          ))}
        </div>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <Headline listing={listing} />
          {deadline && (
            <span className={`flex shrink-0 items-center gap-1 text-xs font-semibold ${deadline.urgent ? 'text-red-700' : 'text-cw-text-3'}`}>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {deadline.label}
            </span>
          )}
        </div>

        {listing.owner && (
          <div className="mt-3 flex items-center gap-2 border-t border-cw-border pt-3 text-xs text-cw-text-3">
            <Avatar user={listing.owner} className="!h-6 !w-6 !text-[10px]" />
            <span className="min-w-0 truncate font-semibold text-cw-text-2">{listing.owner.full_name || 'Student'}</span>
            {listing.owner.rating_count > 0 && (
              <span className="flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-amber-400 text-amber-500" aria-label="Rating" />
                {Number(listing.owner.rating_average).toFixed(1)}
              </span>
            )}
            <span className="ml-auto shrink-0">{timeAgo(listing.created_at)}</span>
          </div>
        )}
      </div>
    </article>
  );
}

export function ListingGrid({ children }) {
  return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{children}</div>;
}

export function ListingGridSkeleton({ count = 6 }) {
  return (
    <div role="status" aria-label="Loading posts">
      <ListingGrid>
        {Array.from({ length: count }, (_, i) => <Skeleton key={i} className="h-60 rounded-xl" />)}
      </ListingGrid>
    </div>
  );
}
