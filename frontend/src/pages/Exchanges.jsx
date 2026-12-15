import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import ListingCard from '../components/ListingCard';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

/**
 * React page component for Exchanges view.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

export default function Exchanges() {
  const { user } = useAuth();
  const [matches, setMatches] = useState([]);
  const [exchanges, setExchanges] = useState([]);
  const [hint, setHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editMessage, setEditMessage] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [matchData, exchangeData] = await Promise.all([
        api.exchanges.matches(),
        api.exchanges.mine(),
      ]);
      setMatches(matchData.matches);
      setHint(matchData.hint || '');
      setExchanges(exchangeData.exchanges);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const accept = async (id) => {
    setError('');
    try {
      await api.exchanges.accept(id);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const startEdit = (exchange) => {
    setError('');
    setEditingId(exchange.id);
    setEditMessage(exchange.message || '');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditMessage('');
  };

  const saveEdit = async (event, id) => {
    event.preventDefault();
    const trimmed = editMessage.trim();
    if (trimmed.length < 5) {
      setError('Message must be at least 5 characters.');
      return;
    }
    setSavingEdit(true);
    setError('');
    try {
      await api.exchanges.edit(id, trimmed);
      setEditingId(null);
      setEditMessage('');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  if (loading) return <p className="text-sm text-cw-text-3">Finding matches…</p>;

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-bold">Your matches</h1>
        <p className="mt-1 text-sm text-cw-text-2">
          Students whose skills line up with yours. A two-way match means you can teach each
          other directly.
        </p>

        {error && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}

        {hint && <p className="card mt-4 text-sm text-cw-text-2">{hint}</p>}

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {matches.map(({ listing, score }) => (
            <div key={listing.id} className="relative">
              <span
                className={`absolute right-3 top-3 z-10 rounded-full px-2 py-0.5 text-xs font-semibold ${
                  score === 2 ? 'bg-emerald-100 text-emerald-800' : 'bg-cw-bg-alt text-cw-text-2 border border-cw-border'
                }`}
              >
                {score === 2 ? 'Two-way match' : 'Partial match'}
              </span>
              <ListingCard listing={listing} />
            </div>
          ))}
        </div>

        {!hint && matches.length === 0 && (
          <p className="card mt-4 text-sm text-cw-text-2">
            No matches right now. Try adding more skills to your profile.
          </p>
        )}
      </section>

      <section>
        <h2 className="text-xl font-bold">Swap requests</h2>

        <ul className="mt-4 space-y-3">
          {exchanges.map((exchange) => {
            const isOwner = user?.id && exchange.owner_id === user.id;
            const isProposer = user?.id && exchange.proposer_id === user.id;
            const isEditing = editingId === exchange.id;

            return (
              <li key={exchange.id} className="card space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="mr-auto min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          isOwner
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                            : 'bg-cw-accent/10 text-cw-accent border border-cw-accent/20'
                        }`}
                      >
                        {isOwner ? 'Received Proposal' : 'Your Proposal'}
                      </span>
                      {exchange.other_user?.full_name && (
                        <span className="text-xs font-medium text-cw-text-2">
                          {isOwner ? `From ${exchange.other_user.full_name}` : `To ${exchange.other_user.full_name}`}
                        </span>
                      )}
                    </div>

                    {!isEditing && (
                      <p className="text-sm text-cw-text-1 break-words">
                        {exchange.message}
                        {exchange.is_edited && (
                          <span className="ml-1.5 text-[11px] italic text-cw-text-3">(edited)</span>
                        )}
                      </p>
                    )}

                    <p className="text-xs text-cw-text-3">
                      <Link
                        to={`/listings/${exchange.listing_id}`}
                        className="text-cw-accent hover:underline font-medium"
                      >
                        {exchange.listing?.title || `Listing ${exchange.listing_id}`}
                      </Link>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <span className="chip capitalize">{exchange.status}</span>
                    {isOwner && exchange.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() => accept(exchange.id)}
                        className="btn-primary py-1 px-3 text-xs"
                      >
                        Accept
                      </button>
                    )}
                    {isProposer && exchange.status === 'pending' && !isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(exchange)}
                        className="btn-ghost py-1 px-3 text-xs border border-cw-border font-semibold hover:text-cw-accent"
                      >
                        Edit
                      </button>
                    )}
                  </div>
                </div>

                {isProposer && isEditing && (
                  <form onSubmit={(e) => saveEdit(e, exchange.id)} className="space-y-2 border-t border-cw-border pt-3">
                    <label htmlFor={`edit-exchange-${exchange.id}`} className="label text-xs">
                      Edit your swap proposal message
                    </label>
                    <textarea
                      id={`edit-exchange-${exchange.id}`}
                      rows={2}
                      required
                      minLength={5}
                      maxLength={500}
                      value={editMessage}
                      onChange={(e) => setEditMessage(e.target.value)}
                      className="field text-sm"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={cancelEdit}
                        disabled={savingEdit}
                        className="btn-ghost py-1 px-3 text-xs"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingEdit}
                        className="btn-primary py-1 px-3 text-xs"
                      >
                        {savingEdit ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </form>
                )}
              </li>
            );
          })}
          {exchanges.length === 0 && (
            <li className="card text-sm text-cw-text-2">No swap requests yet.</li>
          )}
        </ul>
      </section>
    </div>
  );
}
