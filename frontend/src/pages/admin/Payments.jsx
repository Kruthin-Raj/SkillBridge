import { useState } from 'react';
import { Link } from 'react-router-dom';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState, ErrorState, ListSkeleton, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatINR } from '../../lib/format';
import { AdminHeading, DataTable, useAction, useAdminData } from './shared';

const NAMES = { held: 'Held', disputed: 'Needs a decision', releasing: 'Releasing', released: 'Released', refunding: 'Refunding', refunded: 'Refunded' };
const COLUMNS = [
  { key: 'task', label: 'Task', get: (p) => p.listing_title, render: (p) => (p.listing_id ? <Link to={`/listings/${p.listing_id}`} className="block max-w-xs font-semibold hover:underline">{p.listing_title}</Link> : <span className="font-semibold">{p.listing_title}</span>) },
  { key: 'amount', label: 'Price', get: (p) => p.amount, render: (p) => <span className="tabular-nums">{formatINR(p.amount)}</span> },
  { key: 'payer', label: 'Paid by', get: (p) => p.payer.name },
  { key: 'payee', label: 'For', get: (p) => p.payee.name },
  {
    key: 'status', label: 'Status', get: (p) => NAMES[p.status],
    render: (p) => (
      <>
        <StatusBadge status={p.status}>{NAMES[p.status]}</StatusBadge>
        {p.status === 'held' && !p.hold_confirmed && <span className="mt-1 block text-xs font-semibold text-red-700">Hold not confirmed</span>}
        {p.status === 'disputed' && <span className="mt-1 block max-w-xs whitespace-pre-line break-words text-xs text-cw-text-2">{p.dispute_reason}</span>}
      </>
    ),
  },
  { key: 'until', label: 'Held until', get: (p) => (['held', 'disputed'].includes(p.status) ? p.hold_until : ''), render: (p) => (['held', 'disputed'].includes(p.status) ? formatDate(p.hold_until) : '–') },
];
const FILTERS = [{ key: 'status', label: 'Status', all: 'Any status', options: Object.entries(NAMES), match: (p, v) => p.status === v }];
const EXTRA = [['Order', (p) => p.order_id], ['Paid on', (p) => p.paid_at], ['Note', (p) => p.note]];
const words = (p) => `${p.listing_title} ${p.payer.name} ${p.payee.name} ${p.order_id}`;

export default function Payments() {
  const { data, error, refresh } = useAdminData(api.payments.all);
  const { run, busy } = useAction(refresh);
  const [deciding, setDeciding] = useState(null);
  const decide = (p, decision, message) => run(() => api.payments.decide(p.id, decision), message);
  const refunding = deciding?.decision === 'refund';

  return (
    <div>
      <AdminHeading title="Payments">Money held by Cashfree for paid tasks. Reported payments wait for your decision. On the “held until” date Cashfree pays the student by itself.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton rows={5} />}
      {data && !data.enabled && <EmptyState title="Online payments are off">They start once the Cashfree keys are set on the server and the payments tables exist. Until then students pay each other directly.</EmptyState>}
      {data?.enabled && (
        <DataTable
          rows={data.payments}
          columns={COLUMNS}
          filters={FILTERS}
          searchText={words}
          csvName="skillbridge-payments.csv"
          csvExtra={EXTRA}
          empty="No online payments yet"
          actions={(p) =>
            p.status === 'disputed' ? (
              <>
                <button type="button" disabled={busy} onClick={() => setDeciding({ payment: p, decision: 'release' })} className="btn-ghost btn-small">Pay student</button>
                <button type="button" disabled={busy} onClick={() => setDeciding({ payment: p, decision: 'refund' })} className="btn-ghost btn-small text-red-700">Refund</button>
              </>
            ) : ['held', 'releasing', 'refunding'].includes(p.status) ? (
              <button type="button" disabled={busy} onClick={() => decide(p, 'check', 'Checked with Cashfree')} className="btn-ghost btn-small">Check again</button>
            ) : null
          }
        />
      )}
      {deciding && (
        <ConfirmModal
          title={refunding ? 'Refund this payment?' : 'Pay the student?'}
          message={refunding ? `${formatINR(deciding.payment.total)} goes back to ${deciding.payment.payer.name}. This cannot be undone.` : `${formatINR(deciding.payment.amount)} goes to ${deciding.payment.payee.name} and the task is completed. This cannot be undone.`}
          confirmText={refunding ? 'Refund' : 'Pay student'}
          isDestructive={refunding}
          onClose={() => setDeciding(null)}
          onConfirm={() => decide(deciding.payment, deciding.decision, refunding ? 'Refund started' : 'Payment released')}
        />
      )}
    </div>
  );
}
