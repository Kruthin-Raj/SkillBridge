import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Briefcase, HandCoins, MessageSquareText, Plus, Repeat2, Sparkles, Star, Users } from 'lucide-react';
import ListingCard, { ListingGrid, ListingGridSkeleton } from '../components/ListingCard';
import { EmptyState, ErrorState, ModeBadge, QuickBadge } from '../components/ui';
import ExampleNote from '../components/ExampleNote';
import { useAuth } from '../context/AuthContext';
import { usePosts } from '../hooks/usePosts';
import { useQuickTasks } from '../hooks/useQuickTasks';
import QuickCard from '../components/QuickCard';
import { CATEGORIES, categoriesOf } from '../lib/categories';
import { postPath } from '../lib/demoPosts';
import { formatINR } from '../lib/format';

const WAYS = [
  { mode: 'freelance', icon: Briefcase, fill: 'bg-freelance', title: 'Earn from paid tasks', text: 'Post work with a budget, or bid on tasks other students need done.', action: 'See paid tasks' },
  { mode: 'exchange', icon: Repeat2, fill: 'bg-exchange', title: 'Swap skills for free', text: 'Teach what you know and learn what you want. No money changes hands.', action: 'Find a swap' },
  { mode: 'team', icon: Users, fill: 'bg-team', title: 'Build a team', text: 'Find people for hackathons, course projects and campus competitions.', action: 'Find a team' },
];

const REASONS = [
  { icon: BadgeCheck, title: 'Verified students', text: 'Everyone joins with a college email address.' },
  { icon: HandCoins, title: 'Keep what you earn', text: 'You get the full price you agreed. SkillBridge takes no cut.' },
  { icon: MessageSquareText, title: 'A shared workspace', text: 'Chat, files and progress stay with each task.' },
  { icon: Star, title: 'Reviews that count', text: 'Finished work builds a rating others can trust.' },
];

function HeroPost({ listing }) {
  return (
    <Link to={postPath(listing)} className="block rounded-xl border-2 border-ink bg-white p-4 text-ink transition hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#0d1614]">
      <div className="flex items-center justify-between gap-2">
        {listing.is_quick ? <QuickBadge /> : <ModeBadge mode={listing.mode} />}
        {listing.budget && <span className="font-display text-lg font-extrabold">{formatINR(listing.budget)}</span>}
      </div>
      <p className="mt-2 truncate font-bold">{listing.title}</p>
      <p className="truncate text-sm text-ink/70">{listing.demo ? 'Example' : listing.owner?.full_name || 'Student'}</p>
    </Link>
  );
}

/** What classmates need in the next minutes. Shown only while somebody needs something. */
function NeededNow() {
  const { tasks, load } = useQuickTasks(20000);
  if (!tasks?.length) return null;
  return (
    <section className="pt-12">
      <div className="mb-5 flex items-end justify-between gap-4">
        <h2 className="text-2xl font-extrabold sm:text-3xl">Needed right now</h2>
        <Link to="/quick" className="shrink-0 py-2 text-sm font-bold text-cw-accent underline">All quick tasks</Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{tasks.slice(0, 3).map((l) => <QuickCard key={l.id} listing={l} onChanged={load} />)}</div>
    </section>
  );
}

