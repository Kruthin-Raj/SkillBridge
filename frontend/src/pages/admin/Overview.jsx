import { Link } from 'react-router-dom';
import { ArrowRight, Building2, CircleCheckBig, CircleCheck, FileText, Flag, GraduationCap, HandCoins, LifeBuoy } from 'lucide-react';
import { ErrorState, ListSkeleton, MODES, ModeBadge, StatCard, StatusBadge } from '../../components/ui';
import { api } from '../../lib/api';
import { formatINR, timeAgo } from '../../lib/format';
import DailyBars from './DailyBars';
import { AdminHeading, useAdminData } from './shared';

export default function Overview({ can }) {
  const { data, error, refresh } = useAdminData(api.admin.overview);
  if (!data) return error ? <ErrorState message={error} onRetry={refresh} /> : <ListSkeleton rows={4} className="h-32" />;

  const { kpis, queues, chart, modes, recent_posts: recent } = data;
  const link = (permission, path) => (can(permission) ? `/admin-kkr/${path}` : undefined);
  const waiting = [
    { need: 'reports', path: 'reports', icon: Flag, count: queues.reports, label: queues.reports === 1 ? 'report to review' : 'reports to review' },
    { need: 'support', path: 'support', icon: LifeBuoy, count: queues.tickets, label: queues.tickets === 1 ? 'open support ticket' : 'open support tickets' },
    { need: 'colleges', path: 'colleges', icon: Building2, count: queues.college_requests, label: queues.college_requests === 1 ? 'college request' : 'college requests' },
  ].filter((q) => can(q.need));
  const totalPosts = modes.reduce((sum, m) => sum + m.count, 0);

  return (
    <div className="space-y-8">
      <AdminHeading title="Overview">What is happening on SkillBridge right now.</AdminHeading>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatCard label="Students" value={kpis.students} hint={`${kpis.blocked} blocked`} icon={GraduationCap} to={link('users', 'students')} tone="bg-freelance text-white" />
        <StatCard label="Open posts" value={kpis.open_posts} hint={`${kpis.in_progress} in progress`} icon={FileText} to={link('listings', 'posts')} tone="bg-exchange text-white" />
        <StatCard label="Finished" value={kpis.completed} hint={`${kpis.bids} bids so far`} icon={CircleCheckBig} tone="bg-team text-white" />
        <StatCard label="Paid between students" value={formatINR(kpis.paid_value)} hint="On finished tasks" icon={HandCoins} tone="bg-sun text-ink" />
      </div>

      {waiting.length > 0 && (
        <section>
          <h2 className="mb-3 text-xl font-bold">Waiting for you</h2>
          <div className="grid gap-3 md:grid-cols-3">
            {waiting.map(({ path, icon: Icon, count, label }) => (
              <Link key={path} to={`/admin-kkr/${path}`} className="card card-link flex items-center gap-3 !p-4">
                <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${count ? 'bg-sun text-ink' : 'bg-cw-bg-alt text-cw-accent'}`}>
                  {count ? <Icon className="h-5 w-5" aria-hidden="true" /> : <CircleCheck className="h-5 w-5" aria-hidden="true" />}
                </span>
                <span className="flex-1 text-sm font-semibold"><strong className="font-display text-xl">{count}</strong> {label}</span>
                <ArrowRight className="h-4 w-4 text-cw-text-3" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-xl font-bold">Growth</h2>
        <div className="grid gap-3 md:grid-cols-3">
          <DailyBars title="New students" unit="new students" days={chart} field="students" />
          <DailyBars title="New posts" unit="new posts" days={chart} field="posts" />
          <DailyBars title="New bids" unit="new bids" days={chart} field="bids" />
        </div>
        <details className="mt-2 text-sm">
          <summary className="cursor-pointer py-2 font-semibold text-cw-text-2">Show as a table</summary>
          <div className="card overflow-x-auto !p-0">
            <table className="table-base w-full">
              <thead><tr><th scope="col">Day</th><th scope="col">Students</th><th scope="col">Posts</th><th scope="col">Bids</th></tr></thead>
              <tbody>{chart.map((d) => <tr key={d.date}><td>{d.date}</td><td>{d.students}</td><td>{d.posts}</td><td>{d.bids}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section>
          <h2 className="mb-3 text-xl font-bold">Newest posts</h2>
          {recent.length === 0 && <p className="card text-sm text-cw-text-2">No posts yet.</p>}
          {recent.length > 0 && (
            <ul className="card divide-y divide-cw-border !p-0">
              {recent.map((l) => (
                <li key={l.id}>
                  <Link to={`/listings/${l.id}`} className="flex items-center gap-3 p-4 hover:bg-cw-bg-alt">
                    <ModeBadge mode={l.mode} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{l.title}</span>
                      <span className="block truncate text-xs text-cw-text-3">{l.owner?.full_name || 'Student'} · {timeAgo(l.created_at)}</span>
                    </span>
                    <StatusBadge status={l.status} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section>
          <h2 className="mb-3 text-xl font-bold">Types of post</h2>
          <ul className="card space-y-4">
            {modes.map(({ mode, count }) => (
              <li key={mode}>
                <div className="flex justify-between text-sm font-semibold"><span>{MODES[mode].label}</span><span className="tabular-nums">{count}</span></div>
                <div className="mt-1.5 h-2.5 rounded-full bg-cw-bg-alt"><div className={`h-full rounded-full ${MODES[mode].fill}`} style={{ width: `${totalPosts ? (count / totalPosts) * 100 : 0}%` }} /></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
