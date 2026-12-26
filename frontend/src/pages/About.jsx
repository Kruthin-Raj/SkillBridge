import { Link } from 'react-router-dom';
import { Briefcase, Repeat2, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

/**
 * React page component for About view.
 * @author = kruthinraj
 * @date = 2026-09-03
 */

const PARTS = [
  { icon: Briefcase, fill: 'bg-freelance', title: 'Paid tasks', text: 'Post work with a budget or bid on it. Coding, design, video, tutoring, writing and more. You keep everything you earn.' },
  { icon: Repeat2, fill: 'bg-exchange', title: 'Skill swaps', text: 'Teach Python and learn Figma. Trade maths help for guitar lessons. No money needed.' },
  { icon: Users, fill: 'bg-team', title: 'Teams', text: 'Find people for hackathons, final-year projects, research and campus start-ups.' },
  { icon: ShieldCheck, fill: 'bg-ink', title: 'Trust', text: 'Verified college emails, public reviews and a team that looks at every report.' },
];
const STEPS = [
  ['Join with your college email', 'We send a code to check that the address is yours.'],
  ['Post, bid or swap', 'Say what you need or what you can offer.'],
  ['Work together', 'Each task has its own page with a chat, progress and payment details.'],
  ['Leave a review', 'Good work builds a rating that helps you get the next task.'],
];

export default function About() {
  const { user } = useAuth();
  return (
    <div className="mx-auto max-w-5xl space-y-14">
      <header className="max-w-3xl">
        <h1 className="text-4xl font-extrabold sm:text-6xl">Students helping students.</h1>
        <p className="mt-5 text-lg text-cw-text-2">
          Big freelance sites take a large cut and are hard to break into without experience. Campus group chats are quick but messy, and you never know who you are dealing with. SkillBridge is a place in between, only for verified students.
        </p>
      </header>
      <section>
        <h2 className="text-2xl font-extrabold sm:text-3xl">What you can do here</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {PARTS.map(({ icon: Icon, fill, title, text }) => (
            <div key={title} className="card">
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl text-white ${fill}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              <h3 className="mt-4 text-xl font-bold">{title}</h3>
              <p className="mt-1 text-sm text-cw-text-2">{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section>
        <h2 className="text-2xl font-extrabold sm:text-3xl">How it works</h2>
        <ol className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {STEPS.map(([title, text], i) => (
            <li key={title} className="flex gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-sun font-display text-lg font-extrabold text-ink">{i + 1}</span>
              <div><h3 className="font-bold">{title}</h3><p className="text-sm text-cw-text-2">{text}</p></div>
            </li>
          ))}
        </ol>
      </section>
      <div className="flex flex-wrap gap-3">
        <Link to={user ? '/browse' : '/register'} className="btn-primary h-12 px-6 text-base">{user ? 'Browse posts' : 'Join with college email'}</Link>
        <Link to="/support" className="btn-ghost h-12 px-6 text-base">Ask us a question</Link>
      </div>
    </div>
  );
}
