import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Bell, CircleCheck, Circle, ExternalLink, FolderOpen, Lock, Palette, Rocket, ShieldCheck, Star, UserRound, Wallet } from 'lucide-react';
import { ErrorState, ListSkeleton, PageHeading } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePremiumConfig } from '../hooks/usePremiumConfig';
import { api } from '../lib/api';
import { AccountSection, AppearanceSection, NotificationsSection, PaymentsSection, PrivacySection } from './settings/AccountSections';
import PremiumSection from './settings/PremiumSection';
import { PortfolioSection, ProfileSection, ReviewsSection } from './settings/ProfileSections';

/**
 * Settings: the student's profile and everything about their account.
 * @author = kruthinraj
 */

const TABS = [
  { key: 'profile', label: 'Profile', icon: UserRound },
  { key: 'portfolio', label: 'Portfolio', icon: FolderOpen },
  { key: 'reviews', label: 'Reviews', icon: Star },
  { key: 'payments', label: 'Payments', icon: Wallet },
  { key: 'premium', label: 'Premium', icon: Rocket },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'privacy', label: 'Privacy', icon: Lock },
  { key: 'appearance', label: 'Appearance', icon: Palette },
  { key: 'account', label: 'Account and security', icon: ShieldCheck },
];

function Strength({ user, details, open }) {
  const steps = [
    ['Add a photo', user.avatar_url, 'profile'],
    ['Write a headline', details.headline, 'profile'],
    ['Say something about you', user.bio, 'profile'],
    ['List skills you offer', user.skills_offered?.length, 'profile'],
    ['Show a project', details.portfolio.length, 'portfolio'],
    ['Add your UPI ID', user.upi_id, 'payments'],
  ];
  const done = steps.filter(([, ok]) => ok).length;
  if (done === steps.length) return null;
  return (
    <section className="card mt-4 !p-4">
      <h2 className="text-sm font-bold tracking-normal">Profile {Math.round((done / steps.length) * 100)}% complete</h2>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-cw-bg-alt"><div className="h-full bg-cw-accent" style={{ width: `${(done / steps.length) * 100}%` }} /></div>
      <ul className="mt-3 space-y-1 text-sm">
        {steps.map(([label, ok, tab]) => (
          <li key={label}>
            {ok ? (
              <span className="flex items-center gap-2 py-0.5 text-cw-text-3"><CircleCheck className="h-4 w-4 text-cw-accent" aria-label="Done" /> {label}</span>
            ) : (
              <button type="button" onClick={() => open(tab)} className="flex min-h-[2.25rem] items-center gap-2 font-semibold hover:underline lg:min-h-0 lg:py-0.5"><Circle className="h-4 w-4 text-cw-text-3" aria-hidden="true" /> {label}</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function Profile() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [details, setDetails] = useState(null);
  const [error, setError] = useState('');
  const [reviews, setReviews] = useState(null);
  const [reviewError, setReviewError] = useState('');
  const { enabled: premium } = usePremiumConfig();
  const tabs = TABS.filter((t) => t.key !== 'premium' || premium);
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'profile';
  const open = (key) => setParams(key === 'profile' ? {} : { tab: key });

  const loadDetails = useCallback(() => {
    setError('');
    api.users.details().then((d) => setDetails(d.details)).catch((err) => setError(err.message));
  }, []);
  useEffect(loadDetails, [loadDetails]);

  const userId = user.id;
  const loadReviews = useCallback(() => {
    setReviewError('');
    Promise.all([api.reviews.forUser(userId), api.reviews.byReviewer(userId)])
      .then(([received, given]) => setReviews({ received: received.reviews, given: given.reviews }))
      .catch((err) => setReviewError(err.message));
  }, [userId]);
  useEffect(() => {
    if (tab === 'reviews') loadReviews();
  }, [tab, loadReviews]);

  if (error) return <ErrorState message={error} onRetry={loadDetails} />;
  if (!details) return <ListSkeleton rows={3} className="h-40" />;
  const shared = { details, setDetails };

  return (
    <div>
      <PageHeading title="Settings" action={<Link to={`/users/${user.id}`} className="btn-ghost"><ExternalLink className="h-4 w-4" /> See my public profile</Link>}>
        Your profile, payments, notifications and account.
      </PageHeading>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <div className="min-w-0 lg:sticky lg:top-24">
          <nav aria-label="Settings" className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] lg:card lg:mx-0 lg:flex-col lg:!p-2">
            {tabs.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-current={tab === key ? 'page' : undefined}
                onClick={() => open(key)}
                className={`flex min-h-[2.75rem] shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${tab === key ? 'bg-ink text-white dark:bg-sun dark:text-ink' : 'text-cw-text-2 hover:bg-cw-bg-alt hover:text-cw-text-1'}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" /> {label}
              </button>
            ))}
          </nav>
          <div className="hidden lg:block"><Strength user={user} details={details} open={open} /></div>
        </div>
        <div className="min-w-0">
          {tab === 'profile' && <ProfileSection {...shared} />}
          {tab === 'portfolio' && <PortfolioSection {...shared} />}
          {tab === 'reviews' && <ReviewsSection reviews={reviews} error={reviewError} onRetry={loadReviews} />}
          {tab === 'payments' && <PaymentsSection />}
          {tab === 'premium' && <PremiumSection {...shared} />}
          {tab === 'notifications' && <NotificationsSection {...shared} />}
          {tab === 'privacy' && <PrivacySection {...shared} />}
          {tab === 'appearance' && <AppearanceSection />}
          {tab === 'account' && <AccountSection details={details} />}
          <div className="lg:hidden"><Strength user={user} details={details} open={open} /></div>
        </div>
      </div>
    </div>
  );
}
