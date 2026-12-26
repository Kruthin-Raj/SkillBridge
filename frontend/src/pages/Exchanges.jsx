import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Repeat2, Sparkles } from 'lucide-react';
import ListingCard, { ListingGrid, ListingGridSkeleton } from '../components/ListingCard';
import { Avatar, EmptyState, ErrorState, Field, PageHeading, StatusBadge } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';

/**
 * Skill matches and swap requests.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

export default function Exchanges() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // { id, message }
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [{ matches, hint }, { exchanges }] = await Promise.all([api.exchanges.matches(), api.exchanges.mine()]);
      setData({ matches, hint, exchanges });
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const run = async (action, message) => {
    setBusy(true);
    try {
      await action();
      toast(message);
      setEditing(null);
      await load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const editProfile = <Link to="/profile" className="btn-primary">Update your skills</Link>;
  return (
    <div>
      <PageHeading title="Your matches">Swaps that fit your skills. In a two-way match you can each teach what the other wants to learn.</PageHeading>
      {error && <div className="mb-4"><ErrorState message={error} onRetry={load} /></div>}
      {!data && !error && <ListingGridSkeleton count={3} />}
      {data && (
        <>
          {data.exchanges.length > 0 && (
            <section className="mb-10">
              <h2 className="mb-3 text-xl font-bold">Swap requests</h2>
              <ul className="space-y-3">
                {data.exchanges.map((x) => {
                  const received = x.owner_id === user.id;
                  const isEditing = editing?.id === x.id;
                  return (
                    <li key={x.id} className="card !p-4">
                      <div className="flex flex-wrap items-start gap-3">
                        <Avatar user={x.other_user} className="!h-10 !w-10" />
                        <div className="min-w-0 flex-1 basis-56">
                          <p className="text-sm text-cw-text-3">{received ? 'From' : 'To'} <strong className="text-cw-text-1">{x.other_user?.full_name || 'Student'}</strong></p>
                          <Link to={`/listings/${x.listing_id}`} className="block truncate font-bold hover:underline">{x.listing?.title || 'Open post'}</Link>
                          {!isEditing && <p className="mt-1 break-words text-sm">{x.message}{x.is_edited && <span className="text-xs text-cw-text-3"> (edited)</span>}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={x.status} />
                          {received && x.status === 'pending' && <button type="button" disabled={busy} onClick={() => run(() => api.exchanges.accept(x.id), 'Swap accepted')} className="btn-primary">Accept</button>}
                          {!received && x.status === 'pending' && !isEditing && <button type="button" onClick={() => setEditing({ id: x.id, message: x.message || '' })} className="btn-ghost">Edit</button>}
                        </div>
                      </div>
                      {isEditing && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            run(() => api.exchanges.edit(x.id, editing.message.trim()), 'Message updated');
                          }}
                          className="mt-3 space-y-3 border-t border-cw-border pt-3"
                        >
                          <Field label="Your message"><textarea rows={2} required minLength={5} maxLength={500} value={editing.message} onChange={(e) => setEditing({ ...editing, message: e.target.value })} className="field" /></Field>
                          <div className="flex gap-2">
                            <button type="submit" disabled={busy} className="btn-primary">Save</button>
                            <button type="button" onClick={() => setEditing(null)} className="btn-ghost">Cancel</button>
                          </div>
                        </form>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          <section>
            <h2 className="mb-3 text-xl font-bold">Suggested swaps</h2>
            {data.matches.length > 0 ? (
              <ListingGrid>{data.matches.map(({ listing, score }) => <ListingCard key={listing.id} listing={listing} note={score === 2 ? 'Two-way match' : undefined} />)}</ListingGrid>
            ) : (
              <EmptyState icon={data.hint ? Sparkles : Repeat2} title={data.hint ? 'Add your skills to get matches' : 'No matches right now'} action={editProfile}>
                {data.hint || 'Add more skills to your profile, or post a swap so others can find you.'}
              </EmptyState>
            )}
          </section>
        </>
      )}
    </div>
  );
}
