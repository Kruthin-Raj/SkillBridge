import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SearchX } from 'lucide-react';
import ListingCard, { ListingGrid, ListingGridSkeleton } from '../components/ListingCard';
import { Avatar, EmptyState, ErrorState, PageHeading, Stars, Tabs } from '../components/ui';
import ExampleNote from '../components/ExampleNote';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { searchDemoPosts } from '../lib/demoPosts';

/**
 * Search across posts and students. Small spelling mistakes still find results.
 * @author = kruthinraj
 * @date = 2026-09-03
 */

function StudentCard({ student }) {
  return (
    <Link to={`/users/${student.id}`} className="card card-link flex items-start gap-3 !p-4">
      <Avatar user={student} className="!h-12 !w-12" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{student.full_name || 'Student'}</p>
        {student.rating_count > 0 ? <Stars rating={student.rating_average} /> : <p className="text-xs text-cw-text-3">No reviews yet</p>}
        {student.skills_offered?.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">{student.skills_offered.slice(0, 4).map((s) => <span key={s} className="chip">{s}</span>)}</div>
        )}
      </div>
    </Link>
  );
}

export default function SearchUsers() {
  const { user, loading } = useAuth();
  const signedIn = Boolean(user);
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') || '').trim();
  const [text, setText] = useState(query);
  const [tab, setTab] = useState('all');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setData(null);
    setError('');
    if (!query || loading) return undefined;
    let current = true;
    (signedIn ? api.search.all(query) : Promise.resolve(searchDemoPosts(query)))
      .then((d) => current && setData({ users: d.users ?? [], listings: d.listings ?? [] }))
      .catch((err) => current && setError(err.message));
    return () => {
      current = false;
    };
  }, [query, signedIn, loading]);
  useEffect(() => {
    setText(query);
    return load();
  }, [query, load]);

  const submit = (event) => {
    event.preventDefault();
    if (text.trim()) setParams({ q: text.trim() });
  };
  const total = data ? data.users.length + data.listings.length : 0;

  return (
    <div>
      <PageHeading title="Search">Find posts, skills and students. Small spelling mistakes are fine.</PageHeading>
      <form onSubmit={submit} role="search" className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-cw-text-3" aria-hidden="true" />
          <input type="search" aria-label="Search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Python, poster design or a name" className="field h-12 pl-11 text-base" />
        </div>
        <button type="submit" className="btn-primary h-12 px-5">Search</button>
      </form>

      {!signedIn && !loading && <ExampleNote className="mt-5" />}

      {query && (
        <div className="mt-6">
          {error && <ErrorState message={error} onRetry={load} />}
          {!data && !error && <ListingGridSkeleton count={3} />}
          {data && total === 0 && <EmptyState icon={SearchX} title={`Nothing found for “${query}”`} action={<Link to="/browse" className="btn-primary">Browse all posts</Link>}>Try one word, or a more general skill.</EmptyState>}
          {total > 0 && (
            <>
              <Tabs
                label="Type of result"
                value={tab}
                onChange={setTab}
                items={[
                  { key: 'all', label: 'Everything', count: total },
                  { key: 'posts', label: 'Posts', count: data.listings.length },
                  { key: 'students', label: 'Students', count: data.users.length },
                ]}
              />
              {tab !== 'posts' && data.users.length > 0 && (
                <section className="mt-6">
                  <h2 className="mb-3 text-xl font-bold">Students</h2>
                  <ListingGrid>{data.users.map((u) => <StudentCard key={u.id} student={u} />)}</ListingGrid>
                </section>
              )}
              {tab !== 'students' && data.listings.length > 0 && (
                <section className="mt-6">
                  <h2 className="mb-3 text-xl font-bold">Posts</h2>
                  <ListingGrid>{data.listings.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid>
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
