import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, CircleCheckBig, Clock, FileText, Gavel, Hammer, HandCoins, LayoutDashboard, MessageSquareText, Plus, RotateCcw, Wallet,
} from 'lucide-react';
import WorkspaceChat from '../components/WorkspaceChat';
import { Avatar, EmptyState, ErrorState, ListSkeleton, ModeBadge, PageHeading, QuickBadge, StatCard, StatusBadge, Tabs } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { deadlineInfo, formatDate, formatINR, timeAgo } from '../lib/format';
import { earningsFrom } from '../lib/earnings';

/** One row in any of the lists. */
function Row({ to, listing, status, detail, amount, action = 'Open', extra }) {
  return (
    <li className="card card-link relative flex flex-wrap items-center gap-x-4 gap-y-3 !p-4">
      <div className="min-w-0 flex-1 basis-56">
        <div className="flex flex-wrap items-center gap-2">
          {listing && (listing.is_quick ? <QuickBadge /> : <ModeBadge mode={listing.mode} />)}
          <StatusBadge status={status} />
        </div>
        <h3 className="mt-1.5 truncate font-bold">
          {to ? <Link to={to} className="after:absolute after:inset-0">{listing?.title}</Link> : 'This post was deleted'}
        </h3>
        <p className="mt-0.5 truncate text-sm text-cw-text-3">{detail}</p>
      </div>
      {amount != null && <span className="font-display text-xl font-extrabold tabular-nums">{formatINR(amount)}</span>}
      {extra}
      {to && <span className="hidden items-center gap-1 text-sm font-bold text-cw-accent sm:flex">{action} <ArrowRight className="h-4 w-4" /></span>}
    </li>
  );
}

const List = ({ children }) => <ul className="space-y-3">{children}</ul>;
const link = (l) => `/listings/${l.id}`;
const dueText = (l) => deadlineInfo(l.deadline)?.label ?? 'No deadline';
const Browse = <Link to="/browse" className="btn-primary">Browse posts</Link>;

/** Things that are waiting for this student. */
function attentionItems({ posted, active_work: work, payment_pending: payments }) {
  const items = payments.map((p) => ({
    key: `pay-${p.id}`,
    icon: HandCoins,
    to: link(p),
    text: p.role_in_task === 'owner' ? `Pay ${formatINR(p.amount)} once “${p.title}” is done` : `Collect ${formatINR(p.amount)} for “${p.title}”`,
  }));
  posted
    .filter((l) => l.status === 'open' && l.bids_count > 0 && !l.is_quick)
    .forEach((l) => items.push({ key: `bids-${l.id}`, icon: Gavel, to: link(l), text: `Choose from ${l.bids_count} ${l.bids_count === 1 ? 'bid' : 'bids'} on “${l.title}”` }));
  work
    .filter((l) => deadlineInfo(l.deadline)?.urgent)
    .forEach((l) => items.push({ key: `due-${l.id}`, icon: Clock, to: link(l), text: `“${l.title}” is due soon` }));
  return items;
}

