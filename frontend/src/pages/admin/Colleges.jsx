import { useCallback, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState, ErrorState, Field, ListSkeleton, Modal, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate } from '../../lib/format';
import { AdminHeading, useAction, useAdminData } from './shared';

const REASON = 'Thank you for your interest in SkillBridge. We cannot verify this college domain at the moment. We will keep your request on file.';

function DeleteCollege({ college, busy, onClose, onConfirm }) {
  const [typed, setTyped] = useState('');
  return (
    <Modal title={`Delete ${college.name}?`} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
        className="space-y-4"
      >
        <p className="text-sm text-cw-text-2">This also deletes <strong className="text-cw-text-1">every student account from this college</strong>, with their posts, bids and messages. It cannot be undone.</p>
        <Field label={`Type ${college.domain} to confirm`}><input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoCapitalize="none" className="field" /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-ghost">Cancel</button>
          <button type="submit" disabled={busy || typed.trim() !== college.domain} className="btn-danger">Delete college and students</button>
        </div>
      </form>
    </Modal>
  );
}

/** Splits a college whose campuses share one email domain. */
function Campuses({ college, busy, onAdd, onRemove }) {
  const [names, setNames] = useState(null);
  const split = college.campuses.length > 0;
  const list = (names ?? '').split(',').map((n) => n.trim()).filter(Boolean);
  const submit = async (event) => {
    event.preventDefault();
    if (await onAdd(list)) setNames(null);
  };
  return (
    <div className="mt-3 border-t border-cw-border pt-3">
      {split && (
        <ul className="mb-2 flex flex-wrap gap-1.5" aria-label={`Campuses of ${college.name}`}>
          {college.campuses.map((c) => (
            <li key={c.id} className="chip !py-0 !pr-0">
              {c.name}
              <button type="button" disabled={busy} onClick={() => onRemove(c)} aria-label={`Remove ${c.name} campus`} className="flex h-8 w-8 items-center justify-center hover:text-red-700"><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
      {names === null ? (
        <button type="button" onClick={() => setNames('')} className="btn-ghost btn-small">{split ? 'Add a campus' : 'Split into campuses'}</button>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <Field label="Campus names" hint={split ? 'Separate names with commas.' : 'Separate names with commas. Every student of this college chooses one before they can go on, and sees only that campus from then on.'}>
            <input required autoFocus placeholder="Vellore, Chennai" value={names} onChange={(e) => setNames(e.target.value)} className="field" />
          </Field>
          <div className="flex gap-2">
            <button type="submit" disabled={busy || list.length < (split ? 1 : 2)} className="btn-primary btn-small">Add</button>
            <button type="button" onClick={() => setNames(null)} className="btn-ghost btn-small">Cancel</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function Colleges() {
  const load = useCallback(async () => {
    const [{ colleges }, { requests }] = await Promise.all([api.admin.getColleges(), api.admin.getCollegeRequests()]);
    return { colleges, requests };
  }, []);
  const { data, error, refresh } = useAdminData(load);
  const { run, busy } = useAction(refresh);
  const [form, setForm] = useState({ name: '', domain: '' });
  const [deleting, setDeleting] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [approving, setApproving] = useState(null);
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState(REASON);

  const add = async (event) => {
    event.preventDefault();
    if (await run(() => api.admin.createCollege(form), 'College added')) setForm({ name: '', domain: '' });
  };
  if (!data) return error ? <ErrorState message={error} onRetry={refresh} /> : <ListSkeleton />;
  const requests = [...data.requests].sort((a, b) => (b.status === 'pending') - (a.status === 'pending'));

  return (
    <div className="space-y-8">
      <div>
        <AdminHeading title="Colleges">Students can only join with an email address from a college on this list.</AdminHeading>
        <form onSubmit={add} className="card flex flex-wrap items-end gap-3">
          <Field label="College name" className="min-w-[12rem] flex-1"><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="field" /></Field>
          <Field label="Email domain" className="min-w-[12rem] flex-1"><input required placeholder="college.edu.in" autoCapitalize="none" value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} className="field" /></Field>
          <button type="submit" disabled={busy} className="btn-primary"><Plus className="h-4 w-4" /> Add college</button>
        </form>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          {data.colleges.map((c) => (
            <li key={c.id ?? c.domain} className="card !p-4">
              <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{c.name}</p>
                <p className="truncate text-sm text-cw-text-3">@{c.domain} · added {formatDate(c.created_at)}</p>
              </div>
              <button type="button" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`} className="icon-btn text-red-700"><Trash2 className="h-4 w-4" /></button>
              </div>
              <Campuses college={c} busy={busy} onRemove={(campus) => setRemoving({ campus, college: c })} onAdd={(names) => run(() => api.admin.addCampuses(c.id, names), 'Campuses saved')} />
            </li>
          ))}
        </ul>
      </div>

      <section>
        <h2 className="mb-3 text-2xl font-extrabold">Requests</h2>
        {requests.length === 0 && <EmptyState title="No requests">When a student asks for their college, it shows up here.</EmptyState>}
        <ul className="space-y-3">
          {requests.map((r) => (
            <li key={r.id} className="card !p-4">
              <div className="flex flex-wrap items-center gap-2"><h3 className="font-bold">{r.college_name}</h3><StatusBadge status={r.status} /><span className="ml-auto text-xs text-cw-text-3">{formatDate(r.created_at)}</span></div>
              <p className="mt-1 break-words text-sm text-cw-text-2">@{r.college_domain} · {r.example_email}</p>
              {r.notes && <p className="mt-2 break-words rounded-lg bg-cw-bg-alt p-3 text-sm">{r.notes}</p>}
              {r.admin_reply && <p className="mt-2 break-words text-sm text-cw-text-3">Your reply: {r.admin_reply}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {r.status === 'pending' && (
                  <>
                    <button type="button" disabled={busy} onClick={() => setApproving(r)} className="btn-primary">Approve</button>
                    <button type="button" disabled={busy} onClick={() => setRejecting(r)} className="btn-ghost">Decline</button>
                  </>
                )}
                {r.status !== 'pending' && <button type="button" disabled={busy} onClick={() => run(() => api.admin.deleteCollegeRequest(r.id), 'Request deleted')} className="btn-ghost">Delete record</button>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {deleting && (
        <DeleteCollege
          college={deleting}
          busy={busy}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            if (await run(() => api.admin.deleteCollege(deleting.domain), 'College deleted')) setDeleting(null);
          }}
        />
      )}
      {removing && (
        <ConfirmModal
          title={`Remove the ${removing.campus.name} campus?`}
          message={
            removing.college.campuses.length <= 2
              ? `Only one campus would be left, so ${removing.college.name} becomes one community again and all its students see each other. No account or post is deleted.`
              : 'Its students choose a campus again the next time they open SkillBridge. No account or post is deleted.'
          }
          confirmText="Remove campus"
          isDestructive
          onClose={() => setRemoving(null)}
          onConfirm={() => run(() => api.admin.removeCampus(removing.campus.id), 'Campus removed')}
        />
      )}
      {approving && (
        <ConfirmModal
          title="Approve this college?"
          message={`Anyone with an @${approving.college_domain} address will be able to join, and ${approving.example_email} gets an email about it.`}
          confirmText="Approve and send email"
          onClose={() => setApproving(null)}
          onConfirm={() => run(() => api.admin.approveCollegeRequest(approving.id))}
        />
      )}
      {rejecting && (
        <Modal title={`Decline ${rejecting.college_name}`} onClose={() => setRejecting(null)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await run(() => api.admin.rejectCollegeRequest(rejecting.id, reason.trim()))) {
                setRejecting(null);
                setReason(REASON);
              }
            }}
            className="space-y-4"
          >
            <Field label="Message to the student" hint={`Emailed to ${rejecting.example_email}`}><textarea rows={5} required value={reason} onChange={(e) => setReason(e.target.value)} className="field" /></Field>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejecting(null)} className="btn-ghost">Cancel</button>
              <button type="submit" disabled={busy} className="btn-danger">Decline and send email</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