export default function Home() {
  const { user, loading, college } = useAuth();
  const { posts: listings, error, load } = usePosts();
  const visitor = !user && !loading;

  const counts = useMemo(() => {
    const total = {};
    (listings ?? []).forEach((l) => categoriesOf(l).forEach((key) => (total[key] = (total[key] ?? 0) + 1)));
    return total;
  }, [listings]);

  const firstName = user?.full_name?.split(' ')[0];

  return (
    <>
      <section className="border-b-2 border-cw-line bg-freelance text-white">
        <div className="halftone">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.2fr_1fr] lg:py-20">
            <div>
              <h1 className="text-5xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">
                {firstName ? `Hi ${firstName}, ` : 'Your campus, '}
                <span className="text-sun">{firstName ? 'what’s next?' : 'your marketplace.'}</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-white/90">
                Earn from paid tasks, swap skills for free and find teammates, all with verified students from your college.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link to="/browse" className="btn-sun h-12 px-6 text-base">
                  Browse posts <ArrowRight className="h-4 w-4" />
                </Link>
                <Link to={user ? '/new' : '/register'} className="btn-stamp h-12 border-ink bg-white px-6 text-base text-ink">
                  {user ? <><Plus className="h-4 w-4" /> Post something</> : 'Join with college email'}
                </Link>
              </div>
            </div>
            {listings?.length > 0 && (
              <div className="hidden gap-3 lg:grid" aria-label={visitor ? 'Example posts' : 'Newest posts'}>
                {listings.slice(0, 3).map((l) => <HeroPost key={l.id} listing={l} />)}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        {user && <NeededNow />}
        <section className="pt-12">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Browse by category</h2>
          <div className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {CATEGORIES.map(({ key, label, icon: Icon }) => (
              <Link key={key} to={`/browse?category=${key}`} className="card card-link flex items-center gap-3 !p-3 sm:!p-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-cw-bg-alt">
                  <Icon className="h-5 w-5 text-cw-accent" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold leading-tight">{label}</span>
                  <span className="text-xs text-cw-text-3">{visitor ? 'See examples' : counts[key] ? `${counts[key]} open` : 'None open yet'}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className="pt-12">
          <div className="mb-5 flex items-end justify-between gap-4">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{visitor ? 'What students post' : college?.campus ? `Fresh at ${college.campus}` : 'Fresh on campus'}</h2>
            <Link to="/browse" className="shrink-0 py-2 text-sm font-bold text-cw-accent underline">{visitor ? 'See all examples' : 'See all posts'}</Link>
          </div>
          {visitor && <ExampleNote className="mb-5" />}
          {listings === null && <ListingGridSkeleton />}
          {error && <ErrorState message={error} onRetry={load} />}
          {listings?.length === 0 && !error && (
            <EmptyState icon={Sparkles} title="Be the first to post" action={<Link to={user ? '/new' : '/register'} className="btn-primary">Create a post</Link>}>
              Nothing is open right now. Post a task, a swap or a team and it will show up here.
            </EmptyState>
          )}
          {listings?.length > 0 && <ListingGrid>{listings.slice(0, 6).map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>}
        </section>

        <section className="pt-14">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Three ways to use SkillBridge</h2>
          <div className="mt-5 grid gap-4 md:grid-cols-3">
            {WAYS.map(({ mode, icon: Icon, fill, title, text, action }) => (
              <Link key={mode} to={`/browse?mode=${mode}`} className="card card-link group flex flex-col">
                <span className={`flex h-12 w-12 items-center justify-center rounded-xl text-white ${fill}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
                <h3 className="mt-4 font-display text-xl font-bold">{title}</h3>
                <p className="mt-1 text-sm text-cw-text-2">{text}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-cw-accent">{action} <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" /></span>
              </Link>
            ))}
          </div>
        </section>

        <section className="pt-14">
          <h2 className="text-2xl font-extrabold sm:text-3xl">Why students use it</h2>
          <div className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {REASONS.map(({ icon: Icon, title, text }) => (
              <div key={title}>
                <Icon className="h-6 w-6 text-cw-accent" aria-hidden="true" />
                <h3 className="mt-3 font-bold">{title}</h3>
                <p className="mt-1 text-sm text-cw-text-2">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-14 flex flex-col gap-5 rounded-2xl bg-ink p-6 text-white sm:p-10 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-2xl font-extrabold sm:text-3xl">{user ? 'Need a hand with something?' : 'Your college email is all you need'}</h2>
            <p className="mt-2 max-w-xl text-white/80">
              {user ? 'Describe the task, set a budget and pick from the bids you get.' : 'Sign up in a minute with a one-time code. If your college is not listed, you can ask us to add it.'}
            </p>
          </div>
          <Link to={user ? '/new' : '/register'} className="btn-sun h-12 shrink-0 px-6 text-base">{user ? 'Post a task' : 'Create your account'}</Link>
        </section>
      </div>
    </>
  );
}
