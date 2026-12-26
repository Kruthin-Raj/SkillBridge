import { useState } from 'react';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState, ErrorState, Field, ListSkeleton, Modal, StatusBadge, Switch } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { AdminHeading, useAction, useAdminData } from './shared';

const TONES = { info: 'News', event: 'Event', alert: 'Important' };
const BLANK = { title: '', body: '', link_url: '', tone: 'info', starts_at: '', ends_at: '', is_active: true };

/** A saved time in the form that a date-and-time field needs. */
const toInput = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const toIso = (value) => (value ? new Date(value).toISOString() : null);

function stateOf(a) {
  if (!a.is_active) return ['closed', 'Off'];
  if (a.ends_at && new Date(a.ends_at) <= new Date()) return ['closed', 'Ended'];
  if (a.starts_at && new Date(a.starts_at) > new Date()) return ['pending', 'Scheduled'];
  return ['open', 'Live'];
}

function Editor({ item, busy, onSave, onClose }) {
  const [form, setForm] = useState({ ...BLANK, ...item, link_url: item.link_url ?? '', starts_at: toInput(item.starts_at), ends_at: toInput(item.ends_at) });
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const submit = (event) => {
    event.preventDefault();
    const { title, body, link_url, tone, is_active } = form;
    onSave({ title: title.trim(), body: body.trim(), link_url: link_url.trim(), tone, is_active, starts_at: toIso(form.starts_at), ends_at: toIso(form.ends_at) });
  };
  return (
    <Modal wide title={item.id ? 'Edit announcement' : 'New announcement'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Title"><input required minLength={3} maxLength={90} value={form.title} onChange={set('title')} className="field" /></Field>
        <Field label="Details (optional)"><textarea rows={3} maxLength={400} value={form.body} onChange={set('body')} className="field" /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type"><select value={form.tone} onChange={set('tone')} className="field">{Object.entries(TONES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Link (optional)" hint="A page such as /browse, or a full https:// address"><input value={form.link_url} onChange={set('link_url')} pattern="(/|https?://).*" title="Start with / or https://" className="field" /></Field>
          <Field label="Show from (optional)"><input type="datetime-local" value={form.starts_at} onChange={set('starts_at')} className="field" /></Field>
          <Field label="Hide after (optional)"><input type="datetime-local" min={form.starts_at || undefined} value={form.ends_at} onChange={set('ends_at')} className="field" /></Field>
        </div>
        <Switch label="Active" hint="Turn off to hide it without deleting it" checked={form.is_active} onChange={(v) => setForm((f) => ({ ...f, is_active: v }))} />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function Announcements() {
  const { data, error, refresh } = useAdminData(api.announcements.all);
  const { run, busy } = useAction(refresh);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const save = async (payload) => {
    const call = editing.id ? () => api.announcements.update(editing.id, payload) : () => api.announcements.create(payload);
    if (await run(call, editing.id ? 'Announcement saved' : 'Announcement created')) setEditing(null);
  };

  return (
    <div>
      <AdminHeading title="Announcements" action={<button type="button" onClick={() => setEditing(BLANK)} className="btn-primary"><Plus className="h-4 w-4" /> New announcement</button>}>
        Live ones show in the bar at the top of the site and in students’ notifications.
      </AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton />}
      {data?.announcements.length === 0 && <EmptyState icon={Megaphone} title="No announcements yet">Tell students about a fest, a hackathon or a change to SkillBridge.</EmptyState>}
      <ul className="space-y-3">
        {data?.announcements.map((a) => {
          const [status, label] = stateOf(a);
          return (
            <li key={a.id} className="card flex flex-wrap items-start gap-3 !p-4">
              <div className="min-w-0 flex-1 basis-60">
                <div className="flex items-center gap-2"><StatusBadge status={status}>{label}</StatusBadge><span className="text-xs text-cw-text-3">{TONES[a.tone]}</span></div>
                <h2 className="mt-1.5 break-words font-bold">{a.title}</h2>
                {a.body && <p className="break-words text-sm text-cw-text-2">{a.body}</p>}
                {(a.starts_at || a.ends_at) && <p className="mt-1 text-xs text-cw-text-3">{[a.starts_at && `From ${formatDateTime(a.starts_at)}`, a.ends_at && `Until ${formatDateTime(a.ends_at)}`].filter(Boolean).join(' · ')}</p>}
              </div>
              <div className="flex gap-1">
                <button type="button" onClick={() => setEditing(a)} aria-label={`Edit ${a.title}`} className="icon-btn"><Pencil className="h-4 w-4" /></button>
                <button type="button" onClick={() => setDeleting(a)} aria-label={`Delete ${a.title}`} className="icon-btn text-red-700"><Trash2 className="h-4 w-4" /></button>
              </div>
            </li>
          );
        })}
      </ul>
      {editing && <Editor item={editing} busy={busy} onSave={save} onClose={() => setEditing(null)} />}
      {deleting && <ConfirmModal title="Delete this announcement?" message={`“${deleting.title}” will be removed for everyone.`} confirmText="Delete" isDestructive onClose={() => setDeleting(null)} onConfirm={() => run(() => api.announcements.remove(deleting.id), 'Announcement deleted')} />}
    </div>
  );
}
