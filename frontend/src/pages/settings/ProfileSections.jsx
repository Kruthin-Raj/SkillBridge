import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Camera, FolderOpen, Plus, Star, Trash2 } from 'lucide-react';
import ReviewList from '../../components/ReviewList';
import SkillsInput, { POPULAR_SKILLS } from '../../components/SkillsInput';
import { Avatar, EmptyState, ErrorState, Field, ListSkeleton, Stars, Tabs } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api } from '../../lib/api';
import { compressImage } from '../../utils/imageCompressor';
import { Section, useSave } from './shared';

const YEARS = ['1st year', '2nd year', '3rd year', '4th year', '5th year', 'Postgraduate', 'PhD'];

function Photo() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const input = useRef(null);
  const [busy, setBusy] = useState(false);

  const save = async (work, message) => {
    setBusy(true);
    try {
      const { user: updated } = await api.users.updateAvatar(await work());
      setUser(updated);
      toast(message);
    } catch (err) {
      toast(err.message || 'Could not use that picture', 'error');
    } finally {
      setBusy(false);
    }
  };
  const choose = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) save(() => compressImage(file, 100), 'Photo updated');
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar user={user} size="lg" />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => input.current.click()} className="btn-ghost"><Camera className="h-4 w-4" /> {busy ? 'Saving…' : 'Change photo'}</button>
        {user.avatar_url && <button type="button" disabled={busy} onClick={() => save(async () => '', 'Photo removed')} className="btn-ghost text-red-700">Remove</button>}
      </div>
      <input ref={input} type="file" accept="image/*" onChange={choose} className="hidden" />
    </div>
  );
}

export function ProfileSection({ details, setDetails }) {
  const { user, setUser, college } = useAuth();
  const { save, saving } = useSave();
  const [form, setForm] = useState({
    full_name: user.full_name ?? '',
    bio: user.bio ?? '',
    skills_offered: user.skills_offered ?? [],
    skills_wanted: user.skills_wanted ?? [],
    headline: details.headline,
    department: details.department,
    study_year: details.study_year,
  });
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value?.target ? value.target.value : value }));

  const submit = (event) => {
    event.preventDefault();
    const { headline, department, study_year, ...basics } = form;
    save(async () => {
      const { user: updated } = await api.users.updateMe({ ...basics, full_name: basics.full_name.trim(), bio: basics.bio.trim() });
      setUser(updated);
      setDetails((await api.users.saveDetails({ headline, department, study_year })).details);
    }, 'Profile saved');
  };

  return (
    <Section title="Profile" text="This is what other students see before they choose to work with you.">
      <Photo />
      {college && (
        <p className="mt-5 rounded-lg bg-cw-bg-alt px-4 py-3 text-sm">
          <strong>{[college.name, college.campus].filter(Boolean).join(', ')}</strong>
          <span className="block text-cw-text-2">You see posts and students from here, and only they see you. {college.campus && <>Wrong campus? <Link to="/support" className="font-semibold underline">Ask support to change it</Link>.</>}</span>
        </p>
      )}
      <form onSubmit={submit} className="mt-6 space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name"><input className="field" required minLength={2} maxLength={80} autoComplete="name" value={form.full_name} onChange={set('full_name')} /></Field>
          <Field label="Headline"><input className="field" maxLength={90} placeholder="Poster designer and Figma tutor" value={form.headline} onChange={set('headline')} /></Field>
          <Field label="Department"><input className="field" maxLength={60} placeholder="Computer Science" value={form.department} onChange={set('department')} /></Field>
          <Field label="Year">
            <select className="field" value={form.study_year} onChange={set('study_year')}>
              <option value="">Prefer not to say</option>
              {YEARS.map((y) => <option key={y}>{y}</option>)}
            </select>
          </Field>
        </div>
        <Field label="About you" hint={`${form.bio.length} of 500 characters`}>
          <textarea className="field" rows={4} maxLength={500} placeholder="What you study, what you enjoy making, and how you like to work" value={form.bio} onChange={set('bio')} />
        </Field>
        <SkillsInput label="Skills you can offer" hint="Press Enter after each skill. These are used to find your matches." placeholder="Python" value={form.skills_offered} onChange={set('skills_offered')} suggestions={POPULAR_SKILLS} />
        <SkillsInput label="Skills you want to learn" placeholder="Figma" value={form.skills_wanted} onChange={set('skills_wanted')} suggestions={POPULAR_SKILLS} />
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save profile'}</button>
      </form>
    </Section>
  );
}

