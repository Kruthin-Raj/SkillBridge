import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { postPath, searchDemoPosts } from '../lib/demoPosts';
import { formatINR } from '../lib/format';
import { Avatar, ModeBadge } from './ui';

/** The site search, with posts and students suggested while you type. */
export default function SearchBox({ onNavigate }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const signedIn = Boolean(user);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const term = query.trim();

  useEffect(() => {
    if (term.length < 2) {
      setResults(null);
      return undefined;
    }
    let current = true;
    const timer = setTimeout(() => {
      (signedIn ? api.search.all(term) : Promise.resolve(searchDemoPosts(term)))
        .then((data) => {
          if (!current) return;
          setResults(data);
          setOpen(true);
        })
        .catch(() => current && setResults(null));
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [term, signedIn]);

  useEffect(() => {
    const onDown = (e) => !box.current?.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const finish = () => {
    setOpen(false);
    setQuery('');
    onNavigate?.();
  };
  const submit = (e) => {
    e.preventDefault();
    if (!term) return;
    finish();
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const posts = results?.listings?.slice(0, 4) ?? [];
  const people = results?.users?.slice(0, 3) ?? [];

  return (
    <div
      ref={box}
      className="relative w-full"
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      onBlur={(e) => e.relatedTarget && !box.current?.contains(e.relatedTarget) && setOpen(false)}
    >
      <form onSubmit={submit} role="search" className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-cw-text-3" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => results && setOpen(true)}
          aria-label="Search posts, skills and students"
          placeholder="Search posts, skills, students"
          className="field bg-cw-bg py-2 pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
        />
        {query && (
          <button type="button" aria-label="Clear search" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-cw-text-3 hover:text-cw-text-1">
            <X className="h-4 w-4" />
          </button>
        )}
      </form>

      {open && results && term.length >= 2 && (
        <div className="absolute inset-x-0 top-[calc(100%+6px)] z-50 overflow-hidden rounded-xl border-2 border-cw-line bg-cw-surface shadow-lift">
          {posts.length + people.length === 0 && <p className="p-4 text-sm text-cw-text-2">Nothing matches “{term}” yet.</p>}
          {posts.map((l) => (
            <Link key={l.id} to={postPath(l)} onClick={finish} className="flex items-center gap-3 border-b border-cw-border px-4 py-2.5 hover:bg-cw-bg-alt">
              <ModeBadge mode={l.mode} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{l.title}</span>
              {l.demo && <span className="text-xs text-cw-text-3">Example</span>}
              {l.budget && <span className="text-sm font-bold tabular-nums">{formatINR(l.budget)}</span>}
            </Link>
          ))}
          {people.map((u) => (
            <Link key={u.id} to={`/users/${u.id}`} onClick={finish} className="flex items-center gap-3 border-b border-cw-border px-4 py-2.5 hover:bg-cw-bg-alt">
              <Avatar user={u} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{u.full_name || 'Student'}</span>
                <span className="block truncate text-xs text-cw-text-3">{u.skills_offered?.join(', ') || 'Student'}</span>
              </span>
            </Link>
          ))}
          {results.total > 0 && (
            <button type="button" onClick={submit} className="w-full px-4 py-2.5 text-left text-sm font-bold text-cw-accent hover:bg-cw-bg-alt">
              See all {results.total} results
            </button>
          )}
        </div>
      )}
    </div>
  );
}
