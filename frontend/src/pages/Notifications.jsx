import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell, CircleCheck, CircleCheckBig, CircleX, HandCoins, LockOpen, Megaphone, Repeat2, Search, Settings, TriangleAlert, UserMinus, UserPlus, Users, Zap,
} from 'lucide-react';
import ImageModal from '../components/ImageModal';
import { EmptyState, ErrorState, ListSkeleton, PageHeading } from '../components/ui';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';

/**
 * React page component for Notifications view.
 * @author = kruthinraj
 * @date = 2026-08-27
 */

const TYPES = {
  quick_task: [Zap, 'bg-sun text-ink'],
  quick_update: [Zap, 'bg-freelance text-white'],
  new_bid: [HandCoins, 'bg-freelance text-white'],
  bid_accepted: [CircleCheck, 'bg-freelance text-white'],
  bid_rejected: [CircleX, 'bg-cw-bg-alt text-cw-text-2'],
  exchange_proposal: [Repeat2, 'bg-exchange text-white'],
  team_application: [Users, 'bg-team text-white'],
  team_accepted: [UserPlus, 'bg-team text-white'],
  team_removed: [UserMinus, 'bg-cw-bg-alt text-cw-text-2'],
  listing_completed: [CircleCheckBig, 'bg-freelance text-white'],
  post_alert: [Search, 'bg-exchange text-white'],
  announcement: [Megaphone, 'bg-sun text-ink'],
  admin_warning: [TriangleAlert, 'bg-red-700 text-white'],
  admin_unblock: [LockOpen, 'bg-freelance text-white'],
};

export default function Notifications() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [image, setImage] = useState(null);

  const load = useCallback(async () => {
    try {
      const { notifications, unread_count: unread } = await api.notifications.list();
      // Opening the page marks everything as read. What was new stays highlighted until you leave
      setItems((old) => {
        const wasNew = new Set((old ?? []).filter((n) => !n.read).map((n) => n.id));
        return notifications.map((n) => (wasNew.has(n.id) ? { ...n, read: false } : n));
      });
      setError('');
      if (unread > 0) await api.notifications.markRead();
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs: 20000 });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeading title="Notifications" action={<Link to="/profile?tab=notifications" className="btn-ghost"><Settings className="h-4 w-4" /> Choose what you get</Link>}>
        Bids, swaps, teams and messages from SkillBridge.
      </PageHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={load} /></div>}
      {!items && !error && <ListSkeleton className="h-20" />}
      {items?.length === 0 && <EmptyState icon={Bell} title="Nothing yet">You will hear from us when someone bids on your post or accepts your offer.</EmptyState>}
      {items?.length > 0 && (
        <ul className="card divide-y divide-cw-border overflow-hidden !p-0">
          {items.map((n) => {
            const [Icon, look] = TYPES[n.type] ?? [Bell, 'bg-cw-bg-alt'];
            const to = n.listing_id ? `/listings/${n.listing_id}` : n.link_url;
            return (
              <li key={n.id} className={`flex gap-3 p-4 ${n.read ? '' : 'bg-cw-accent/10'}`}>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${look}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-semibold">
                    {!n.read && <span className="sr-only">New: </span>}
                    {n.message}
                  </p>
                  <p className="mt-0.5 text-xs text-cw-text-3">{timeAgo(n.created_at)}</p>
                  {n.image_url && (
                    <button type="button" onClick={() => setImage(n.image_url)} className="mt-2 block">
                      <img src={n.image_url} alt="Attachment, press to enlarge" className="max-h-36 rounded-lg border border-cw-border" />
                    </button>
                  )}
                </div>
                {to && (to.startsWith('/') ? (
                  <Link to={to} className="btn-ghost shrink-0 self-center">Open</Link>
                ) : (
                  <a href={to} target="_blank" rel="noopener noreferrer" className="btn-ghost shrink-0 self-center">Open</a>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {image && <ImageModal src={image} alt="Attachment" onClose={() => setImage(null)} />}
    </div>
  );
}
