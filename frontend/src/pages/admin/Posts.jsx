import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { ErrorState, ListSkeleton, MODES, ModeBadge, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatINR } from '../../lib/format';
import { AdminHeading, DataTable, useAction, useAdminData } from './shared';

const COLUMNS = [
  { key: 'title', label: 'Post', get: (l) => l.title, render: (l) => <Link to={`/listings/${l.id}`} className="block max-w-sm font-semibold hover:underline lg:truncate">{l.title}</Link> },
  { key: 'mode', label: 'Type', get: (l) => MODES[l.mode]?.label, render: (l) => <ModeBadge mode={l.mode} /> },
  { key: 'owner', label: 'Posted by', get: (l) => l.owner?.full_name || 'Student', render: (l) => <Link to={`/users/${l.owner_id}`} className="hover:underline">{l.owner?.full_name || 'Student'}</Link> },
  { key: 'budget', label: 'Budget', get: (l) => l.budget ?? 0, render: (l) => (l.budget ? <span className="tabular-nums">{formatINR(l.budget)}</span> : '–') },
  { key: 'status', label: 'Status', get: (l) => l.status, render: (l) => <StatusBadge status={l.status} /> },
  { key: 'date', label: 'Posted', get: (l) => l.created_at, render: (l) => formatDate(l.created_at) },
];
const FILTERS = [
  { key: 'mode', label: 'Type of post', all: 'All types', options: Object.entries(MODES).map(([k, m]) => [k, m.label]), match: (l, v) => l.mode === v },
  { key: 'status', label: 'Status', all: 'Any status', options: [['open', 'Open'], ['in_progress', 'In progress'], ['completed', 'Completed'], ['closed', 'Closed']], match: (l, v) => l.status === v },
];
const postText = (l) => `${l.title} ${l.owner?.full_name ?? ''} ${(l.tags ?? []).join(' ')}`;

export default function Posts() {
  const { data, error, refresh } = useAdminData(api.admin.getListings);
  const { run } = useAction(refresh);
  const [removing, setRemoving] = useState(null);
  return (
    <div>
      <AdminHeading title="Posts">Every task, swap and team, whatever its status.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton rows={6} />}
      {data && (
        <DataTable
          rows={data.listings}
          columns={COLUMNS}
          filters={FILTERS}
          searchText={postText}
          csvName="skillbridge-posts.csv"
          empty="No posts yet"
          actions={(l) => <button type="button" onClick={() => setRemoving(l)} className="btn-ghost btn-small text-red-700"><Trash2 className="h-4 w-4" /> Remove</button>}
        />
      )}
      {removing && (
        <ConfirmModal
          title="Remove this post?"
          message={`“${removing.title}” and its bids and messages will be deleted for good.`}
          confirmText="Remove post"
          isDestructive
          onClose={() => setRemoving(null)}
          onConfirm={() => run(() => api.admin.deleteListing(removing.id), 'Post removed')}
        />
      )}
    </div>
  );
}
