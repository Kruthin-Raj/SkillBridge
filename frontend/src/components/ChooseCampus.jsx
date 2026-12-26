import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';

/** Shown once, before anything else, to students of a college with several campuses. */
export default function ChooseCampus() {
  const { college, setCollege } = useAuth();
  const toast = useToast();
  const [campusId, setCampusId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { college: updated } = await api.users.chooseCampus(campusId);
      toast(`You are in ${updated.campus}`);
      setCollege(updated);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="text-4xl font-extrabold">Which campus are you at?</h1>
      <p className="mt-2 text-cw-text-2">{college.name} has more than one campus. You will only see posts and students from yours, and only they will see you.</p>
      <form onSubmit={submit} className="card mt-6 space-y-5 sm:!p-7">
        <fieldset>
          <legend className="label">Your campus</legend>
          <div className="space-y-2">
            {college.campuses.map(({ id, name }) => (
              <label key={id} className={`flex min-h-[3rem] cursor-pointer items-center gap-3 rounded-xl border-2 px-4 py-2 font-semibold ${campusId === id ? 'border-cw-accent bg-cw-bg-alt' : 'border-cw-border hover:bg-cw-bg-alt'}`}>
                <input type="radio" name="campus" required value={id} checked={campusId === id} onChange={() => setCampusId(id)} className="h-4 w-4 accent-current" />
                <MapPin className="h-4 w-4 shrink-0 text-cw-accent" aria-hidden="true" />
                <span className="min-w-0 break-words">{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <p className="text-sm text-cw-text-2">Choose carefully, because you cannot change this yourself later. If your campus is missing, <Link to="/support" className="font-semibold underline">contact support</Link>.</p>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={saving || !campusId} className="btn-primary w-full">{saving ? 'Saving…' : 'Confirm campus'}</button>
      </form>
    </div>
  );
}
