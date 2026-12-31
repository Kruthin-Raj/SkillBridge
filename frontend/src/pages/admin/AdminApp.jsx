import { useEffect, useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowLeft, Building2, FileText, Flag, GraduationCap, History, LayoutDashboard, LifeBuoy, Megaphone, Menu, Moon, ShieldCheck, Sun, Wallet, X } from 'lucide-react';
import Logo from '../../components/Logo';
import { Avatar, EmptyState } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import Announcements from './Announcements';
import Colleges from './Colleges';
import Overview from './Overview';
import { Reports, Students } from './People';
import Payments from './Payments';
import Posts from './Posts';
import SupportDesk from './SupportDesk';
import { Activity, Staff } from './Team';

const SECTIONS = [
  { path: 'students', need: 'users', label: 'Students', icon: GraduationCap, page: Students },
  { path: 'posts', need: 'listings', label: 'Posts', icon: FileText, page: Posts },
  { path: 'payments', need: 'payments', label: 'Payments', icon: Wallet, page: Payments },
  { path: 'reports', need: 'reports', label: 'Reports', icon: Flag, page: Reports },
  { path: 'support', need: 'support', label: 'Support', icon: LifeBuoy, page: SupportDesk },
  { path: 'announcements', need: 'announcements', label: 'Announcements', icon: Megaphone, page: Announcements },
  { path: 'colleges', need: 'colleges', label: 'Colleges', icon: Building2, page: Colleges },
  { path: 'staff', need: 'staff', label: 'Staff', icon: ShieldCheck, page: Staff },
  { path: 'activity', need: 'activity', label: 'Activity', icon: History, page: Activity },
];
const ROLE_NAMES = { admin: 'Owner', moderator: 'Moderator', support: 'Support', editor: 'Editor' };

/** The staff area. It has its own layout, apart from the student site. */
export default function AdminApp() {
  const { user, staff } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  if (!staff.role) {
    return (
      <main className="mx-auto max-w-lg px-4 py-20">
        <EmptyState icon={ShieldCheck} title="This page is for staff" action={<Link to="/" className="btn-primary">Back to SkillBridge</Link>}>Your account does not have access to the admin panel.</EmptyState>
      </main>
    );
  }

  const can = (permission) => staff.permissions.includes(permission);
  const sections = SECTIONS.filter((s) => can(s.need));
  const linkClass = ({ isActive }) =>
    `flex min-h-[2.75rem] items-center gap-3 rounded-lg px-3 text-sm font-semibold transition ${isActive ? 'bg-sun text-ink' : 'text-white/80 hover:bg-white/10 hover:text-white'}`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <header className="sticky top-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-3 bg-ink px-4 pt-[env(safe-area-inset-top)] text-white lg:hidden">
        <button type="button" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)} className="-ml-2 p-2">{open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}</button>
        <span className="font-display text-lg font-extrabold">Admin</span>
      </header>

      <aside className={`${open ? 'fixed inset-x-0 bottom-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-40 flex pb-[calc(1rem+env(safe-area-inset-bottom))]' : 'hidden'} flex-col overflow-y-auto bg-ink p-4 text-white lg:sticky lg:top-0 lg:flex lg:h-screen`}>
        <Link to="/admin-kkr" className="mb-6 hidden items-center gap-2.5 px-1 lg:flex">
          <Logo size="sm" />
          <span className="font-display text-lg font-extrabold leading-none">SkillBridge<span className="mt-1 block font-sans text-xs font-semibold text-sun">Admin</span></span>
        </Link>
        <nav aria-label="Admin" className="space-y-1">
          <NavLink end to="/admin-kkr" className={linkClass}><LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Overview</NavLink>
          {sections.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} to={`/admin-kkr/${path}`} className={linkClass}><Icon className="h-4 w-4" aria-hidden="true" /> {label}</NavLink>
          ))}
        </nav>
        <div className="mt-auto space-y-1 border-t border-white/15 pt-4">
          <button type="button" onClick={toggleTheme} className="flex min-h-[2.75rem] w-full items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/80 hover:bg-white/10">{isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />} {isDark ? 'Light mode' : 'Dark mode'}</button>
          <Link to="/" className="flex min-h-[2.75rem] items-center gap-3 rounded-lg px-3 text-sm font-semibold text-white/80 hover:bg-white/10"><ArrowLeft className="h-4 w-4" /> Back to the site</Link>
          <div className="flex items-center gap-3 px-3 pt-2">
            <Avatar user={user} />
            <span className="min-w-0"><span className="block truncate text-sm font-bold">{user.full_name || 'Staff'}</span><span className="text-xs text-white/70">{ROLE_NAMES[staff.role]}</span></span>
          </div>
        </div>
      </aside>

      <main id="main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <Routes>
          <Route index element={<Overview can={can} />} />
          {sections.map(({ path, page: Page }) => <Route key={path} path={path} element={<Page />} />)}
          <Route path="*" element={<Navigate to="/admin-kkr" replace />} />
        </Routes>
      </main>
    </div>
  );
}
