import { Zap } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { CATEGORIES } from '../lib/categories';
import { MODES } from './ui';

const TYPES = [
  ['freelance', 'Paid tasks', 'text-freelance'],
  ['exchange', 'Skill swaps', 'text-exchange'],
  ['team', 'Teams', 'text-team'],
];

/** Shortcuts under the top bar. Browse has its own filters, and on phones it shows on the home page only. */
export default function ExploreStrip() {
  const { pathname } = useLocation();
  if (pathname === '/browse') return null;
  const link = 'flex min-h-[2.75rem] shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 text-sm hover:text-cw-text-1 hover:underline';
  return (
    <nav aria-label="Explore" className={`border-b border-cw-border bg-cw-surface ${pathname === '/' ? '' : 'hidden lg:block'}`}>
      <div className="mx-auto flex max-w-7xl items-center overflow-x-auto px-1.5 [scrollbar-width:none] sm:px-3.5">
        <Link to="/quick" className={`${link} font-bold`}><Zap className="h-4 w-4 fill-sun" aria-hidden="true" /> Quick Picks</Link>
        {TYPES.map(([mode, label, tone]) => {
          const Icon = MODES[mode].icon;
          return (
            <Link key={mode} to={`/browse?mode=${mode}`} className={`${link} font-bold`}>
              <Icon className={`h-4 w-4 ${tone}`} aria-hidden="true" /> {label}
            </Link>
          );
        })}
        <span className="mx-2 h-5 w-px shrink-0 bg-cw-border" />
        {CATEGORIES.map(({ key, label }) => (
          <Link key={key} to={`/browse?category=${key}`} className={`${link} font-medium text-cw-text-2`}>{label}</Link>
        ))}
      </div>
    </nav>
  );
}
