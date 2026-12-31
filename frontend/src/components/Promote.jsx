import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Rocket } from 'lucide-react';
import { useToast } from '../context/ToastContext';
import { usePremiumConfig } from '../hooks/usePremiumConfig';
import { api } from '../lib/api';
import { formatDateTime, formatINR, isBoosted } from '../lib/format';
import PayModal from './PayModal';

/** Lets the owner of an open post move it up. Shows nothing while Premium is off. */
export default function Promote({ listing, onChanged }) {
  const toast = useToast();
  const { enabled, products, mode } = usePremiumConfig();
  const [credits, setCredits] = useState(0);
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const active = isBoosted(listing);
  useEffect(() => {
    if (enabled && !active) api.payments.mine().then((m) => setCredits(m.credits)).catch(() => {});
  }, [enabled, active]);
  if (!enabled) return null;

  const product = listing.is_quick ? 'urgent' : 'boost';
  const { price, hours } = products[product];
  const text = listing.is_quick
    ? 'It moves to the top of Quick Picks with an “Urgent” mark, and classmates with phone notifications hear about it once more.'
    : `It stays above other posts for ${hours} hours, with a “Boosted” mark.`;

  if (active) {
    return (
      <section className="card">
        <h2 className="flex items-center gap-2 text-lg font-bold"><Rocket className="h-5 w-5 text-cw-accent" aria-hidden="true" /> {listing.is_quick ? 'Marked as urgent' : 'Boosted'}</h2>
        <p className="mt-1 text-sm text-cw-text-2">{listing.is_quick ? 'It is at the top of Quick Picks.' : `Above other posts until ${formatDateTime(listing.boosted_until)}.`}</p>
      </section>
    );
  }
  const spend = async () => {
    setBusy(true);
    try {
      await api.payments.useCredit({ product, listing_id: listing.id });
      toast(listing.is_quick ? 'Marked as urgent' : 'Your post is boosted');
      onChanged();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="card">
      <h2 className="flex items-center gap-2 text-lg font-bold"><Rocket className="h-5 w-5" aria-hidden="true" /> {listing.is_quick ? 'In a hurry?' : 'Want more people to see it?'}</h2>
      <p className="mt-1 text-sm text-cw-text-2">{text}</p>
      {credits > 0 ? (
        <button type="button" disabled={busy} onClick={spend} className="btn-primary mt-4">{busy ? 'One moment…' : `Use 1 of ${credits} free`}</button>
      ) : (
        <>
          <button type="button" onClick={() => setPaying(true)} className="btn-ghost mt-4">{listing.is_quick ? 'Mark as urgent' : 'Boost this post'} for {formatINR(price)}</button>
          <p className="mt-3 text-xs text-cw-text-3">{products.pass.credits} of these are part of the <Link to="/profile?tab=premium" className="underline">Premium pass</Link>.</p>
        </>
      )}
      {paying && <PayModal product={product} price={price} listingId={listing.id} mode={mode} title={listing.is_quick ? 'Mark as urgent' : 'Boost this post'} onClose={() => setPaying(false)}>{text}</PayModal>}
    </section>
  );
}
