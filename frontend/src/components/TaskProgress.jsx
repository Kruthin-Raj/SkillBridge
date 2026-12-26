import { useState } from 'react';
import { api } from '../lib/api';
import { triggerAppRefresh } from '../hooks/useLiveRefresh';

/**
 * React component for TaskProgress.
 * @author = kruthinraj
 * @date = 2026-08-29
 */

const OPTIONS = [
  { value: 'todo', label: 'To do' },
  { value: 'in_progress', label: 'Working on it' },
  { value: 'review', label: 'Ready to check' },
];

export default function TaskProgress({ listingId, currentStatus, onUpdate }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleUpdate = async (status) => {
    if (status === currentStatus) return;
    setLoading(true);
    setError('');
    try {
      const { listing } = await api.listings.setWorkerStatus(listingId, status);
      if (onUpdate) onUpdate(listing);
      triggerAppRefresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const current = Math.max(0, OPTIONS.findIndex((o) => o.value === currentStatus));
  return (
    <section className="card">
      <h2 className="mb-3 text-xl font-bold">Progress</h2>
      <div role="group" aria-label="Task progress" className="grid grid-cols-3 gap-2">
        {OPTIONS.map((opt, i) => (
          <button key={opt.value} type="button" aria-pressed={i === current} disabled={loading} onClick={() => handleUpdate(opt.value)} className="group text-left">
            <span className={`block h-2.5 rounded-full ${i <= current ? 'bg-cw-accent' : 'bg-cw-bg-alt group-hover:bg-cw-border'}`} />
            <span className={`mt-2 block py-1 text-sm ${i === current ? 'font-bold' : 'text-cw-text-2'}`}>{opt.label}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm font-semibold text-red-700">{error}</p>}
    </section>
  );
}