function Messages({ conversations }) {
  const [selected, setSelected] = useState(null);
  const [chatOnPhone, setChatOnPhone] = useState(false);
  const active = conversations.find((c) => c.listing_id === selected) ?? conversations[0];
  if (!active) {
    return <EmptyState icon={MessageSquareText} title="No conversations yet" action={Browse}>A private chat opens as soon as a bid, swap or team request is accepted.</EmptyState>;
  }
  return (
    <div className="grid grid-cols-1 items-start gap-4 md:grid-cols-[20rem_1fr]">
      <ul className={`space-y-2 md:block md:max-h-[36rem] md:overflow-y-auto ${chatOnPhone ? 'hidden' : ''}`}>
        {conversations.map((c) => (
          <li key={c.listing_id}>
            <button
              type="button"
              aria-pressed={c === active}
              onClick={() => {
                setSelected(c.listing_id);
                setChatOnPhone(true);
              }}
              className={`card flex w-full items-start gap-3 !p-3 text-left ${c === active ? '!border-cw-line !bg-cw-bg-alt' : 'hover:border-cw-line'}`}
            >
              <Avatar user={c.participants?.[0]} className="!h-10 !w-10" />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-sm font-bold">{c.participants?.map((p) => p.full_name).filter(Boolean).join(', ') || 'Waiting for someone to join'}</span>
                  <span className="shrink-0 text-xs text-cw-text-3">{timeAgo(c.updated_at)}</span>
                </span>
                <span className="block truncate text-xs font-semibold text-cw-text-2">{c.listing_title}</span>
                <span className="block truncate text-xs text-cw-text-3">{c.last_message ? `${c.last_message.sender_name}: ${c.last_message.content}` : 'No messages yet'}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className={`space-y-3 md:block ${chatOnPhone ? '' : 'hidden'}`}>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setChatOnPhone(false)} className="btn-ghost md:hidden"><ArrowLeft className="h-4 w-4" /> Chats</button>
          <p className="min-w-0 flex-1 truncate font-bold">{active.listing_title}</p>
          <Link to={`/listings/${active.listing_id}`} className="btn-ghost shrink-0">Open post</Link>
        </div>
        <WorkspaceChat key={active.listing_id} listingId={active.listing_id} />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(
    () =>
      api.dashboard
        .get()
        .then((d) => {
          setData(d);
          setError('');
        })
        .catch((err) => setError(err.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs: 30000 });

  if (!data) return error ? <ErrorState message={error} onRetry={load} /> : <ListSkeleton rows={5} />;

  const { posted, active_work: work, bid_history: bids, payment_pending: payments, completed, conversations } = data;
  const tabs = [
    { key: 'overview', label: 'Overview', icon: LayoutDashboard },
    { key: 'work', label: 'My work', icon: Hammer, count: work.length },
    { key: 'posts', label: 'My posts', icon: FileText, count: posted.length },
    { key: 'bids', label: 'My bids', icon: Gavel, count: bids.length },
    { key: 'messages', label: 'Messages', icon: MessageSquareText, count: conversations.length },
    { key: 'completed', label: 'Finished', icon: CircleCheckBig, count: completed.length },
  ];
  const tab = tabs.some((t) => t.key === params.get('tab')) ? params.get('tab') : 'overview';
  const attention = attentionItems(data);
  const { earned } = earningsFrom(data);

  const workRow = (l) => <Row key={l.id} to={link(l)} listing={l} status={l.worker_status === 'review' ? 'review' : l.status} detail={dueText(l)} amount={l.budget} action="Open workspace" />;

  return (
    <div>
      <PageHeading title={`Hi ${user?.full_name?.split(' ')[0] || 'there'}`} action={<Link to="/new" className="btn-primary"><Plus className="h-4 w-4" /> Create a post</Link>}>
        Your work, posts and messages in one place.
      </PageHeading>

      <Tabs label="Dashboard sections" items={tabs} value={tab} onChange={(key) => setParams(key === 'overview' ? {} : { tab: key }, { replace: true })} />
      {error && <div className="mt-4"><ErrorState message={error} onRetry={load} /></div>}

      <div className="mt-6">
        {tab === 'overview' && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Working on" value={work.length} icon={Hammer} to="/dashboard?tab=work" tone="bg-freelance text-white" />
              <StatCard label="Open posts" value={posted.filter((l) => l.status === 'open').length} icon={FileText} to="/dashboard?tab=posts" tone="bg-exchange text-white" />
              <StatCard label="Bids waiting" value={bids.filter((b) => b.status === 'pending').length} icon={Gavel} to="/dashboard?tab=bids" tone="bg-team text-white" />
              <StatCard label="Earned" value={formatINR(earned)} icon={Wallet} to="/earnings" tone="bg-sun text-ink" />
            </div>

            <section>
              <h2 className="mb-3 text-xl font-bold">Needs your attention</h2>
              {attention.length === 0 ? (
                <p className="card text-sm text-cw-text-2">You’re all caught up.</p>
              ) : (
                <ul className="grid gap-3 md:grid-cols-2">
                  {attention.slice(0, 6).map(({ key, icon: Icon, to, text }) => (
                    <li key={key}>
                      <Link to={to} className="card card-link flex h-full items-center gap-3 !p-4 text-sm font-semibold">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sun text-ink"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                        <span className="min-w-0 flex-1">{text}</span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-cw-text-3" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="mb-3 text-xl font-bold">In progress</h2>
              {data.all_involved.length === 0 ? (
                <EmptyState icon={Hammer} title="Nothing in progress" action={Browse}>Bid on a task, propose a swap or post something to get going.</EmptyState>
              ) : (
                <List>{data.all_involved.map(workRow)}</List>
              )}
            </section>
          </div>
        )}

        {tab === 'work' &&
          (work.length === 0 ? (
            <EmptyState icon={Hammer} title="No work assigned to you" action={Browse}>When a bid, swap or team request is accepted, the work shows up here.</EmptyState>
          ) : (
            <List>{work.map(workRow)}</List>
          ))}

        {tab === 'posts' &&
          (posted.length === 0 ? (
            <EmptyState icon={FileText} title="You haven’t posted anything" action={<Link to="/new" className="btn-primary">Create your first post</Link>}>Post a paid task, a skill swap or a team.</EmptyState>
          ) : (
            <List>
              {posted.map((l) => (
                <Row
                  key={l.id}
                  to={link(l)}
                  listing={l}
                  status={l.status}
                  amount={l.budget}
                  detail={[`Posted ${formatDate(l.created_at)}`, l.is_quick ? 'Quick task' : l.mode === 'freelance' && `${l.bids_count ?? 0} ${l.bids_count === 1 ? 'bid' : 'bids'}`].filter(Boolean).join(' · ')}
                  extra={l.status !== 'open' && l.status !== 'in_progress' && (
                    <Link to={`/${l.is_quick ? 'quick' : 'new'}?from=${l.id}`} className="btn-ghost relative z-10"><RotateCcw className="h-4 w-4" /> Post again</Link>
                  )}
                />
              ))}
            </List>
          ))}

        {tab === 'bids' &&
          (bids.length === 0 ? (
            <EmptyState icon={Gavel} title="No bids yet" action={<Link to="/browse?mode=freelance" className="btn-primary">See paid tasks</Link>}>Find a task you can do and offer your price.</EmptyState>
          ) : (
            <List>
              {bids.map((b) => (
                <Row key={b.id} to={b.listing && link(b.listing)} listing={b.listing} status={b.status} amount={b.amount} detail={`${formatDate(b.created_at)}${b.message ? ` · ${b.message}` : ''}`} action="View" />
              ))}
            </List>
          ))}

        {tab === 'messages' && <Messages conversations={conversations} />}

        {tab === 'completed' &&
          (completed.length === 0 ? (
            <EmptyState icon={CircleCheckBig} title="Nothing finished yet">Work appears here once it is paid and marked as completed.</EmptyState>
          ) : (
            <List>{completed.map((l) => <Row key={l.id} to={link(l)} listing={l} status={l.status} amount={l.budget} detail={`Finished ${formatDate(l.updated_at || l.created_at)}`} action="Reviews" />)}</List>
          ))}

        {tab === 'overview' && payments.length > 0 && (
          <p className="mt-6 text-sm text-cw-text-3">SkillBridge never holds your money and takes no cut of what you earn.</p>
        )}
      </div>
    </div>
  );
}
