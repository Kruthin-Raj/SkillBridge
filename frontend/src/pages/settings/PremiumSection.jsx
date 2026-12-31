import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, Rocket, X } from 'lucide-react';
import PayModal from '../../components/PayModal';
import { ErrorState, Field, ListSkeleton, StatusBadge } from '../../components/ui';
import { usePremiumConfig } from '../../hooks/usePremiumConfig';
import { api } from '../../lib/api';
import { COVERS } from '../../lib/covers';
import { formatDate, formatINR } from '../../lib/format';
import { Section, useSave } from './shared';

const RENEW_MS = 7 * 24 * 60 * 60 * 1000;

function Extras({ details, setDetails }) {
  const { save, saving } = useSave();
  const [word, setWord] = useState('');
  const words = details.alert_words;
  const change = (patch, message) => save(async () => setDetails((await api.users.saveDetails(patch)).details), message);
  const add = async (event) => {
    event.preventDefault();
    const clean = word.trim();
    if (words.some((w) => w.toLowerCase() === clean.toLowerCase())) return setWord('');
    if (await change({ alert_words: [...words, clean] }, 'Word added')) setWord('');
    return undefined;
  };
  return (
    <>
      <Section title="Words to watch" text="You are told about every new post with one of these words in it.">
        {words.length > 0 && (
          <ul className="mb-4 flex flex-wrap gap-2">
            {words.map((w) => (
              <li key={w} className="chip !pr-1 text-sm">{w}<button type="button" disabled={saving} aria-label={`Remove ${w}`} onClick={() => change({ alert_words: words.filter((x) => x !== w) })} className="flex h-8 w-8 items-center justify-center"><X className="h-4 w-4" /></button></li>
            ))}
          </ul>
        )}
        {words.length < 10 && (
          <form onSubmit={add} className="flex max-w-md items-end gap-2">
            <Field label="New word" className="min-w-0 flex-1"><input required minLength={2} maxLength={30} value={word} onChange={(e) => setWord(e.target.value)} placeholder="poster" className="field" /></Field>
            <button type="submit" disabled={saving} className="btn-primary">Add</button>
          </form>
        )}
      </Section>
      <Section title="Profile colour" text="The colour at the top of your public profile.">
        <div role="group" aria-label="Profile colour" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COVERS.map(([key, label, look]) => (
            <button key={label} type="button" disabled={saving} aria-pressed={details.cover === key} onClick={() => change({ cover: key }, 'Colour saved')} className={`overflow-hidden rounded-xl border-2 text-left text-sm font-semibold ${details.cover === key ? 'border-cw-accent' : 'border-cw-border hover:border-cw-line'}`}>
              <span className={`halftone block h-12 ${look}`} />
              <span className="flex items-center justify-between px-3 py-2">{label}{details.cover === key && <Check className="h-4 w-4 text-cw-accent" aria-hidden="true" />}</span>
            </button>
          ))}
        </div>
      </Section>
    </>
  );
}

/** The pass, what is in it and what was bought. */
export default function PremiumSection({ details, setDetails }) {
  const { products, mode } = usePremiumConfig();
  const [mine, setMine] = useState(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const load = useCallback(() => {
    setError('');
    api.payments.mine().then(setMine).catch((err) => setError(err.message));
  }, []);
  useEffect(load, [load]);
  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!mine || !products.pass) return <ListSkeleton rows={2} className="h-40" />;

  const { price, days, credits } = products.pass;
  const active = Boolean(mine.premium_until);
  const canBuy = !active || new Date(mine.premium_until) - Date.now() < RENEW_MS;
  const benefits = [
    `${credits} free boosts or urgent marks (${formatINR(products.boost.price)} and ${formatINR(products.urgent.price)} each without the pass)`,
    'Be told when a new post has one of your words in it, such as “poster”',
    'See how many classmates opened your profile',
    'Choose the colour of your profile',
    'Have 6 quick tasks at once instead of 3',
  ];
  return (
    <div className="space-y-6">
      <Section title="Premium pass" text={active ? `Active until ${formatDate(mine.premium_until)}. It ends by itself.` : `${formatINR(price)} for ${days} days. It ends by itself, with no subscription.`}>
        {active && (
          <dl className="mb-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-lg bg-cw-bg-alt p-4"><dt className="flex items-center gap-2 text-sm text-cw-text-2"><Rocket className="h-4 w-4" aria-hidden="true" /> Free boosts left</dt><dd className="font-display text-3xl font-extrabold">{mine.credits}</dd></div>
            <div className="rounded-lg bg-cw-bg-alt p-4"><dt className="flex items-center gap-2 text-sm text-cw-text-2"><Eye className="h-4 w-4" aria-hidden="true" /> Classmates who opened your profile in the last 30 days</dt><dd className="font-display text-3xl font-extrabold">{mine.views}</dd></div>
          </dl>
        )}
        <ul className="space-y-2">
          {benefits.map((b) => <li key={b} className="flex gap-2 text-sm"><Check className="mt-0.5 h-4 w-4 shrink-0 text-cw-accent" aria-hidden="true" /> {b}</li>)}
        </ul>
        {canBuy && <button type="button" onClick={() => setPaying(true)} className="btn-primary mt-5">{active ? 'Renew' : 'Get the pass'} for {formatINR(price)}</button>}
        <p className="mt-4 text-sm text-cw-text-3">Posting, bidding, chat, reviews and phone notifications are free for everybody.</p>
      </Section>
      {active && <Extras details={details} setDetails={setDetails} />}
      {mine.purchases.length > 0 && (
        <Section title="What you bought">
          <ul className="divide-y divide-cw-border">
            {mine.purchases.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="font-semibold">{p.name}</p>
                  {p.title && <p className="truncate text-cw-text-2">{p.listing_id ? <Link to={`/listings/${p.listing_id}`} className="hover:underline">{p.title}</Link> : p.title}</p>}
                  <p className="text-cw-text-3">{formatDate(p.paid_at)}</p>
                </div>
                <div className="shrink-0 text-right"><p className="font-bold tabular-nums">{p.amount ? formatINR(p.amount) : 'Free'}</p>{p.status !== 'paid' && <StatusBadge status={p.status} />}</div>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {paying && <PayModal product="pass" price={price} mode={mode} title="Premium pass" onClose={() => setPaying(false)}>{days} days of everything in the list. {active && 'The new days start when the current ones end.'}</PayModal>}
    </div>
  );
}
