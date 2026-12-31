import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ExternalLink, Flag, FolderOpen, GraduationCap, Link2, MapPin, Pencil, Share2, Star } from 'lucide-react';
import ListingCard, { ListingGrid } from '../components/ListingCard';
import ReportModal from '../components/ReportModal';
import ReviewList from '../components/ReviewList';
import { Avatar, EmptyState, ErrorState, ListSkeleton, Stars, Tabs } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import { coverClass } from '../lib/covers';
import { formatDate } from '../lib/format';

/**
 * React page component for PublicProfile view.
 * @author = kruthinraj
 * @date = 2026-08-27
 */

function Skills({ title, items, look }) {
  return (
    <div>
      <h2 className="text-sm font-bold tracking-normal">{title}</h2>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {items?.length ? items.map((s) => <span key={s} className={`rounded-md px-2.5 py-1 text-sm font-semibold ${look}`}>{s}</span>) : <span className="text-sm text-cw-text-3">Nothing added yet</span>}
      </div>
    </div>
  );
}

export default function PublicProfile() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('portfolio');
  const [reporting, setReporting] = useState(false);

  const load = useCallback(async () => {
    setError('');
    try {
      const [{ user: profile }, { reviews }, { listings }] = await Promise.all([api.users.get(id), api.reviews.forUser(id), api.listings.forOwner(id)]);
      setData({ profile, reviews, listings });
    } catch (err) {
      setError(err.message);
    }
  }, [id]);
  useEffect(() => {
    setData(null);
    load();
  }, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!data) return <ListSkeleton rows={3} className="h-40" />;

  const { profile, reviews, listings } = data;
  const isMe = user?.id === profile.id;
  const name = profile.full_name || 'Student';
  const study = [profile.department, profile.study_year].filter(Boolean).join(' · ');

  const share = async () => {
    const url = `${window.location.origin}/users/${profile.id}`;
    try {
      if (navigator.share) await navigator.share({ title: `${name} on SkillBridge`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Profile link copied');
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast('Could not share the link', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="card overflow-hidden !p-0">
        <div className={`halftone h-28 sm:h-36 ${coverClass(profile.cover)}`} />
        <div className="px-5 pb-6 sm:px-8">
          <div className="-mt-14 flex flex-wrap items-end justify-between gap-4">
            <Avatar user={profile} size="xl" className="border-4 border-cw-surface" />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={share} className="btn-ghost"><Share2 className="h-4 w-4" /> Share</button>
              {isMe && <Link to="/profile" className="btn-primary"><Pencil className="h-4 w-4" /> Edit profile</Link>}
              {user && !isMe && <button type="button" onClick={() => setReporting(true)} className="btn-ghost text-red-700"><Flag className="h-4 w-4" /> Report</button>}
            </div>
          </div>
          <h1 className="mt-3 break-words text-3xl font-extrabold">{name}</h1>
          {profile.headline && <p className="mt-1 text-lg text-cw-text-2">{profile.headline}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-cw-text-3">
            {profile.rating_count > 0 ? (
              <span className="flex items-center gap-1.5">
                <Stars rating={profile.rating_average} />
                <strong className="text-cw-text-1">{Number(profile.rating_average).toFixed(1)}</strong> ({profile.rating_count} {profile.rating_count === 1 ? 'review' : 'reviews'})
              </span>
            ) : (
              <span>New, no reviews yet</span>
            )}
            {study && <span className="flex items-center gap-1.5"><GraduationCap className="h-4 w-4" aria-hidden="true" /> {study}</span>}
            {profile.college && <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" aria-hidden="true" /> {profile.college}</span>}
            <span>Joined {formatDate(profile.created_at)}</span>
          </div>
          {profile.bio && <p className="mt-4 max-w-3xl whitespace-pre-line break-words">{profile.bio}</p>}
          {profile.links?.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {profile.links.map((l) => (
                <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" className="btn-ghost"><Link2 className="h-4 w-4" /> {l.label}</a>
              ))}
            </div>
          )}
          <div className="mt-6 grid gap-5 border-t border-cw-border pt-5 sm:grid-cols-2">
            <Skills title="Can help with" items={profile.skills_offered} look="bg-freelance text-white" />
            <Skills title="Wants to learn" items={profile.skills_wanted} look="bg-exchange text-white" />
          </div>
        </div>
      </section>

      <Tabs
        label="Profile sections"
        value={tab}
        onChange={setTab}
        items={[
          { key: 'portfolio', label: 'Portfolio', icon: FolderOpen, count: profile.portfolio?.length ?? 0 },
          { key: 'reviews', label: 'Reviews', icon: Star, count: reviews.length },
          { key: 'posts', label: 'Posts', icon: Pencil, count: listings.length },
        ]}
      />

      {tab === 'portfolio' &&
        (profile.portfolio?.length ? (
          <ul className="grid gap-4 sm:grid-cols-2">
            {profile.portfolio.map((p, i) => (
              <li key={i} className="card">
                <h3 className="break-words text-lg font-bold">{p.title}</h3>
                {p.description && <p className="mt-1 whitespace-pre-line break-words text-sm text-cw-text-2">{p.description}</p>}
                {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex items-center gap-1.5 text-sm font-bold text-cw-accent hover:underline">View project <ExternalLink className="h-4 w-4" /></a>}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={FolderOpen} title="No projects added" action={isMe && <Link to="/profile?tab=portfolio" className="btn-primary">Add a project</Link>}>
            {isMe ? 'Show work you are proud of. It helps people choose you.' : `${name} has not added any projects yet.`}
          </EmptyState>
        ))}
      {tab === 'reviews' && (reviews.length ? <ReviewList reviews={reviews} /> : <EmptyState icon={Star} title="No reviews yet">Reviews appear after finished tasks, swaps and teams.</EmptyState>)}
      {tab === 'posts' && (listings.length ? <ListingGrid>{listings.map((l) => <ListingCard key={l.id} listing={l} />)}</ListingGrid> : <EmptyState icon={Pencil} title="No posts to show" />)}

      {reporting && <ReportModal reportedUser={profile} onClose={() => setReporting(false)} />}
    </div>
  );
}