/** Adds, edits and removes entries in a short list. */
function useRows(initial, blank) {
  const [rows, setRows] = useState(initial);
  return {
    rows,
    add: () => setRows((r) => [...r, { ...blank }]),
    remove: (i) => setRows((r) => r.filter((_, n) => n !== i)),
    edit: (i, key) => (e) => setRows((r) => r.map((row, n) => (n === i ? { ...row, [key]: e.target.value } : row))),
  };
}

export function PortfolioSection({ details, setDetails }) {
  const { save, saving } = useSave();
  const projects = useRows(details.portfolio, { title: '', description: '', url: '' });
  const links = useRows(details.links, { label: '', url: '' });

  const submit = (event) => {
    event.preventDefault();
    save(async () => setDetails((await api.users.saveDetails({ portfolio: projects.rows, links: links.rows })).details), 'Portfolio saved');
  };

  return (
    <Section title="Portfolio and links" text="Show your best work. Links open in a new tab on your public profile.">
      <form onSubmit={submit} className="space-y-8">
        <div>
          <h3 className="font-bold">Projects</h3>
          {projects.rows.length === 0 && <div className="mt-3"><EmptyState icon={FolderOpen} title="No projects yet">Add a design, website, video or anything else you made.</EmptyState></div>}
          <ul className="mt-3 space-y-4">
            {projects.rows.map((p, i) => (
              <li key={i} className="space-y-3 rounded-xl border border-cw-border p-4">
                <div className="flex items-end gap-2">
                  <Field label="Project name" className="flex-1"><input className="field" required minLength={2} maxLength={80} value={p.title} onChange={projects.edit(i, 'title')} /></Field>
                  <button type="button" aria-label={`Remove project ${p.title}`} onClick={() => projects.remove(i)} className="icon-btn text-red-700"><Trash2 className="h-4 w-4" /></button>
                </div>
                <Field label="What you did"><textarea className="field" rows={2} maxLength={300} value={p.description} onChange={projects.edit(i, 'description')} /></Field>
                <Field label="Link (optional)"><input className="field" type="url" pattern="https?://.+" title="Start with https://" maxLength={300} placeholder="https://" value={p.url} onChange={projects.edit(i, 'url')} /></Field>
              </li>
            ))}
          </ul>
          {projects.rows.length < 8 && <button type="button" onClick={projects.add} className="btn-ghost mt-3"><Plus className="h-4 w-4" /> Add a project</button>}
        </div>

        <div>
          <h3 className="font-bold">Links</h3>
          <ul className="mt-3 space-y-3">
            {links.rows.map((l, i) => (
              <li key={i} className="flex flex-wrap items-end gap-2">
                <Field label="Name" className="w-full sm:w-40"><input className="field" required maxLength={30} placeholder="GitHub" value={l.label} onChange={links.edit(i, 'label')} /></Field>
                <Field label="Address" className="min-w-0 flex-1"><input className="field" type="url" required pattern="https?://.+" title="Start with https://" maxLength={300} placeholder="https://" value={l.url} onChange={links.edit(i, 'url')} /></Field>
                <button type="button" aria-label={`Remove link ${l.label}`} onClick={() => links.remove(i)} className="icon-btn text-red-700"><Trash2 className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
          {links.rows.length < 5 && <button type="button" onClick={links.add} className="btn-ghost mt-3"><Plus className="h-4 w-4" /> Add a link</button>}
        </div>
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save portfolio'}</button>
      </form>
    </Section>
  );
}

export function ReviewsSection({ reviews, error, onRetry }) {
  const { user } = useAuth();
  const [side, setSide] = useState('received');
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!reviews) return <ListSkeleton />;
  const list = reviews[side];
  return (
    <Section title="Reviews" text="Ratings from finished tasks, swaps and teams.">
      <div className="mb-5 flex items-center gap-4 rounded-xl bg-cw-bg-alt p-4">
        <span className="font-display text-4xl font-extrabold">{user.rating_count ? Number(user.rating_average).toFixed(1) : '–'}</span>
        <span>
          <Stars rating={user.rating_average} />
          <span className="block text-sm text-cw-text-2">{user.rating_count || 0} {user.rating_count === 1 ? 'review' : 'reviews'} received</span>
        </span>
      </div>
      <Tabs label="Reviews" value={side} onChange={setSide} items={[{ key: 'received', label: 'About you', count: reviews.received.length }, { key: 'given', label: 'Written by you', count: reviews.given.length }]} />
      <div className="mt-4">
        {list.length ? <ReviewList reviews={list} given={side === 'given'} /> : <EmptyState icon={Star} title="No reviews yet">{side === 'received' ? 'Finish a task or swap to get your first one.' : 'You can review people once your work together is finished.'}</EmptyState>}
      </div>
    </Section>
  );
}
