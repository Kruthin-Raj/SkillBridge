import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import ExampleNote from '../components/ExampleNote';
import { ModeBadge } from '../components/ui';
import { deadlineInfo, formatINR } from '../lib/format';
import { DEMO_POSTS } from '../lib/demoPosts';

const NEXT = {
  freelance: 'Students send a bid with their price. The person who posted picks one, and a private chat opens for the work.',
  exchange: 'Students send a proposal. Once it is accepted, a private chat opens to agree on times.',
  team: 'Students apply with a short message, and the person who posted chooses the team.',
};

/** What a post looks like, for people who have not joined yet. */
export default function ExamplePost() {
  const { id } = useParams();
  const post = DEMO_POSTS.find((p) => p.id === id);
  if (!post) return <Navigate to="/browse" replace />;
  const deadline = deadlineInfo(post.deadline);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link to="/browse" className="inline-flex items-center gap-1.5 py-2 text-sm font-bold text-cw-accent hover:underline"><ArrowLeft className="h-4 w-4" /> All posts</Link>
      <ExampleNote />
      <article className="card sm:!p-7">
        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge mode={post.mode} />
          <span className="rounded-md bg-sun px-2 py-0.5 text-xs font-bold text-ink">Example</span>
          {deadline && <span className="ml-auto flex items-center gap-1 text-sm font-semibold text-cw-text-3"><Clock className="h-4 w-4" aria-hidden="true" /> {deadline.label}</span>}
        </div>
        <h1 className="mt-3 text-3xl font-extrabold">{post.title}</h1>
        <p className="mt-3 font-display text-2xl font-extrabold">
          {post.mode === 'freelance' && formatINR(post.budget)}
          {post.mode === 'team' && `${post.people_required} ${post.people_required === 1 ? 'person' : 'people'} needed`}
          {post.mode === 'exchange' && <span className="flex flex-wrap items-center gap-2">{post.skill_offered} <ArrowRight className="h-5 w-5" aria-label="for" /> {post.skill_wanted}</span>}
        </p>
        <p className="mt-4 text-cw-text-2">{post.description}</p>
        <div className="mt-4 flex flex-wrap gap-1.5">{post.tags.map((t) => <span key={t} className="chip">{t}</span>)}</div>
        <div className="mt-6 border-t border-cw-border pt-5">
          <h2 className="text-lg font-bold">What happens next</h2>
          <p className="mt-1 text-sm text-cw-text-2">{NEXT[post.mode]}</p>
          <Link to="/register" className="btn-primary mt-4">Join with college email</Link>
        </div>
      </article>
    </div>
  );
}
