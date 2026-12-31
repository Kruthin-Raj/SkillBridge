import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Zap } from 'lucide-react';
import { PhoneAlertsInvite } from '../components/PhoneAlerts';
import QuickCard from '../components/QuickCard';
import { EmptyState, ErrorState, Field, ListSkeleton, PageHeading } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { useQuickTasks } from '../hooks/useQuickTasks';
import { api } from '../lib/api';

const TIMES = [[10, '10 min'], [20, '20 min'], [30, '30 min'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours']];
const PRICES = [10, 20, 50, 100];
const EMPTY = { title: '', description: '', budget: '', minutes: 30 };

function AskForm({ from, onPosted, onCancel }) {
  const toast = useToast();
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  // "Post again" fills the form from an earlier task
  useEffect(() => {
    if (!from) return;
    api.listings
      .get(from)
      .then(({ listing: l }) => setForm({ ...EMPTY, title: l.title, description: l.description.slice(0, 500), budget: String(l.budget ?? '') }))
      .catch((err) => toast(err.message, 'error'));
  }, [from, toast]);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.quick.create({ title: form.title.trim(), description: form.description.trim(), budget: Number(form.budget), minutes: form.minutes });
      toast('Posted. The first student to pick it will chat with you.');
      onPosted();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mb-8 max-w-2xl space-y-5 !border-2 !border-cw-line sm:!p-6">
      <Field label="What do you need?"><input autoFocus required minLength={3} maxLength={120} value={form.title} onChange={set('title')} placeholder="Xerox of 10 pages" className="field" /></Field>
      <Field label="Details (optional)"><textarea rows={2} maxLength={500} value={form.description} onChange={set('description')} placeholder="Both sides, black and white. Bring it to the library entrance." className="field" /></Field>
      <div>
        <Field label="You pay (₹)" hint="Include the cost of the print or item, or agree on it in the chat."><input type="number" inputMode="numeric" min={1} max={100000} step={1} required value={form.budget} onChange={set('budget')} className="field" /></Field>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {PRICES.map((p) => <button key={p} type="button" onClick={() => setForm((f) => ({ ...f, budget: String(p) }))} className="chip min-h-[1.75rem] hover:border-cw-line">₹{p}</button>)}
        </div>
      </div>
      <fieldset>
        <legend className="label">Needed within</legend>
        <div className="flex flex-wrap gap-2">
          {TIMES.map(([minutes, label]) => (
            <button key={minutes} type="button" aria-pressed={form.minutes === minutes} onClick={() => setForm((f) => ({ ...f, minutes }))} className={`chip-toggle ${form.minutes === minutes ? 'chip-toggle-on' : ''}`}>{label}</button>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Posting…' : 'Post it now'}</button>
        <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>
      </div>
    </form>
  );
}

/** Small jobs needed in minutes. The first student to tap takes it, without bids. */
export default function QuickPicks() {
  const [params, setParams] = useSearchParams();
  const { tasks, error, load } = useQuickTasks();
  const from = params.get('from');
  const asking = params.has('ask') || Boolean(from);
  const ask = () => setParams({ ask: '1' }, { replace: true });
  const close = () => setParams({}, { replace: true });

  return (
    <div>
      <PageHeading title="Quick Picks" action={!asking && <button type="button" onClick={ask} className="btn-primary"><Plus className="h-4 w-4" /> Ask for help</button>}>
        Small jobs needed in minutes. The first to pick one gets it, and you agree on the details in the chat.
      </PageHeading>

      <PhoneAlertsInvite />
      {asking && (
        <AskForm
          key={from}
          from={from}
          onCancel={close}
          onPosted={() => {
            close();
            load();
          }}
        />
      )}

      {error && <div className="mb-4"><ErrorState message={error} onRetry={load} /></div>}
      {!tasks && !error && <ListSkeleton rows={3} className="h-32" />}
      {tasks?.length === 0 && (
        <EmptyState icon={Zap} title="Nobody needs anything right now" action={!asking && <button type="button" onClick={ask} className="btn-primary">Ask for help</button>}>
          Need a printout, a charger or a pen in the next few minutes? Ask here.
        </EmptyState>
      )}
      {tasks?.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((l) => <QuickCard key={l.id} listing={l} onChanged={load} />)}
        </div>
      )}
    </div>
  );
}
