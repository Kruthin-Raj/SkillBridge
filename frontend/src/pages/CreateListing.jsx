import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePlus, X } from 'lucide-react';
import ListingCard from '../components/ListingCard';
import ModeToggle from '../components/ModeToggle';
import SkillsInput from '../components/SkillsInput';
import { Field, MODES, PageHeading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { CATEGORIES } from '../lib/categories';
import { compressImage } from '../utils/imageCompressor';

/**
 * React page component for CreateListing view.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const EMPTY = { title: '', description: '', tags: [], budget: '', deadline: '', skill_offered: '', skill_wanted: '', people_required: '1' };
const COPY = {
  freelance: ['Design a poster for our tech fest', 'What needs doing, the size or length, and what you will provide'],
  exchange: ['I can teach Python and want to learn Figma', 'Your level, how often you want to meet, and where'],
  team: ['Looking for 3 people for a hackathon', 'The event or project, the roles you need, and the time it takes'],
};
const BUDGETS = [200, 500, 1000, 2500];

const localDate = (days) => {
  const d = new Date(Date.now() + days * 86400000);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
/** The end of the chosen day, so a task due today is still open today. */
const endOfDay = (date) => new Date(`${date}T23:59:00`).toISOString();

export default function CreateListing() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const fileInput = useRef(null);
  const [mode, setMode] = useState(params.get('mode') in MODES ? params.get('mode') : 'freelance');
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value?.target ? value.target.value : value }));

  // "Post again" fills the form from an earlier post
  const from = params.get('from');
  useEffect(() => {
    if (!from) return;
    api.listings
      .get(from)
      .then(({ listing: l }) => {
        setMode(l.mode);
        setImage(l.image_url || '');
        setForm({
          ...EMPTY,
          title: l.title,
          description: l.description,
          tags: l.tags ?? [],
          budget: String(l.budget ?? ''),
          skill_offered: l.skill_offered ?? '',
          skill_wanted: l.skill_wanted ?? '',
          people_required: String(l.people_required ?? 1),
        });
      })
      .catch((err) => toast(err.message, 'error'));
  }, [from, toast]);

  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    try {
      setImage(await compressImage(file));
    } catch (err) {
      setError(err.message || 'Could not use that picture');
    }
  };

  const toggleCategory = (label) => {
    const on = form.tags.includes(label);
    if (!on && form.tags.length >= 10) return;
    set('tags')(on ? form.tags.filter((t) => t !== label) : [label, ...form.tags]);
  };

  const extras = useMemo(() => {
    if (mode === 'freelance') return { budget: Number(form.budget), deadline: form.deadline && endOfDay(form.deadline) };
    if (mode === 'team') return { people_required: Number(form.people_required), deadline: form.deadline && endOfDay(form.deadline) };
    return { skill_offered: form.skill_offered.trim(), skill_wanted: form.skill_wanted.trim() };
  }, [mode, form]);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const { listing } = await api.listings.create({ mode, title: form.title.trim(), description: form.description.trim(), tags: form.tags, image_url: image, ...extras });
      toast('Your post is live');
      navigate(`/listings/${listing.id}`);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  const deadlineField = (
    <Field label="Deadline"><input type="date" required min={localDate(0)} value={form.deadline} onChange={set('deadline')} className="field" /></Field>
  );
  const preview = {
    ...extras,
    id: 'preview',
    mode,
    status: 'open',
    title: form.title || COPY[mode][0],
    description: form.description || COPY[mode][1],
    tags: form.tags,
    image_url: image,
    skill_offered: extras.skill_offered || 'Your skill',
    skill_wanted: extras.skill_wanted || 'Their skill',
    created_at: new Date().toISOString(),
    owner: user,
  };

  return (
    <div>
      <PageHeading title="Create a post">Clear posts with a picture and a fair budget get answers sooner.</PageHeading>
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <form onSubmit={submit} className="card space-y-6 sm:!p-7">
          <div>
            <p className="label">What do you need?</p>
            <ModeToggle mode={mode} onChange={setMode} />
            <p className="mt-3 text-sm text-cw-text-2">Need something small in the next minutes or hours? <Link to="/quick?ask=1" className="font-bold text-cw-accent underline">Post a quick task</Link></p>
          </div>
          <Field label="Title" hint={`${form.title.length} of 120 characters`}><input required minLength={5} maxLength={120} value={form.title} onChange={set('title')} placeholder={COPY[mode][0]} className="field" /></Field>
          <Field label="Description"><textarea required minLength={10} maxLength={2000} rows={5} value={form.description} onChange={set('description')} placeholder={COPY[mode][1]} className="field" /></Field>

          {mode === 'freelance' && (
            <div className="grid gap-5 sm:grid-cols-2">
              <div>
                <Field label="Budget (₹)"><input type="number" inputMode="numeric" min={1} max={100000} step={1} required value={form.budget} onChange={set('budget')} className="field" /></Field>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {BUDGETS.map((b) => <button key={b} type="button" onClick={() => set('budget')(String(b))} className="chip min-h-[1.75rem] hover:border-cw-line">₹{b.toLocaleString('en-IN')}</button>)}
                </div>
              </div>
              {deadlineField}
            </div>
          )}
          {mode === 'exchange' && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Skill you can teach"><input required minLength={2} maxLength={40} value={form.skill_offered} onChange={set('skill_offered')} placeholder="Python" className="field" /></Field>
              <Field label="Skill you want to learn"><input required minLength={2} maxLength={40} value={form.skill_wanted} onChange={set('skill_wanted')} placeholder="Figma" className="field" /></Field>
            </div>
          )}
          {mode === 'team' && (
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="People you need"><input type="number" inputMode="numeric" min={1} max={100} required value={form.people_required} onChange={set('people_required')} className="field" /></Field>
              {deadlineField}
            </div>
          )}

          <fieldset>
            <legend className="label">Category</legend>
            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map(({ key, label, icon: Icon }) => (
                <button key={key} type="button" aria-pressed={form.tags.includes(label)} onClick={() => toggleCategory(label)} className={`chip-toggle ${form.tags.includes(label) ? 'chip-toggle-on' : ''}`}><Icon className="h-4 w-4" aria-hidden="true" /> {label}</button>
              ))}
            </div>
          </fieldset>
          <SkillsInput label="Tags (optional)" hint="Up to 10. Press Enter after each one." placeholder="poster" max={10} maxLength={30} value={form.tags} onChange={set('tags')} />

          <div>
            <p className="label">Picture (optional)</p>
            {image ? (
              <div className="relative overflow-hidden rounded-xl border border-cw-border">
                <img src={image} alt="Your chosen picture" className="max-h-60 w-full object-cover" />
                <button type="button" onClick={() => setImage('')} aria-label="Remove picture" className="absolute right-2 top-2 rounded-full bg-ink p-2 text-white"><X className="h-4 w-4" /></button>
              </div>
            ) : (
              <button type="button" onClick={() => fileInput.current.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-cw-border py-8 text-sm font-semibold text-cw-text-2 hover:border-cw-line"><ImagePlus className="h-6 w-6" /> Add a picture</button>
            )}
            <input ref={fileInput} type="file" accept="image/*" onChange={chooseImage} className="hidden" />
          </div>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>}
          <button type="submit" disabled={saving} className="btn-primary h-12 w-full text-base">{saving ? 'Posting…' : 'Publish post'}</button>
        </form>

        <aside aria-label="Preview" className="hidden lg:sticky lg:top-24 lg:block">
          <h2 className="mb-3 text-lg font-bold">Preview</h2>
          <div inert="" aria-hidden="true"><ListingCard listing={preview} /></div>
        </aside>
      </div>
    </div>
  );
}
