import { Link, useNavigate } from 'react-router-dom';
import { Clock, MessageSquareText, Zap } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { triggerAppRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { deadlineInfo, formatINR, isBoosted } from '../lib/format';
import { Avatar, BoostBadge } from './ui';

/** Takes a quick task and opens it, so the two students can talk at once. */
export function PickButton({ listing, onFailed, className = '' }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    setBusy(true);
    try {
      await api.quick.pick(listing.id);
      toast('It’s yours. Say hello in the chat.');
      triggerAppRefresh();
      navigate(`/listings/${listing.id}`);
    } catch (err) {
      toast(err.message, 'error');
      onFailed?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={pick} disabled={busy} className={`btn-sun ${className}`}>
      <Zap className="h-4 w-4" aria-hidden="true" /> {busy ? 'Picking…' : 'Pick this task'}
    </button>
  );
}

/** One quick task on the board. */
export default function QuickCard({ listing, onChanged }) {
  const { user } = useAuth();
  const mine = listing.owner_id === user?.id;
  const picked = listing.status === 'in_progress';
  const myPick = picked && listing.picked_by?.id === user?.id;
  const deadline = deadlineInfo(listing.deadline);
  const urgent = !picked && isBoosted(listing);
  const open = <Link to={`/listings/${listing.id}`} className="btn-primary w-full"><MessageSquareText className="h-4 w-4" aria-hidden="true" /> Open chat</Link>;

  return (
    <article className={`card flex h-full flex-col !p-4 ${picked && !mine && !myPick ? 'bg-cw-bg-alt' : ''} ${urgent ? '!border-2 !border-red-700' : ''}`}>
      {urgent && <p className="mb-2"><BoostBadge urgent /></p>}
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 break-words text-lg font-bold leading-snug"><Link to={`/listings/${listing.id}`} className="hover:underline">{listing.title}</Link></h3>
        <span className="shrink-0 font-display text-2xl font-extrabold tabular-nums">{formatINR(listing.budget)}</span>
      </div>
      {listing.description && <p className="mt-1 line-clamp-3 break-words text-sm text-cw-text-2">{listing.description}</p>}
      <p className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className={`flex items-center gap-1 font-bold ${deadline.minutes <= 15 ? 'text-red-700' : ''}`}><Clock className="h-4 w-4" aria-hidden="true" /> {deadline.ended ? 'Time is up' : deadline.label}</span>
        <span className="min-w-0 truncate text-cw-text-3">{mine ? 'Your task' : `for ${listing.owner?.full_name || 'a student'}`}</span>
      </p>
      <div className="mt-auto pt-4">
        {picked && (
          <p className="mb-3 flex items-center gap-2 text-sm font-bold">
            <Avatar user={listing.picked_by} className="!h-7 !w-7 !text-[10px]" />
            <span className="min-w-0 truncate">{myPick ? 'You picked this' : `Picked by ${listing.picked_by?.full_name || 'a student'}`}</span>
          </p>
        )}
        {picked && (mine || myPick) && open}
        {!picked && !mine && <PickButton listing={listing} onFailed={onChanged} className="w-full" />}
        {!picked && mine && <Link to={`/listings/${listing.id}`} className="btn-ghost w-full">Waiting for someone</Link>}
      </div>
    </article>
  );
}
