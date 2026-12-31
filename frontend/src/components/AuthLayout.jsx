import { BadgeCheck, HandCoins, Repeat2 } from 'lucide-react';

const POINTS = [
  [HandCoins, 'Earn from paid tasks and keep the full price'],
  [Repeat2, 'Swap skills with other students for free'],
  [BadgeCheck, 'Work only with verified college accounts'],
];

/** The frame around sign in, sign up and password reset. */
export default function AuthLayout({ title, text, children }) {
  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-2xl border-2 border-cw-line bg-cw-surface md:grid-cols-[1fr_1.1fr]">
      <div className="hidden bg-freelance text-white md:block">
        <div className="halftone flex h-full flex-col justify-between p-9">
          <p className="font-display text-4xl font-extrabold leading-tight">Good work starts <span className="text-sun">on campus.</span></p>
          <ul className="mt-10 space-y-4">
            {POINTS.map(([Icon, label]) => (
              <li key={label} className="flex items-center gap-3 font-semibold"><Icon className="h-5 w-5 shrink-0 text-sun" aria-hidden="true" /> {label}</li>
            ))}
          </ul>
        </div>
      </div>
      <div className="p-6 sm:p-9">
        <h1 className="text-3xl font-extrabold">{title}</h1>
        {text && <p className="mt-2 text-sm text-cw-text-2">{text}</p>}
        {children}
      </div>
    </div>
  );
}
