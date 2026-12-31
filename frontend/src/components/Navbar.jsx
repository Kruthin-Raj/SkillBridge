import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Bell, Bookmark, ChevronRight, Compass, Download, Home, Info, LayoutDashboard, LifeBuoy, LogOut, Menu, Moon, Plus, Repeat2,
  Settings, ShieldCheck, Sun, UserRound, Wallet, X, Zap,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { api, BASE_URL, tokenStore } from '../lib/api';
import { useIsDesktop } from '../lib/isDesktop';
import AnnouncementBar from './AnnouncementBar';
import Logo from './Logo';
import SearchBox from './SearchBox';
import { Avatar } from './ui';

const HOME = { to: '/', label: 'Home', icon: Home };
const BROWSE = { to: '/browse', label: 'Browse', icon: Compass };
const MEMBER_LINKS = [
  HOME,
  BROWSE,
  { to: '/quick', label: 'Quick Picks', icon: Zap },
  { to: '/exchanges', label: 'Matches', icon: Repeat2 },
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
];
const VISITOR_LINKS = [
  HOME,
  BROWSE,
  { to: '/about', label: 'How it works', icon: Info },
  { to: '/support', label: 'Help', icon: LifeBuoy },
];

/** Live unread count over Server-Sent Events, plus the "online" heartbeat. */
function useUnread(userId) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    setUnread(0);
    if (!userId) return undefined;
    // EventSource cannot send headers, so the token goes in the address
    const source = new EventSource(`${BASE_URL}/api/notifications/stream?token=${tokenStore.get()}`);
    source.onmessage = (event) => {
      try {
        const { unread_count: count } = JSON.parse(event.data);
        if (typeof count === 'number') setUnread(count);
      } catch {
        // A damaged message is replaced by the next one
      }
    };
    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible') api.auth.me().catch(() => {});
    }, 120000);
    return () => {
      source.close();
      clearInterval(heartbeat);
    };
  }, [userId]);
  return unread;
}

export default function Navbar() {
  const { user, staff, signOut } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const isDesktop = useIsDesktop();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const unread = useUnread(user?.id);
  const [accountOpen, setAccountOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const account = useRef(null);

  useEffect(() => {
    setAccountOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const onDown = (e) => !account.current?.contains(e.target) && setAccountOpen(false);
    const onKey = (e) => e.key === 'Escape' && setAccountOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [accountOpen]);

  const leave = () => {
    signOut();
    navigate('/');
  };

  const accountLinks = [
    { to: user ? `/users/${user.id}` : '/', label: 'My public profile', icon: UserRound },
    { to: '/saved', label: 'Saved posts', icon: Bookmark },
    { to: '/earnings', label: 'Earnings', icon: Wallet },
    { to: '/profile', label: 'Settings', icon: Settings },
    { to: '/support', label: 'Help & support', icon: LifeBuoy },
    ...(staff.role ? [{ to: '/admin-kkr', label: 'Admin panel', icon: ShieldCheck }] : []),
  ];
  const links = user ? MEMBER_LINKS : VISITOR_LINKS;
  const drawerLinks = [
    ...links,
    ...(user ? accountLinks : []),
    ...(isDesktop ? [] : [{ to: '/download', label: 'Get the app', icon: Download }]),
  ];

  return (
    <header className="sticky top-0 z-40 bg-cw-surface pt-[env(safe-area-inset-top)]">
      <AnnouncementBar />
      <div className="border-b-2 border-cw-line">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5" aria-label="SkillBridge home">
            <Logo size="sm" />
            <span className="font-display text-xl font-extrabold tracking-tight">
              Skill<span className="text-cw-accent">Bridge</span>
            </span>
          </Link>

          <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
            {links.map(({ to, label }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    isActive ? 'bg-ink text-white dark:bg-cw-bg-alt' : 'text-cw-text-2 hover:bg-cw-bg-alt hover:text-cw-text-1'
                  }`
                }
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="mx-auto hidden w-full max-w-md md:block">
            <SearchBox />
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button type="button" onClick={toggleTheme} className={`icon-btn ${user ? '' : 'max-[359px]:hidden'}`} aria-label={isDark ? 'Use light mode' : 'Use dark mode'} title={isDark ? 'Light mode' : 'Dark mode'}>
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            {user ? (
              <>
                <Link to="/notifications" className="icon-btn relative" aria-label={`Notifications, ${unread} unread`} title="Notifications">
                  <Bell className="h-5 w-5" />
                  {unread > 0 && <span className="badge right-0.5 top-0.5">{unread > 99 ? '99+' : unread}</span>}
                </Link>
                <Link to="/new" className="btn-sun hidden sm:inline-flex">
                  <Plus className="h-4 w-4" /> Post
                </Link>
                <div ref={account} className="relative hidden lg:block">
                  <button type="button" onClick={() => setAccountOpen((v) => !v)} aria-expanded={accountOpen} aria-label="Account menu" className="ml-1 rounded-full">
                    <Avatar user={user} className="!h-10 !w-10 border-2 border-cw-line" />
                  </button>
                  {accountOpen && (
                    <div className="absolute right-0 top-[calc(100%+8px)] w-64 animate-fade-in overflow-hidden rounded-xl border-2 border-cw-line bg-cw-surface shadow-lift">
                      <div className="border-b border-cw-border bg-cw-bg-alt px-4 py-3">
                        <p className="truncate text-sm font-bold">{user.full_name || 'Student'}</p>
                        <p className="truncate text-xs text-cw-text-3">{user.email}</p>
                      </div>
                      {accountLinks.map(({ to, label, icon: Icon }) => (
                        <Link key={to} to={to} onClick={() => setAccountOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-sm font-medium hover:bg-cw-bg-alt">
                          <Icon className="h-4 w-4 text-cw-text-3" /> {label}
                        </Link>
                      ))}
                      <button type="button" onClick={leave} className="flex w-full items-center gap-3 border-t border-cw-border px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-cw-bg-alt">
                        <LogOut className="h-4 w-4" /> Sign out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link to="/login" className="btn hidden text-cw-text-1 hover:bg-cw-bg-alt sm:inline-flex">Sign in</Link>
                <Link to="/register" className="btn-primary px-3 sm:px-4">Join free</Link>
              </>
            )}
            <button type="button" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label="Menu" className="icon-btn lg:hidden">
              {menuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </button>
          </div>
        </div>
      </div>

      {menuOpen && (
        <div className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] animate-fade-in overflow-y-auto border-b-2 border-cw-line bg-cw-surface p-4 shadow-lift lg:hidden">
          <div className="mb-3 md:hidden">
            <SearchBox onNavigate={() => setMenuOpen(false)} />
          </div>
          <nav aria-label="Menu" className="grid gap-2 sm:grid-cols-2">
            {drawerLinks.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} onClick={() => setMenuOpen(false)} className="flex items-center gap-3 rounded-lg border border-cw-border px-3.5 py-3 text-sm font-semibold hover:bg-cw-bg-alt">
                <Icon className="h-4 w-4 text-cw-accent" /> <span className="flex-1">{label}</span>
                <ChevronRight className="h-4 w-4 text-cw-text-3" />
              </Link>
            ))}
            {user ? (
              <button type="button" onClick={leave} className="flex items-center gap-3 rounded-lg border border-cw-border px-3.5 py-3 text-sm font-semibold text-red-700">
                <LogOut className="h-4 w-4" /> Sign out
              </button>
            ) : (
              <Link to="/login" className="btn-outline">Sign in</Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
