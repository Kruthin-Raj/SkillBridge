import { Link } from 'react-router-dom';
import { useIsDesktop } from '../lib/isDesktop';
import { BUSINESS } from '../lib/business';
import Logo from './Logo';

const COLUMNS = [
  { title: 'Explore', links: [['/browse?mode=freelance', 'Paid tasks'], ['/browse?mode=exchange', 'Skill swaps'], ['/browse?mode=team', 'Teams']] },
  { title: 'Your account', links: [['/dashboard', 'Dashboard'], ['/saved', 'Saved posts'], ['/profile', 'Settings']] },
  { title: 'SkillBridge', links: [['/about', 'About'], ['/pricing', 'Services and prices'], ['/support', 'Help & support'], ['/contact', 'Contact us']] },
  { title: 'Rules', links: [['/terms', 'Terms'], ['/refunds', 'Refunds'], ['/delivery', 'Delivery'], ['/privacy', 'Privacy']] },
];

export default function Footer() {
  const isDesktop = useIsDesktop();
  return (
    <footer className="mt-16 bg-ink pb-24 text-white md:pb-0">
      <div className="halftone">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.6fr_1fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <div className="flex items-center gap-2.5">
              <Logo size="sm" />
              <span className="font-display text-xl font-extrabold">SkillBridge</span>
            </div>
            <p className="mt-3 max-w-xs text-sm text-white/75">Paid tasks, skill swaps and project teams, only for verified students on your campus.</p>
            {!isDesktop && (
              <Link to="/download" className="mt-4 inline-block text-sm font-bold text-sun underline">
                Get the Windows or Android app
              </Link>
            )}
          </div>
          {COLUMNS.map(({ title, links }) => (
            <nav key={title} aria-label={title}>
              <h2 className="text-sm font-bold tracking-normal text-sun">{title}</h2>
              <ul className="mt-2 space-y-0.5">
                {links.map(([to, label]) => (
                  <li key={to}>
                    <Link to={to} className="inline-block py-1.5 text-sm text-white/80 hover:text-white hover:underline">{label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <p className="border-t border-white/15 px-4 py-4 text-center text-xs text-white/70">© {new Date().getFullYear()} SkillBridge{BUSINESS.name && `, run by ${BUSINESS.name}`}</p>
      </div>
    </footer>
  );
}
