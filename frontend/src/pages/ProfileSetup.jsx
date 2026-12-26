import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import SkillsInput, { POPULAR_SKILLS } from '../components/SkillsInput';
import { Field } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';

/**
 * First steps for a new student.
 * @author = kruthinraj
 * @date = 2026-08-27
 */

export default function ProfileSetup() {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ full_name: user?.full_name ?? '', bio: user?.bio ?? '', skills_offered: user?.skills_offered ?? [], skills_wanted: user?.skills_wanted ?? [] });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value?.target ? value.target.value : value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { user: updated } = await api.users.updateMe({ ...form, full_name: form.full_name.trim(), bio: form.bio.trim() });
      setUser(updated);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-4xl font-extrabold">Welcome to SkillBridge</h1>
      <p className="mt-2 text-cw-text-2">Tell other students who you are. Only your name is needed, and you can change everything later.</p>
      <form onSubmit={submit} className="card mt-6 space-y-5 sm:!p-7">
        <Field label="Full name"><input className="field" required minLength={2} maxLength={80} autoComplete="name" value={form.full_name} onChange={set('full_name')} /></Field>
        <SkillsInput label="What can you help with?" hint="Press Enter after each skill." placeholder="Python" value={form.skills_offered} onChange={set('skills_offered')} suggestions={POPULAR_SKILLS} />
        <SkillsInput label="What do you want to learn?" hint="We use both lists to find students you can swap skills with." placeholder="Figma" value={form.skills_wanted} onChange={set('skills_wanted')} suggestions={POPULAR_SKILLS} />
        <Field label="About you (optional)"><textarea className="field" rows={3} maxLength={500} value={form.bio} onChange={set('bio')} /></Field>
        {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
        <button type="submit" disabled={saving} className="btn-primary w-full">{saving ? 'Saving…' : 'Finish'}</button>
        <Link to="/" className="block py-2 text-center text-sm font-semibold text-cw-text-2 hover:underline">Skip for now</Link>
      </form>
    </div>
  );
}
