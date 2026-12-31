import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Repeat2, Rocket, Star, Users, X, Zap } from 'lucide-react';
import { initialsOf } from '../lib/format';

/** Small building blocks shared by every page. */

export const MODES = {
  freelance: { label: 'Freelance', icon: Briefcase, fill: 'bg-freelance', text: 'text-freelance' },
  exchange: { label: 'Skill swap', icon: Repeat2, fill: 'bg-exchange', text: 'text-exchange' },
  team: { label: 'Team', icon: Users, fill: 'bg-team', text: 'text-team' },
};

export function ModeBadge({ mode }) {
  const { label, icon: Icon, fill } = MODES[mode] ?? MODES.freelance;
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold text-white ${fill}`}>
      <Icon className="h-3 w-3" aria-hidden="true" /> {label}
    </span>
  );
}

/** Marks a task that the first student to tap can take. */
export function QuickBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-sun px-2 py-0.5 text-xs font-bold text-ink">
      <Zap className="h-3 w-3" aria-hidden="true" /> Quick
    </span>
  );
}

/** Tells everybody that somebody paid for this place. */
export function BoostBadge({ urgent = false }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${urgent ? 'bg-red-700 text-white' : 'bg-ink text-white dark:bg-white dark:text-ink'}`}>
      <Rocket className="h-3 w-3" aria-hidden="true" /> {urgent ? 'Urgent' : 'Boosted'}
    </span>
  );
}

const GOOD = 'bg-emerald-100 text-emerald-800';
const BUSY = 'bg-sun-soft text-ink';
const BAD = 'bg-red-100 text-red-800';
const QUIET = 'bg-cw-bg-alt text-cw-text-2';
const STATUS = {
  open: GOOD, accepted: GOOD, completed: GOOD, approved: GOOD, resolved: GOOD, confirmed: GOOD, paid: GOOD,
  in_progress: BUSY, pending: BUSY, review: BUSY, refunding: BUSY,
  rejected: BAD, declined: BAD, blocked: BAD, urgent: BAD, high: BAD,
};

export function StatusBadge({ status, children }) {
  const text = children ?? String(status || '').replace(/_/g, ' ');
  return (
    <span className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-bold capitalize ${STATUS[status] ?? QUIET}`}>
      {text}
    </span>
  );
}

const AVATAR_SIZES = { sm: 'avatar-sm', md: 'avatar-md', lg: 'avatar-lg', xl: 'avatar-xl' };

export function Avatar({ user, size = 'sm', className = '' }) {
  return (
    <span className={`${AVATAR_SIZES[size]} ${className}`} aria-hidden="true">
      {user?.avatar_url ? <img src={user.avatar_url} alt="" /> : initialsOf(user?.full_name)}
    </span>
  );
}

export function Stars({ rating, className = 'h-4 w-4' }) {
  const rounded = Math.round(Number(rating) || 0);
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`${className} ${n <= rounded ? 'fill-amber-400 text-amber-500' : 'text-cw-border'}`} />
      ))}
    </span>
  );
}

export function PageHeading({ title, children, action }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-cw-border pb-5">
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold sm:text-4xl">{title}</h1>
        {children && <p className="mt-1.5 max-w-2xl text-sm text-cw-text-2 sm:text-base">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      {Icon && (
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sun text-ink">
          <Icon className="h-7 w-7" aria-hidden="true" />
        </span>
      )}
      <h2 className="text-lg font-bold">{title}</h2>
      {children && <p className="mt-1.5 max-w-md text-sm text-cw-text-2">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }) {
  return (
    <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 border-red-600/40 text-sm">
      <p className="font-medium text-red-700">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost">
          Try again
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }) {
  return <div className={`animate-pulse rounded-lg bg-cw-bg-alt ${className}`} />;
}

export function ListSkeleton({ rows = 4, className = 'h-24' }) {
  return (
    <div className="space-y-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`w-full rounded-xl ${className}`} />
      ))}
    </div>
  );
}

export function StatCard({ label, value, icon: Icon, hint, to, tone = 'bg-cw-bg-alt text-cw-text-1' }) {
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-cw-text-2">{label}</span>
        <span className={`rounded-lg p-2 ${tone}`}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
      <p className="mt-2 font-display text-3xl font-extrabold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-cw-text-3">{hint}</p>}
    </>
  );
  return to ? (
    <Link to={to} className="card card-link block p-4">{body}</Link>
  ) : (
    <div className="card p-4">{body}</div>
  );
}

export function Modal({ title, onClose, wide = false, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement;
    ref.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !ref.current) return;
      // Keep the keyboard inside the dialog
      const items = [...ref.current.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),select,textarea')];
      const [first, last] = [items[0], items[items.length - 1]];
      if (!first) return;
      if (e.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      before?.focus?.();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-ink/60 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`max-h-[85dvh] w-full animate-fade-in overflow-y-auto rounded-xl border-2 border-cw-line bg-cw-surface shadow-lift outline-none ${wide ? 'max-w-2xl' : 'max-w-md'}`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-cw-border bg-cw-surface px-5 py-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="icon-btn -mr-2">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

/** A labelled input. The label wraps the control, so clicking it always works. */
export function Field({ label, hint, className = '', children }) {
  return (
    <label className={`block ${className}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-cw-text-3">{hint}</span>}
    </label>
  );
}

export function Switch({ label, hint, checked, onChange, disabled }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-3">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-cw-text-3">{hint}</span>}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          role="switch"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span className="h-7 w-12 rounded-full border-2 border-cw-line bg-cw-bg-alt transition peer-checked:bg-cw-accent peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-disabled:opacity-50" />
        <span className="pointer-events-none absolute left-1 top-1 h-5 w-5 rounded-full border-2 border-cw-line bg-white transition peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

/** Buttons that act as tabs, scrolling sideways on phones. `items`: [{ key, label, icon, count }] */
export function Tabs({ items, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
      {items.map(({ key, label: text, icon: Icon, count }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={`chip-toggle ${key === value ? 'chip-toggle-on' : ''}`}
        >
          {Icon && <Icon className="h-4 w-4" aria-hidden="true" />}
          {text}
          {count !== undefined && <span className="tabular-nums opacity-75">{count}</span>}
        </button>
      ))}
    </div>
  );
}
