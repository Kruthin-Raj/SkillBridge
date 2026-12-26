import { useState } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import ConfirmModal from '../../components/ConfirmModal';
import TicketChat from '../../components/TicketChat';
import { EmptyState, ErrorState, ListSkeleton, StatusBadge, Tabs } from '../../components/ui';
import { api } from '../../lib/api';
import { timeAgo } from '../../lib/format';
import { AdminHeading, useAction, useAdminData } from './shared';

const STATUSES = [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']];

export default function SupportDesk() {
  const { data, error, refresh } = useAdminData(api.admin.getSupportTickets, 20000);
  const { run } = useAction(refresh);
  const [filter, setFilter] = useState('active');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const tickets = data?.tickets ?? [];
  const isActive = (t) => t.status === 'open' || t.status === 'in_progress';
  const inFilter = (t, key) => key === 'all' || (key === 'active' ? isActive(t) : !isActive(t));
  const shown = tickets.filter((t) => inFilter(t, filter) && `${t.subject} ${t.user?.full_name ?? ''} ${t.user?.email ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()));
  const selected = tickets.find((t) => t.id === selectedId);

  return (
    <div>
      <AdminHeading title="Support">Answer students and close tickets once they are solved.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton />}
      {data && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
          <div className={selected ? 'hidden xl:block' : ''}>
            <Tabs
              label="Filter tickets"
              value={filter}
              onChange={setFilter}
              items={[['active', 'To do'], ['done', 'Done'], ['all', 'All']].map(([key, label]) => ({ key, label, count: tickets.filter((t) => inFilter(t, key)).length }))}
            />
            <input type="search" aria-label="Search tickets" placeholder="Search tickets" value={query} onChange={(e) => setQuery(e.target.value)} className="field mt-3" />
            {shown.length === 0 && <div className="mt-3"><EmptyState title="No tickets here" /></div>}
            <ul className="mt-3 space-y-2 xl:max-h-[32rem] xl:overflow-y-auto">
              {shown.map((t) => (
                <li key={t.id}>
                  <button type="button" aria-pressed={t.id === selectedId} onClick={() => setSelectedId(t.id)} className={`card w-full !p-3 text-left ${t.id === selectedId ? '!border-cw-line !bg-cw-bg-alt' : 'hover:border-cw-line'}`}>
                    <span className="flex items-center justify-between gap-2">
                      <span className="flex gap-1.5"><StatusBadge status={t.status} />{(t.priority === 'high' || t.priority === 'urgent') && <StatusBadge status={t.priority} />}</span>
                      <span className="text-xs text-cw-text-3">{timeAgo(t.last_message_at || t.created_at)}</span>
                    </span>
                    <span className="mt-1.5 block truncate text-sm font-bold">{t.subject}</span>
                    <span className="block truncate text-xs text-cw-text-3">{t.user?.full_name || t.user?.email || 'Student'}: {t.last_message || t.description}</span>
                    {!t.last_message_is_admin && isActive(t) && <span className="mt-1 block text-xs font-bold text-cw-accent">Waiting for your reply</span>}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {selected ? (
            <TicketChat
              key={selected.id}
              ticket={selected}
              asStaff
              onSent={refresh}
              header={
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" onClick={() => setSelectedId(null)} aria-label="Back to tickets" className="icon-btn xl:hidden"><ArrowLeft className="h-5 w-5" /></button>
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate font-bold">{selected.subject}</h2>
                    <p className="truncate text-xs text-cw-text-3">{[selected.user?.full_name, selected.user?.email, selected.user?.roll_number].filter(Boolean).join(' · ')}</p>
                  </div>
                  <select aria-label="Ticket status" value={selected.status} onChange={(e) => run(() => api.support.updateStatus(selected.id, e.target.value), 'Status updated')} className="field w-auto">
                    {STATUSES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                  <button type="button" onClick={() => setDeleting(selected)} aria-label="Delete ticket" className="icon-btn text-red-700"><Trash2 className="h-4 w-4" /></button>
                </div>
              }
            />
          ) : (
            <div className="hidden xl:block"><EmptyState title="Choose a ticket">Its conversation opens here.</EmptyState></div>
          )}
        </div>
      )}
      {deleting && (
        <ConfirmModal
          title="Delete this ticket?"
          message={`“${deleting.subject}” and its messages will be deleted for good.`}
          confirmText="Delete ticket"
          isDestructive
          onClose={() => setDeleting(null)}
          onConfirm={() => run(() => api.admin.deleteSupportTicket(deleting.id), 'Ticket deleted')}
        />
      )}
    </div>
  );
}
