import { useState } from 'react';
import { Link } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { formatINR } from '../lib/format';
import ConfirmModal from './ConfirmModal';
import { PickButton } from './QuickCard';
import { Avatar } from './ui';

/** The price of a quick task. The student who pays can change it after talking. */
export function QuickPrice({ listing, isOwner, onAct }) {
  const [value, setValue] = useState(null);
  const canChange = isOwner && ['open', 'in_progress'].includes(listing.status);
  if (value === null) {
    return (
      <>
        <span className="font-display text-2xl">{formatINR(listing.budget)}</span>
        {canChange && <button type="button" onClick={() => setValue(String(listing.budget))} className="ml-2 min-h-[1.75rem] text-sm text-cw-accent underline">Change</button>}
      </>
    );
  }
  const save = (event) => {
    event.preventDefault();
    onAct(() => api.quick.setPrice(listing.id, Number(value)));
    setValue(null);
  };
  return (
    <form onSubmit={save} className="mt-1 flex flex-wrap items-center gap-2">
      <input type="number" inputMode="numeric" min={1} max={100000} step={1} required autoFocus aria-label="New price in rupees" className="field !w-24" value={value} onChange={(e) => setValue(e.target.value)} />
      <button type="submit" className="btn-primary">Save</button>
      <button type="button" onClick={() => setValue(null)} className="btn-ghost">Cancel</button>
    </form>
  );
}

/** Who has the quick task, and what this student can do about it. */
export default function QuickPanel({ listing, isOwner, isParticipant, isExpired, onAct, onReload }) {
  const [ending, setEnding] = useState(false);
  const picker = listing.assigned_users?.[0];
  const name = picker?.full_name || 'a student';

  if (listing.status === 'open') {
    if (isExpired) {
      return (
        <section className="card">
          <h2 className="text-lg font-bold">Time is up</h2>
          <p className="mt-1 text-sm text-cw-text-2">This task was not done in time, so nobody can pick it now.</p>
          {isOwner && <Link to={`/quick?from=${listing.id}`} className="btn-primary mt-4"><RotateCcw className="h-4 w-4" /> Post again</Link>}
        </section>
      );
    }
    return (
      <section className="card !border-2 !border-cw-line">
        <h2 className="text-lg font-bold">{isOwner ? 'Waiting for someone' : 'Can you do this now?'}</h2>
        <p className="mt-1 text-sm text-cw-text-2">{isOwner ? 'Classmates see it on Quick Picks. A higher price can help.' : 'Pick it and a private chat opens, where you agree on the details.'}</p>
        {!isOwner && <PickButton listing={listing} onFailed={onReload} className="mt-4 h-12 w-full text-base" />}
      </section>
    );
  }
  if (listing.status !== 'in_progress') return null;
  return (
    <section className="card">
      <div className="flex items-center gap-3">
        <Avatar user={picker} />
        <h2 className="min-w-0 break-words text-lg font-bold">{isParticipant && !isOwner ? 'You picked this task' : `Picked by ${name}`}</h2>
      </div>
      {isParticipant ? (
        <>
          <p className="mt-2 text-sm text-cw-text-2">{isOwner ? 'Agree on the details in the chat. If it does not work out, you can let somebody else take it.' : 'Agree on the details in the chat. If you cannot do it, give it back so somebody else can.'}</p>
          <button type="button" onClick={() => setEnding(true)} className="btn-ghost mt-4">{isOwner ? 'Let somebody else do it' : 'Give it back'}</button>
        </>
      ) : (
        <p className="mt-2 text-sm text-cw-text-2">If they give it back, it will be free on Quick Picks again.</p>
      )}
      {ending && (
        <ConfirmModal
          title={isOwner ? 'Let somebody else do it?' : 'Give this task back?'}
          message={isOwner ? `${name} loses the task and cannot pick it again. The chat closes.` : 'The chat closes and any classmate can pick the task.'}
          confirmText={isOwner ? 'Free the task' : 'Give it back'}
          onConfirm={() => onAct(() => api.quick.drop(listing.id))}
          onClose={() => setEnding(false)}
        />
      )}
    </section>
  );
}
