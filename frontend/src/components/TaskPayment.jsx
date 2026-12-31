import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { triggerAppRefresh, useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { openCheckout } from '../lib/cashfree';
import { formatDate, formatINR } from '../lib/format';
import CampusSettlementCard from './CampusSettlementCard';
import ConfirmModal from './ConfirmModal';
import { ErrorState, Field, ListSkeleton, Modal } from './ui';

const LIVE = ['held', 'disputed', 'releasing', 'released', 'refunding'];
const TITLES = {
  created: 'Waiting for your payment',
  held: 'Payment held',
  disputed: 'Our team is looking at this payment',
  releasing: 'Releasing the payment',
  released: 'Payment released',
  refunding: 'Refund on its way',
  refunded: 'Payment refunded',
};

function ReportProblem({ busy, onClose, onSend }) {
  const [reason, setReason] = useState('');
  return (
    <Modal title="Report a problem" onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSend(reason.trim());
        }}
        className="space-y-4"
      >
        <p className="text-sm text-cw-text-2">Cashfree keeps holding the money while our team reads the task and its chat. We then release or refund it. The other student can see what you write here.</p>
        <Field label="What went wrong?">
          <textarea required minLength={10} maxLength={1000} rows={4} value={reason} onChange={(e) => setReason(e.target.value)} className="field" />
        </Field>
        <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Sending…' : 'Send report'}</button>
      </form>
    </Modal>
  );
}

function PaymentStatus({ payment, role, other, busy, act }) {
  const [asking, setAsking] = useState('');
  const payer = role === 'payer';
  const amount = formatINR(payment.amount);
  const until = formatDate(payment.hold_until);
  const { status } = payment;

  return (
    <>
      <p className="mt-3 text-3xl font-extrabold tabular-nums">{amount}</p>
      <div className="mt-2 space-y-2 text-sm text-cw-text-2">
        {status === 'created' && <p>If you have paid, this changes by itself within a minute. You can also open the payment page again.</p>}
        {status === 'held' && (
          <>
            <p>{payer ? `Release it when you are happy with the work. If nobody reports a problem, ${other} is paid on ${until}.` : `You are paid when ${other} approves the work, or on ${until} if nobody reports a problem.`}</p>
            {!payment.hold_confirmed && <p className="rounded-lg bg-sun/20 p-2.5 font-semibold text-cw-text-1">The payment arrived. We are still confirming the hold with Cashfree.</p>}
          </>
        )}
        {status === 'disputed' && (
          <>
            <p>The money stays with Cashfree until we decide. We may write to you in the task chat or in a support ticket.</p>
            <p className="whitespace-pre-line break-words rounded-lg bg-cw-bg-alt p-2.5">{payment.dispute_reason}</p>
          </>
        )}
        {status === 'releasing' && <p>{payer ? 'The release did not finish. Press the button to try again.' : 'This takes a moment.'}</p>}
        {status === 'released' && <p>{payer ? `${other} is being paid by Cashfree.` : 'Cashfree is sending it to your account.'} It usually arrives on the next working day.</p>}
        {status === 'refunding' && <p>{formatINR(payment.total)} is going back to the {payer ? 'account you paid from' : 'payer'}. Banks usually take 5 to 7 working days.</p>}
      </div>

      {payer && ['held', 'releasing'].includes(status) && (
        <button type="button" disabled={busy} onClick={() => setAsking('release')} className="btn-primary mt-4 w-full">Approve and release {amount}</button>
      )}
      {status === 'held' && (
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => setAsking('dispute')} className="btn-ghost flex-1">Report a problem</button>
          {!payer && <button type="button" disabled={busy} onClick={() => setAsking('refund')} className="btn-ghost flex-1">Return the money</button>}
        </div>
      )}
      {!payer && status === 'disputed' && <button type="button" disabled={busy} onClick={() => setAsking('refund')} className="btn-ghost mt-4 w-full">Return the money</button>}

      {asking === 'release' && (
        <ConfirmModal
          title={`Release ${amount}?`}
          message={`${other} will be paid and the task will be marked as completed. This cannot be undone.`}
          confirmText="Release payment"
          onClose={() => setAsking('')}
          onConfirm={() => act(() => api.payments.release(payment.id), 'Payment released')}
        />
      )}
      {asking === 'refund' && (
        <ConfirmModal
          title={`Return ${amount}?`}
          message={`${other} gets the full payment back and you will not be paid. This cannot be undone.`}
          confirmText="Return the money"
          isDestructive
          onClose={() => setAsking('')}
          onConfirm={() => act(() => api.payments.refund(payment.id), 'The money is going back')}
        />
      )}
      {asking === 'dispute' && (
        <ReportProblem
          busy={busy}
          onClose={() => setAsking('')}
          onSend={async (reason) => {
            if (await act(() => api.payments.dispute(payment.id, reason), 'Report sent. The money stays held.')) setAsking('');
          }}
        />
      )}
    </>
  );
}

