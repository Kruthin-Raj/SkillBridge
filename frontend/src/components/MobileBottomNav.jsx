import { Link, useLocation } from 'react-router-dom';
import { Compass, Home, LayoutDashboard, Plus, Repeat2, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/** The bar at the bottom of the screen on phones. */
export default function MobileBottomNav() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const needsUser = (path) => (user ? path : '/login');

  const items = [
    user ? { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard } : { to: '/', label: 'Home', icon: Home },
    { to: '/browse', label: 'Browse', icon: Compass, also: '/listings/' },
    { to: needsUser('/new'), label: 'Post', icon: Plus, main: true },
    { to: needsUser('/exchanges'), label: 'Matches', icon: Repeat2, skip: !user },
    { to: needsUser('/profile'), label: user ? 'Profile' : 'Sign in', icon: UserRound },
  ];

  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-cw-line bg-cw-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="mx-auto grid h-16 max-w-lg grid-cols-5">
        {items.map(({ to, label, icon: Icon, also, main, skip }) => {
          const active = !main && !skip && (pathname === to || (also && pathname.startsWith(also)));
          return (
            <Link
              key={label}
              to={to}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${active ? 'text-cw-accent' : 'text-cw-text-2'}`}
            >
              {active && <span className="absolute top-0 h-1 w-9 rounded-b bg-cw-accent" />}
              {main ? (
                <span className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-ink bg-sun text-ink">
                  <Icon className="h-5 w-5" />
                </span>
              ) : (
                <Icon className="h-5 w-5" />
              )}
              <span className={main ? 'sr-only' : ''}>{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
