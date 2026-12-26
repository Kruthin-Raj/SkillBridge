import { useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import AdminActionModal from '../../components/AdminActionModal';
import ConfirmModal from '../../components/ConfirmModal';
import { Avatar, EmptyState, ErrorState, Field, ListSkeleton, Modal, StatusBadge } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../lib/api';
import { formatDate, formatDateTime, timeAgo } from '../../lib/format';
import { AdminHeading, DataTable, useAction, useAdminData } from './shared';

const CALLS = { warn: api.admin.warnUser, block: api.admin.blockUser, unblock: api.admin.unblockUser };
const DONE = { warn: 'Warning sent', block: 'Student blocked', unblock: 'Student unblocked' };

const COLUMNS = [
  {
    key: 'name',
    label: 'Student',
    get: (u) => u.full_name || '',
    render: (u) => (
      <Link to={`/users/${u.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
        <Avatar user={u} />
        <span className="min-w-0">
          <span className="block truncate font-semibold">{u.full_name || 'No name yet'}</span>
          <span className="block max-w-[16rem] truncate text-xs text-cw-text-3">{u.email}</span>
          {u.college_name && <span className="block max-w-[16rem] truncate text-xs text-cw-text-3">{u.college_name}</span>}
        </span>
      </Link>
    ),
  },
  { key: 'roll', label: 'Roll number', get: (u) => u.roll_number || '–' },
  { key: 'rating', label: 'Rating', get: (u) => (u.rating_count ? Number(u.rating_average) : 0), render: (u) => (u.rating_count ? <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" aria-hidden="true" />{Number(u.rating_average).toFixed(1)} ({u.rating_count})</span> : '–') },
  { key: 'warnings', label: 'Warnings', get: (u) => u.warnings_count || 0, render: (u) => <span className={u.warnings_count ? 'font-bold text-red-700' : ''}>{u.warnings_count || 0}</span> },
  { key: 'seen', label: 'Last seen', get: (u) => u.last_seen_at || '', render: (u) => (u.is_online ? <span className="inline-flex items-center gap-1.5 font-semibold"><span className="h-2 w-2 rounded-full bg-emerald-500" />Online</span> : u.last_seen_at ? timeAgo(u.last_seen_at) : 'Not yet') },
  { key: 'joined', label: 'Joined', get: (u) => u.created_at || '', render: (u) => formatDate(u.created_at) },
  { key: 'status', label: 'Status', get: (u) => (u.is_blocked ? 'Blocked' : 'Active'), render: (u) => <StatusBadge status={u.is_blocked ? 'blocked' : 'approved'}>{u.is_blocked ? 'Blocked' : 'Active'}</StatusBadge> },
];
const FILTERS = [
  {
    key: 'state', label: 'Filter students', all: 'All students',
    options: [['online', 'Online now'], ['today', 'Seen today'], ['warned', 'Warned'], ['blocked', 'Blocked']],
    match: (u, v) => ({ online: u.is_online, today: u.is_seen_today, warned: u.warnings_count > 0, blocked: u.is_blocked })[v],
  },
];
const studentText = (u) => `${u.full_name ?? ''} ${u.email} ${u.roll_number ?? ''} ${u.college_name ?? ''}`;

function CampusModal({ student, campuses, busy, onClose, onSave }) {
  const [campusId, setCampusId] = useState(campuses.some((c) => c.id === student.college_id) ? student.college_id : '');
  return (
    <Modal title={`Campus of ${student.full_name || student.email}`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave(campusId);
        }}
        className="space-y-4"
      >
        <Field label="Campus" hint="Their posts move with them.">
          <select required className="field" value={campusId} onChange={(e) => setCampusId(e.target.value)}>
            <option value="" disabled>Not chosen yet</option>
            {campuses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy || !campusId || campusId === student.college_id} className="btn-primary">Save campus</button>
        </div>
      </form>
    </Modal>
  );
}

export function Students() {
  const canMove = useAuth().staff.permissions.includes('colleges');
  const load = useCallback(async () => {
    const [{ users }, { colleges }] = await Promise.all([api.admin.getUsers(), canMove ? api.admin.getColleges() : { colleges: [] }]);
    return { users, colleges };
  }, [canMove]);
  const { data, error, refresh } = useAdminData(load, 30000);
  const campusesFor = (u) => data.colleges.find((c) => c.id === u.college_id || c.campuses.some((x) => x.id === u.college_id))?.campuses ?? [];
  const [moving, setMoving] = useState(null);
  const { run, busy } = useAction(refresh);
  const [action, setAction] = useState(null);

  return (
    <div>
      <AdminHeading title="Students">Search, warn or block students, or export the list.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton rows={6} />}
      {data && (
        <DataTable
          rows={data.users}
          columns={COLUMNS}
          filters={FILTERS}
          searchText={studentText}
          csvName="skillbridge-students.csv"
          csvExtra={[['Email', (u) => u.email], ['College', (u) => u.college_name]]}
          empty="No students yet"
          actions={(u) => (
            <>
              {campusesFor(u).length > 0 && <button type="button" onClick={() => setMoving(u)} className="btn-ghost btn-small">Campus</button>}
              {!u.is_blocked && <button type="button" onClick={() => setAction({ user: u, type: 'warn' })} className="btn-ghost btn-small">Warn</button>}
              <button type="button" onClick={() => setAction({ user: u, type: u.is_blocked ? 'unblock' : 'block' })} className={`btn-ghost btn-small ${u.is_blocked ? '' : 'text-red-700'}`}>{u.is_blocked ? 'Unblock' : 'Block'}</button>
            </>
          )}
        />
      )}
      {moving && (
        <CampusModal
          student={moving}
          campuses={campusesFor(moving)}
          busy={busy}
          onClose={() => setMoving(null)}
          onSave={async (campusId) => {
            if (await run(() => api.admin.setCampus(moving.id, campusId), 'Campus changed')) setMoving(null);
          }}
        />
      )}
      {action && (
        <AdminActionModal
          user={action.user}
          actionType={action.type}
          busy={busy}
          onClose={() => setAction(null)}
          onConfirm={async (id, payload) => {
            if (await run(() => CALLS[action.type](id, payload), DONE[action.type])) setAction(null);
          }}
        />
      )}
    </div>
  );
}

export function Reports() {
  const { data, error, refresh } = useAdminData(api.admin.getReports);
  const { run, busy } = useAction(refresh);
  const [action, setAction] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const perStudent = useMemo(() => {
    const count = {};
    (data?.reports ?? []).forEach((r) => (count[r.reported_user_id] = (count[r.reported_user_id] ?? 0) + 1));
    return count;
  }, [data]);

  return (
    <div>
      <AdminHeading title="Reports">Problems students have flagged. Dismiss a report when you are done with it.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton />}
      {data?.reports.length === 0 && <EmptyState title="No reports to review">You are all caught up.</EmptyState>}
      <ul className="space-y-4">
        {data?.reports.map((r) => (
          <li key={r.id} className="card">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-lg font-bold capitalize">{String(r.reason).replace(/_/g, ' ')}</h2>
              <span className="text-sm text-cw-text-3">{formatDateTime(r.created_at)}</span>
            </div>
            {r.description && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-cw-bg-alt p-3 text-sm">{r.description}</p>}
            <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
              <div className="min-w-0">
                <dt className="text-xs text-cw-text-3">Reported student</dt>
                <dd className="break-words font-semibold">
                  <Link to={`/users/${r.reported_user_id}`} className="hover:underline">{r.reported_name || r.reported_email || 'Student'}</Link>
                  {perStudent[r.reported_user_id] > 1 && <span className="ml-2 rounded-md bg-sun px-1.5 py-0.5 text-xs text-ink">{perStudent[r.reported_user_id]} reports</span>}
                </dd>
              </div>
              <div className="min-w-0"><dt className="text-xs text-cw-text-3">Reported by</dt><dd className="break-words font-semibold">{r.reporter_name || r.reporter_email || 'Student'}</dd></div>
              {r.listing_id && <div className="min-w-0"><dt className="text-xs text-cw-text-3">Post</dt><dd className="break-words font-semibold"><Link to={`/listings/${r.listing_id}`} className="text-cw-accent hover:underline">{r.listing_title || 'Open post'}</Link></dd></div>}
            </dl>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-cw-border pt-4">
              <button type="button" disabled={busy} onClick={() => run(() => api.admin.deleteReport(r.id), 'Report dismissed')} className="btn-ghost">Dismiss</button>
              <button type="button" onClick={() => setAction({ report: r, type: 'warn' })} className="btn-ghost">Warn student</button>
              <button type="button" onClick={() => setAction({ report: r, type: 'block' })} className="btn-ghost text-red-700">Block student</button>
              {r.listing_id && <button type="button" onClick={() => setConfirm(r)} className="btn-ghost text-red-700">Remove post</button>}
            </div>
          </li>
        ))}
      </ul>

      {action && (
        <AdminActionModal
          user={{ id: action.report.reported_user_id, full_name: action.report.reported_name, email: action.report.reported_email }}
          actionType={action.type}
          busy={busy}
          onClose={() => setAction(null)}
          onConfirm={async (id, payload) => {
            if (await run(() => CALLS[action.type](id, payload), DONE[action.type])) setAction(null);
          }}
        />
      )}
      {confirm && (
        <ConfirmModal
          title="Remove this post?"
          message={`“${confirm.listing_title || 'This post'}” and its bids and messages will be deleted for good. The report will be closed.`}
          confirmText="Remove post"
          isDestructive
          onClose={() => setConfirm(null)}
          onConfirm={() =>
            run(async () => {
              await api.admin.deleteListing(confirm.listing_id);
              // The database may already have removed the report along with its post
              await api.admin.deleteReport(confirm.id).catch(() => {});
            }, 'Post removed')
          }
        />
      )}
    </div>
  );
}
