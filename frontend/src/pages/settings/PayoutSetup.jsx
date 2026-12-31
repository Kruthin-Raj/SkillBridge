import { useCallback, useEffect, useState } from 'react';
import { ErrorState, Field, ListSkeleton } from '../../components/ui';
import { useLiveRefresh } from '../../hooks/useLiveRefresh';
import { api } from '../../lib/api';
import { Section, useSave } from './shared';

const STATES = {
  ready: ['Ready', 'You can be paid online.'],
  checking: ['Being checked', 'Cashfree is checking your details. If something is missing, they write to your college email.'],
  blocked: ['Not accepted', 'Cashfree does not accept payouts to you right now. Contact our support team.'],
};
const IDS = [['voter_id', 'Voter ID'], ['driving_license', 'Driving licence'], ['passport_number', 'Passport']];
const EMPTY = { name: '', phone: '', upi: '', account_number: '', ifsc: '', pan: '', id_type: 'voter_id', id_number: '', consent: false };

function PayoutForm({ onSaved, onCancel }) {
  const { save, saving } = useSave();
  const [form, setForm] = useState(EMPTY);
  const [toBank, setToBank] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const text = (key, props) => <input className="field" required value={form[key]} onChange={set(key)} autoComplete="off" spellCheck={false} {...props} />;

  const submit = (event) => {
    event.preventDefault();
    const { upi, account_number, ifsc, ...details } = form;
    save(async () => {
      const { account } = await api.payments.savePayoutAccount({ ...details, ...(toBank ? { account_number, ifsc } : { upi }) });
      onSaved(account);
    }, 'Details sent to Cashfree');
  };

  return (
    <form onSubmit={submit} className="max-w-lg space-y-4">
      <Field label="Name on your bank account">{text('name', { minLength: 3, maxLength: 100, autoComplete: 'name' })}</Field>
      <Field label="Mobile number">{text('phone', { type: 'tel', inputMode: 'numeric', pattern: '\\s*[6-9][0-9]{9}\\s*', title: 'A 10-digit Indian mobile number', autoComplete: 'tel-national' })}</Field>
      <Field label="Where should the money go?">
        <select className="field" value={toBank ? 'bank' : 'upi'} onChange={(e) => setToBank(e.target.value === 'bank')}>
          <option value="upi">UPI ID</option>
          <option value="bank">Bank account</option>
        </select>
      </Field>
      {toBank ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Account number">{text('account_number', { inputMode: 'numeric', pattern: '\\s*[0-9]{6,18}\\s*', title: 'Digits only' })}</Field>
          <Field label="IFSC">{text('ifsc', { maxLength: 11, autoCapitalize: 'characters' })}</Field>
        </div>
      ) : (
        <Field label="UPI ID">{text('upi', { maxLength: 100, placeholder: 'name@bank', autoCapitalize: 'none' })}</Field>
      )}
      <Field label="Your PAN" hint="Indian rules require it before a payment company may pay you.">{text('pan', { maxLength: 10, autoCapitalize: 'characters' })}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Address proof"><select className="field" value={form.id_type} onChange={set('id_type')}>{IDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Its number">{text('id_number', { minLength: 6, maxLength: 20, autoCapitalize: 'characters' })}</Field>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" required checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} className="mt-0.5 h-5 w-5 shrink-0" />
        <span>I am 18 or older, these details are mine, and SkillBridge may send them to Cashfree. SkillBridge does not store them.</span>
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Sending…' : 'Send to Cashfree'}</button>
        {onCancel && <button type="button" onClick={onCancel} className="btn-ghost">Cancel</button>}
      </div>
    </form>
  );
}

/** Lets a student be paid online. Shows nothing while online payments are switched off. */
export default function PayoutSetup() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const load = useCallback(
    () =>
      api.payments
        .payoutAccount()
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((err) => setError(err.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs: 60000, enabled: data?.account?.status === 'checking' });

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <ListSkeleton rows={1} className="h-40" />;
  if (!data.enabled) return null;
  const [label, text] = STATES[data.account?.status] ?? [];
  return (
    <Section title="Get paid online" text="Cashfree, a licensed payment company, holds the money for a task and pays you when the work is approved.">
      {data.account && !editing ? (
        <div className="space-y-4">
          <div className="rounded-lg bg-cw-bg-alt p-4">
            <p className="font-bold">{label}</p>
            <p className="text-sm text-cw-text-2">{text}</p>
            <p className="mt-2 break-words text-sm">Paid to: <strong>{data.account.destination}</strong></p>
          </div>
          <button type="button" onClick={() => setEditing(true)} className="btn-ghost">Change my details</button>
        </div>
      ) : (
        <PayoutForm
          onCancel={data.account && (() => setEditing(false))}
          onSaved={(account) => {
            setData({ ...data, account });
            setEditing(false);
          }}
        />
      )}
    </Section>
  );
}
