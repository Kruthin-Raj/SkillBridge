import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, CircleCheckBig, Download, Hourglass, Wallet } from 'lucide-react';
import { EmptyState, ErrorState, ListSkeleton, PageHeading, StatCard } from '../components/ui';
import { api } from '../lib/api';
import { earningsFrom } from '../lib/earnings';
import { downloadCsv, formatDate, formatINR } from '../lib/format';

export default function Earnings() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = () => {
    setError('');
    api.dashboard.get().then(setData).catch((err) => setError(err.message));
  };
  useEffect(load, []);
  const money = useMemo(() => data && earningsFrom(data), [data]);

  const save = () =>
    downloadCsv(
      'skillbridge-earnings.csv',
      [
        ['Date', (r) => formatDate(r.date)],
        ['Task', (r) => r.listing.title],
        ['Type', (r) => (r.kind === 'in' ? 'Earned' : 'Paid')],
        ['Amount (INR)', (r) => r.amount],
      ],
      money.entries
    );

  return (
    <div>
      <PageHeading title="Earnings" action={money?.entries.length > 0 && <button type="button" onClick={save} className="btn-ghost"><Download className="h-4 w-4" /> Download CSV</button>}>
        What you earned and paid on finished tasks, using the agreed bid amounts.
      </PageHeading>
      {error && <ErrorState message={error} onRetry={load} />}
      {!money && !error && <ListSkeleton />}
      {money && (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Earned" value={formatINR(money.earned)} icon={Wallet} tone="bg-sun text-ink" />
            <StatCard label="Still to collect" value={formatINR(money.waiting)} icon={Hourglass} tone="bg-freelance text-white" />
            <StatCard label="Paid to others" value={formatINR(money.spent)} icon={ArrowUpRight} />
            <StatCard label="Tasks finished" value={money.finished} icon={CircleCheckBig} />
          </div>
          <h2 className="mb-3 mt-8 text-xl font-bold">History</h2>
          {money.entries.length === 0 ? (
            <EmptyState icon={Wallet} title="No payments yet" action={<Link to="/browse?mode=freelance" className="btn-primary">Find a paid task</Link>}>
              Finished tasks are listed here with what you earned or paid.
            </EmptyState>
          ) : (
            <ul className="card divide-y divide-cw-border !p-0">
              {money.entries.map((r) => (
                <li key={`${r.kind}${r.id}`}>
                  <Link to={`/listings/${r.listing.id}`} className="flex items-center gap-3 p-4 hover:bg-cw-bg-alt">
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${r.kind === 'in' ? 'bg-freelance text-white' : 'bg-cw-bg-alt'}`}>
                      {r.kind === 'in' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{r.listing.title}</span>
                      <span className="text-xs text-cw-text-3">{r.kind === 'in' ? 'Earned' : 'Paid'} · {formatDate(r.date)}</span>
                    </span>
                    <span className={`font-bold tabular-nums ${r.kind === 'in' ? 'text-cw-accent' : ''}`}>{r.kind === 'in' ? '+' : '−'}{formatINR(r.amount)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
