import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState, ErrorState, Field, ListSkeleton } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatDateTime } from '../../lib/format';
import { AdminHeading, DataTable, useAction, useAdminData } from './shared';

const ROLES = {
  moderator: ['Moderator', 'Students, reports and posts'],
  support: ['Support', 'Support tickets'],
  editor: ['Editor', 'Announcements'],
};

export function Staff() {
  const { data, error, refresh } = useAdminData(api.admin.getStaff);
  const { run, busy } = useAction(refresh);
  const [form, setForm] = useState({ email: '', role: 'moderator' });
  const [removing, setRemoving] = useState(null);
  const add = async (event) => {
    event.preventDefault();
    if (await run(() => api.admin.setStaff(form.email.trim(), form.role), 'Staff updated')) setForm({ ...form, email: '' });
  };

  return (
    <div>
      <AdminHeading title="Staff">Let trusted students help you. Each role only opens its own part of this panel.</AdminHeading>
      <form onSubmit={add} className="card flex flex-wrap items-end gap-3">
        <Field label="Student’s email" className="min-w-[14rem] flex-1"><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="field" /></Field>
        <Field label="Role" className="min-w-[14rem] flex-1"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className="field">{Object.entries(ROLES).map(([k, [name, text]]) => <option key={k} value={k}>{name}: {text}</option>)}</select></Field>
        <button type="submit" disabled={busy} className="btn-primary"><UserPlus className="h-4 w-4" /> Add</button>
      </form>
      <div className="mt-5 space-y-3">
        {error && <ErrorState message={error} onRetry={refresh} />}
        {!data && !error && <ListSkeleton />}
        {data?.staff.length === 0 && <EmptyState title="No staff yet">Only you can open the admin panel at the moment.</EmptyState>}
        {data?.staff.map((s) => (
          <div key={s.user_id} className="card flex flex-wrap items-center gap-3 !p-4">
            <div className="min-w-0 flex-1 basis-52">
              <p className="truncate font-bold">{s.full_name || s.email}</p>
              <p className="truncate text-sm text-cw-text-3">{s.email} · since {formatDate(s.created_at)}</p>
            </div>
            <select aria-label={`Role of ${s.full_name || s.email}`} value={s.role} disabled={busy} onChange={(e) => run(() => api.admin.setStaff(s.email, e.target.value), 'Role changed')} className="field w-auto">{Object.entries(ROLES).map(([k, [name]]) => <option key={k} value={k}>{name}</option>)}</select>
            <button type="button" onClick={() => setRemoving(s)} className="btn-ghost text-red-700">Remove</button>
          </div>
        ))}
      </div>
      {removing && <ConfirmModal title="Remove from staff?" message={`${removing.full_name || removing.email} keeps their student account but can no longer open the admin panel.`} confirmText="Remove" isDestructive onClose={() => setRemoving(null)} onConfirm={() => run(() => api.admin.removeStaff(removing.user_id), 'Removed from staff')} />}
    </div>
  );
}

const ACTIONS = {
  'user.warn': 'Warned a student', 'user.block': 'Blocked a student', 'user.unblock': 'Unblocked a student',
  'report.dismiss': 'Dismissed a report', 'listing.remove': 'Removed a post',
  'college.add': 'Added a college', 'college.delete': 'Deleted a college', 'college.approve': 'Approved a college request', 'college.reject': 'Declined a college request',
  'announcement.create': 'Created an announcement', 'announcement.update': 'Edited an announcement', 'announcement.delete': 'Deleted an announcement',
  'staff.set': 'Set a staff role', 'staff.remove': 'Removed a staff member',
};
const actionText = (a) => ACTIONS[a.action] ?? a.action;
const LOG_COLUMNS = [
  { key: 'action', label: 'Action', get: actionText, render: (a) => <span className="font-semibold">{actionText(a)}</span> },
  { key: 'target', label: 'About', get: (a) => a.target ?? '', render: (a) => <span className="break-all">{a.target || '–'}</span> },
  { key: 'detail', label: 'Note', get: (a) => a.detail ?? '', render: (a) => a.detail || '–' },
  { key: 'actor', label: 'By', get: (a) => a.actor_email ?? '', render: (a) => <span className="break-all">{a.actor_email}</span> },
  { key: 'date', label: 'When', get: (a) => a.created_at, render: (a) => <span className="whitespace-nowrap">{formatDateTime(a.created_at)}</span> },
];
const logText = (a) => `${actionText(a)} ${a.target ?? ''} ${a.detail ?? ''} ${a.actor_email ?? ''}`;

export function Activity() {
  const { data, error, refresh } = useAdminData(api.admin.getActivity);
  return (
    <div>
      <AdminHeading title="Activity">The last 200 changes made by you and your staff.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton />}
      {data && <DataTable rows={data.activity} columns={LOG_COLUMNS} searchText={logText} csvName="skillbridge-activity.csv" empty="Nothing recorded yet" />}
    </div>
  );
}
