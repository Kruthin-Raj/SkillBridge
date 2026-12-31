import { useState } from 'react';
import ConfirmModal from '../../components/ConfirmModal';
import { EmptyState, ErrorState, ListSkeleton, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatDate, formatINR } from '../../lib/format';
import { AdminHeading, DataTable, useAction, useAdminData } from './shared';

const NAMES = { paid: 'Paid', refunding: 'Refunding', refunded: 'Refunded', created: 'Not paid', expired: 'Not paid' };
const priceOf = (p) => (p.amount ? formatINR(p.amount) : 'Part of a pass');
const COLUMNS = [
  { key: 'name', label: 'Bought', get: (p) => p.name, render: (p) => <><span className="font-semibold">{p.name}</span>{p.title && <span className="block max-w-xs truncate text-xs text-cw-text-2">{p.title}</span>}</> },
  { key: 'buyer', label: 'By', get: (p) => p.buyer.name },
  { key: 'amount', label: 'Price', get: (p) => p.amount, render: (p) => <span className="tabular-nums">{priceOf(p)}</span> },
  { key: 'paid_at', label: 'Paid on', get: (p) => p.paid_at, render: (p) => formatDate(p.paid_at) },
  { key: 'status', label: 'Status', get: (p) => NAMES[p.status], render: (p) => <><StatusBadge status={p.status}>{NAMES[p.status]}</StatusBadge>{p.status !== 'paid' && p.note && <span className="mt-1 block max-w-xs text-xs text-cw-text-2">{p.note}</span>}</> },
];
const FILTERS = [
  { key: 'name', label: 'Bought', all: 'Everything', options: [['pass', 'Premium pass'], ['boost', 'Boost'], ['urgent', 'Urgent']], match: (p, v) => p.product === v },
  { key: 'status', label: 'Status', all: 'Any status', options: [['paid', 'Paid'], ['refunding', 'Refunding'], ['refunded', 'Refunded']], match: (p, v) => p.status === v },
];
const EXTRA = [['Order', (p) => p.order_id], ['Note', (p) => p.note]];

export default function Payments() {
  const { data, error, refresh } = useAdminData(api.payments.all);
  const { run, busy } = useAction(refresh);
  const [refunding, setRefunding] = useState(null);
  const income = (data?.purchases ?? []).filter((p) => p.status === 'paid').reduce((sum, p) => sum + p.amount, 0);

  return (
    <div>
      <AdminHeading title="Premium">Passes, boosts and urgent marks that students bought. Money for tasks is not here, because students pay each other directly.</AdminHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={refresh} /></div>}
      {!data && !error && <ListSkeleton rows={5} />}
      {data && !data.enabled && <EmptyState title="Premium is off">Nobody can buy anything. The file docs/PREMIUM.md explains what to do before you switch it on.</EmptyState>}
      {data?.enabled && (
        <>
          <p className="mb-4 text-sm"><strong className="font-display text-2xl">{formatINR(income)}</strong> paid in this list, before Cashfree’s charges{data.mode === 'sandbox' && '. This is test money'}.</p>
          <DataTable
            rows={data.purchases}
            columns={COLUMNS}
            filters={FILTERS}
            searchText={(p) => `${p.name} ${p.title} ${p.buyer.name} ${p.order_id ?? ''}`}
            csvName="skillbridge-premium.csv"
            csvExtra={EXTRA}
            empty="Nobody has bought anything yet"
            actions={(p) =>
              p.status === 'paid' && p.amount > 0 ? (
                <button type="button" disabled={busy} onClick={() => setRefunding(p)} className="btn-ghost btn-small text-red-700">Refund</button>
              ) : p.status === 'refunding' ? (
                <button type="button" disabled={busy} onClick={() => run(() => api.payments.decide(p.id, 'check'), 'Checked with Cashfree')} className="btn-ghost btn-small">Check again</button>
              ) : null
            }
          />
        </>
      )}
      {refunding && (
        <ConfirmModal
          title="Refund this payment?"
          message={`${formatINR(refunding.amount)} goes back to ${refunding.buyer.name}, and the ${refunding.name.toLowerCase()} ends now. This cannot be undone.`}
          confirmText="Refund"
          isDestructive
          onClose={() => setRefunding(null)}
          onConfirm={() => run(() => api.payments.decide(refunding.id, 'refund'), 'Refund started')}
        />
      )}
    </div>
  );
}
