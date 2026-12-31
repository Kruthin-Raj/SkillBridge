import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, SearchX, SlidersHorizontal, Zap } from 'lucide-react';
import ExampleNote from '../components/ExampleNote';
import ListingCard, { ListingGrid, ListingGridSkeleton } from '../components/ListingCard';
import ModeToggle from '../components/ModeToggle';
import { EmptyState, ErrorState, Field, MODES, PageHeading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../hooks/usePosts';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { CATEGORIES, categoriesOf } from '../lib/categories';
import { isBoosted } from '../lib/format';
import { scoreFuzzyMatch } from '../utils/fuzzySearch';

const SORTS = {
  newest: ['Newest first', (a, b) => new Date(b.created_at) - new Date(a.created_at)],
  deadline: ['Deadline soonest', (a, b) => new Date(a.deadline || '9999') - new Date(b.deadline || '9999')],
  high: ['Highest budget', (a, b) => (b.budget || 0) - (a.budget || 0)],
  low: ['Lowest budget', (a, b) => (a.budget || Infinity) - (b.budget || Infinity)],
  rating: ['Best rated poster', (a, b) => (b.owner?.rating_average || 0) - (a.owner?.rating_average || 0)],
};
const DUE = { 3: 'Within 3 days', 7: 'Within a week', 30: 'Within a month' };

/** Open posts from the student's college. Filters live in the address, so a filtered page can be shared or bookmarked. */
export default function Browse() {
  const { user, loading, college } = useAuth();
  const { posts: listings, error, load } = usePosts();
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);

  const get = (key) => params.get(key) || '';
  const mode = get('mode') in MODES ? get('mode') : '';
  const sort = get('sort') in SORTS ? get('sort') : 'newest';
  const [q, category, min, max, due] = ['q', 'category', 'min', 'max', 'due'].map(get);

  const set = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true }
    );
  const clear = () => setParams(mode ? { mode } : {}, { replace: true });

  useLiveRefresh(load, { intervalMs: 120000, enabled: Boolean(user) });

  const shown = useMemo(() => {
    const before = due in DUE ? Date.now() + Number(due) * 86400000 : null;
    const matches = (listings ?? [])
      .filter(
        (l) =>
          (!mode || l.mode === mode) &&
          (!category || categoriesOf(l).includes(category)) &&
          (!min || (l.budget ?? 0) >= Number(min)) &&
          (!max || (l.budget != null && l.budget <= Number(max))) &&
          (!before || (l.deadline && new Date(l.deadline).getTime() <= before))
      )
      .sort(SORTS[sort][1]);
    // Unless another order was chosen, boosted posts come first
    if (!params.get('sort')) matches.sort((a, b) => isBoosted(b) - isBoosted(a));
    if (!q.trim()) return matches;
    const text = (l) => [l.title, l.description, ...(l.tags ?? []), l.skill_offered, l.skill_wanted, l.owner?.full_name].filter(Boolean).join(' ');
    const scored = matches.map((l) => [l, scoreFuzzyMatch(q, text(l))]).filter(([, score]) => score >= 0.55);
    // A search shows the closest match first, unless a sort was chosen
    if (!params.get('sort')) scored.sort((a, b) => b[1] - a[1]);
    return scored.map(([l]) => l);
  }, [listings, mode, category, min, max, due, sort, q, params]);

  const active = [category, min, max, due].filter(Boolean).length;

  return (
    <div>
      <PageHeading
        title="Browse posts"
        action={(
          <div className="flex flex-wrap gap-2">
            <Link to="/quick" className="btn-sun"><Zap className="h-4 w-4" /> Quick Picks</Link>
            <Link to={user ? '/new' : '/login'} className="btn-primary"><Plus className="h-4 w-4" /> Create a post</Link>
          </div>
        )}
      >
        {college ? `Paid tasks, skill swaps and teams from ${[college.name, college.campus].filter(Boolean).join(', ')}.` : 'Paid tasks, skill swaps and teams from verified students.'}
      </PageHeading>

      {!user && !loading && <ExampleNote className="mb-5" />}

      <ModeToggle withAll mode={mode} onChange={(m) => set('mode', m)} />

      <div className="mt-4 flex flex-wrap gap-3">
        <div className="relative min-w-[14rem] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cw-text-3" aria-hidden="true" />
          <input type="search" className="field pl-9" aria-label="Filter these posts" placeholder="Filter by title, skill or tag" value={q} onChange={(e) => set('q', e.target.value)} />
        </div>
        <select aria-label="Sort posts" className="field w-auto flex-1 sm:flex-none" value={sort} onChange={(e) => set('sort', e.target.value)}>
          {Object.entries(SORTS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((v) => !v)} className="btn-ghost lg:hidden">
          <SlidersHorizontal className="h-4 w-4" /> Filters{active > 0 && ` (${active})`}
        </button>
      </div>

      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[15rem_1fr]">
        <aside aria-label="Filters" className={`card space-y-5 lg:sticky lg:top-24 lg:block ${showFilters ? '' : 'hidden'}`}>
          <fieldset>
            <legend className="label">Category</legend>
            <div className="grid grid-cols-2 gap-1 lg:grid-cols-1">
              {[{ key: '', label: 'All categories' }, ...CATEGORIES].map(({ key, label, icon: Icon }) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => set('category', key)}
                  className={`flex min-h-[2.25rem] items-center gap-2 rounded-lg px-2.5 text-left text-sm font-medium ${category === key ? 'bg-ink text-white dark:bg-sun dark:text-ink' : 'text-cw-text-2 hover:bg-cw-bg-alt'}`}
                >
                  {Icon && <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />} {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="label">Budget (₹)</legend>
            <div className="flex items-center gap-2">
              <input type="number" min="0" inputMode="numeric" aria-label="Lowest budget" placeholder="Min" value={min} onChange={(e) => set('min', e.target.value)} className="field" />
              <span aria-hidden="true">–</span>
              <input type="number" min="0" inputMode="numeric" aria-label="Highest budget" placeholder="Max" value={max} onChange={(e) => set('max', e.target.value)} className="field" />
            </div>
          </fieldset>
          <Field label="Deadline">
            <select className="field" value={due} onChange={(e) => set('due', e.target.value)}>
              <option value="">Any time</option>
              {Object.entries(DUE).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </Field>
          {active > 0 && <button type="button" onClick={clear} className="btn-ghost w-full">Clear filters</button>}
        </aside>

        <div>
          {error && <div className="mb-4"><ErrorState message={error} onRetry={load} /></div>}
          {listings === null ? (
            <ListingGridSkeleton />
          ) : (
            <>
              <p className="mb-3 text-sm font-semibold text-cw-text-2" aria-live="polite">{shown.length} {shown.length === 1 ? 'post' : 'posts'}</p>
              {shown.length > 0 && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((l) => <ListingCard key={l.id} listing={l} />)}</div>}
              {shown.length === 0 && !error && (
                <EmptyState
                  icon={SearchX}
                  title={active || q ? 'No posts match these filters' : 'Nothing is open here yet'}
                  action={active || q ? <button type="button" onClick={clear} className="btn-primary">Clear filters</button> : <Link to={user ? '/new' : '/register'} className="btn-primary">Create the first post</Link>}
                >
                  {active || q ? 'Try a wider budget, another category or fewer words.' : 'Post what you need and other students will see it here.'}
                </EmptyState>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