function PayForm({ listingId, quote, other }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const pay = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await openCheckout(await api.payments.order(listingId, phone.trim()));
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={pay} className="mt-3 space-y-4">
      <p className="text-sm text-cw-text-2">Cashfree holds your money and {other} is paid when you approve the work. If nobody reports a problem, that happens by itself on {formatDate(quote.hold_until)}.</p>
      <dl className="space-y-1 rounded-lg bg-cw-bg-alt p-3 text-sm tabular-nums">
        <div className="flex justify-between gap-3"><dt>Agreed price</dt><dd>{formatINR(quote.amount)}</dd></div>
        <div className="flex justify-between gap-3"><dt>Online payment charge</dt><dd>{formatINR(quote.fee)}</dd></div>
        <div className="flex justify-between gap-3 border-t border-cw-border pt-1 text-base font-bold"><dt>You pay</dt><dd>{formatINR(quote.total)}</dd></div>
      </dl>
      <Field label="Your mobile number" hint="Cashfree needs it for the payment. We do not keep it.">
        <input type="tel" inputMode="numeric" autoComplete="tel-national" required pattern="\s*[6-9][0-9]{9}\s*" title="A 10-digit Indian mobile number" maxLength={12} value={phone} onChange={(e) => setPhone(e.target.value)} className="field" />
      </Field>
      <button type="submit" disabled={busy} className="btn-primary h-12 w-full text-base">{busy ? 'Opening Cashfree…' : `Pay ${formatINR(quote.total)}`}</button>
      <p className="text-xs text-cw-text-3">By paying you accept our <Link to="/terms" className="underline">terms</Link> and <Link to="/refunds" className="underline">refund rules</Link>.</p>
    </form>
  );
}

/** Everything about paying for one task: online through Cashfree, or directly between the two students. */
export default function TaskPayment({ listing, isOwner, freelancer, onChanged, ...rest }) {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [direct, setDirect] = useState('pending');
  const justPaid = params.get('payment') === 'check';

  const load = useCallback(async () => {
    try {
      setData(await api.payments.forListing(listing.id));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [listing.id]);
  useEffect(() => {
    load();
  }, [load, listing.status]);
  useLiveRefresh(load, { intervalMs: justPaid ? 4000 : 30000 });

  const status = data?.payment?.status;
  useEffect(() => {
    // Stop asking so often once the answer is in
    if (justPaid && status && status !== 'created') setParams({}, { replace: true });
  }, [justPaid, status, setParams]);

  const act = async (action, message) => {
    setBusy(true);
    try {
      const { payment } = await action();
      setData((d) => ({ ...d, payment }));
      toast(message);
      triggerAppRefresh();
      onChanged();
      return true;
    } catch (err) {
      toast(err.message, 'error');
      load();
      return false;
    } finally {
      setBusy(false);
    }
  };

  const directCard = <CampusSettlementCard listing={listing} isOwner={isOwner} freelancer={freelancer} onStatus={setDirect} {...rest} />;
  if (!data) return error ? <ErrorState message={error} onRetry={load} /> : <ListSkeleton rows={1} className="h-40" />;
  if (!data.enabled) return directCard;

  const { payment, quote, role, payee_ready: ready } = data;
  const other = (isOwner ? freelancer?.full_name : listing.owner?.full_name) || 'the other student';
  const live = LIVE.includes(status);
  const canPay = !live && listing.status === 'in_progress' && direct === 'pending';

  return (
    <>
      {(live || canPay) && (
        <section className="card" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 shrink-0 text-cw-accent" aria-hidden="true" /> {live || (justPaid && status) ? TITLES[status] : 'Pay online, protected'}</h2>
            {data.mode === 'sandbox' && <span className="shrink-0 rounded-md bg-sun px-2 py-0.5 text-xs font-bold text-ink">Test, no real money</span>}
          </div>
          {status === 'refunded' && <p className="mt-2 text-sm text-cw-text-2">The earlier payment of {formatINR(payment.total)} was refunded.</p>}
          {(live || (justPaid && status === 'created')) && <PaymentStatus payment={payment} role={role} other={other} busy={busy} act={act} />}
          {canPay && role === 'payer' && ready && <PayForm listingId={listing.id} quote={quote} other={other} />}
          {canPay && role === 'payer' && !ready && <p className="mt-2 text-sm text-cw-text-2">{other} cannot be paid online yet. Ask them in the chat to add their payout details under Settings, Payments.</p>}
          {canPay && role === 'payee' && ready && <p className="mt-2 text-sm text-cw-text-2">{other} can pay you online. Cashfree holds the money until the work is approved.</p>}
          {canPay && role === 'payee' && !ready && (
            <>
              <p className="mt-2 text-sm text-cw-text-2">Know that the money is there before you start. Add your payout details, and {other} can pay {formatINR(quote.amount)} online.</p>
              <Link to="/profile?tab=payments" className="btn-primary mt-4">Add payout details</Link>
            </>
          )}
        </section>
      )}
      {!live && (
        <>
          {canPay && <p className="text-sm text-cw-text-2">Or settle it yourselves. Money sent directly cannot be held or refunded by SkillBridge.</p>}
          {directCard}
        </>
      )}
    </>
  );
}
