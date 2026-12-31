import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CircleCheck, CircleX, Hourglass } from 'lucide-react';
import { EmptyState } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

const TRIES = 20;
const GAP_MS = 3000;

/** Cashfree sends people here after paying. It may be a browser in which they are not signed in. */
export default function PaymentReturn() {
  const { user, loading } = useAuth();
  const [params] = useSearchParams();
  const id = params.get('purchase');
  const [purchase, setPurchase] = useState(null);
  const [tries, setTries] = useState(0);
  const status = purchase?.status;
  const waiting = Boolean(user && id) && tries < TRIES && (!status || status === 'created');

  useEffect(() => {
    if (!waiting) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      const found = await api.payments.check(id).catch(() => null);
      if (!active) return;
      if (found) setPurchase(found.purchase);
      setTries((n) => n + 1);
    }, tries ? GAP_MS : 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [waiting, id, tries]);

  if (loading) return null;
  const back = purchase?.listing_id ? `/listings/${purchase.listing_id}` : '/profile?tab=premium';
  const Back = <Link to={back} className="btn-primary">{purchase?.listing_id ? 'Open your post' : 'Open Premium'}</Link>;
  let view;
  if (!user || !id) view = <EmptyState icon={CircleCheck} title="You can close this page">Go back to where you use SkillBridge. What you bought appears there, usually within a minute.</EmptyState>;
  else if (status === 'paid') view = <EmptyState icon={CircleCheck} title="Payment received" action={Back}>{purchase.product === 'pass' ? 'Your Premium pass is active.' : `“${purchase.title}” is now at the top.`}</EmptyState>;
  else if (['refunding', 'refunded'].includes(status)) view = <EmptyState icon={CircleX} title="Your money is going back" action={Back}>The post was already closed or promoted when the payment arrived. The full amount goes back to the account or card you paid with.</EmptyState>;
  else if (status === 'expired') view = <EmptyState icon={CircleX} title="You were not charged" action={Back}>The payment was not completed in time. You can try again.</EmptyState>;
  else if (waiting) view = <EmptyState icon={Hourglass} title="Checking your payment">This usually takes a few seconds.</EmptyState>;
  else view = <EmptyState icon={Hourglass} title="No payment has arrived yet" action={Back}>If you stopped before paying, nothing was charged. If you paid, it can take a few minutes, and what you bought then starts by itself.</EmptyState>;
  return <div className="mx-auto max-w-lg py-10" aria-live="polite">{view}</div>;
}
