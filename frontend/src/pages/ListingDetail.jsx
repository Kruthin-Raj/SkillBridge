import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, CircleCheckBig, EyeOff, Flag, Pencil, Repeat2, RotateCcw, Share2, Trash2, Users, Wallet } from 'lucide-react';
import CampusSettlementCard from '../components/CampusSettlementCard';
import ConfirmModal from '../components/ConfirmModal';
import EditListingModal from '../components/EditListingModal';
import ImageModal from '../components/ImageModal';
import ParticipantCard from '../components/ParticipantCard';
import Promote from '../components/Promote';
import QuickPanel, { QuickPrice } from '../components/QuickPanel';
import ReportModal from '../components/ReportModal';
import SaveButton from '../components/SaveButton';
import TaskProgress from '../components/TaskProgress';
import WorkspaceChat from '../components/WorkspaceChat';
import WorkspaceReview from '../components/WorkspaceReview';
import { Avatar, EmptyState, ErrorState, Field, ListSkeleton, ModeBadge, QuickBadge, Stars, StatusBadge, Switch } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { triggerAppRefresh, useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { deadlineInfo, formatDate, formatDateTime, formatINR, timeAgo } from '../lib/format';

/**
 * React page component for ListingDetail view.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

/** Asks for a price (or only a message) and is used for new and edited bids. */
function BidForm({ values, onChange, onSubmit, submitText, children }) {
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Your price (₹)" hint="Up to ₹1,00,000">
        <input type="number" inputMode="numeric" min={1} max={100000} required value={values.amount} onChange={(e) => onChange({ ...values, amount: e.target.value })} className="field" />
      </Field>
      <Field label="Message">
        <textarea rows={3} required minLength={5} value={values.message} onChange={(e) => onChange({ ...values, message: e.target.value })} placeholder="Why you are a good fit, and when you can finish" className="field" />
      </Field>
      <Switch
        label="Hide my name from other students"
        hint="The person who posted this always sees your profile and rating"
        checked={Boolean(values.is_anonymous)}
        onChange={(is_anonymous) => onChange({ ...values, is_anonymous })}
      />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary">{submitText}</button>
        {children}
      </div>
    </form>
  );
}

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-cw-bg-alt text-cw-accent"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0">
        <dt className="text-xs text-cw-text-3">{label}</dt>
        <dd className="break-words font-bold">{children}</dd>
      </div>
    </div>
  );
}

export default function ListingDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [listing, setListing] = useState(null);
  const [bids, setBids] = useState([]);
  const [teamApps, setTeamApps] = useState([]);
  const [listingReviews, setListingReviews] = useState([]);
  const [selectedRevieweeId, setSelectedRevieweeId] = useState('');
  const [form, setForm] = useState({ amount: '', message: '', is_anonymous: true });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletingBidId, setDeletingBidId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [image, setImage] = useState(null);
  
  const [editingBidId, setEditingBidId] = useState(null);
  const [editBidForm, setEditBidForm] = useState({ amount: '', message: '', is_anonymous: true });
  const [bidSort, setBidSort] = useState('newest'); // 'newest', 'price-asc', 'price-desc', 'rating-desc'

  const navigate = useNavigate();

  const [editingPeople, setEditingPeople] = useState(false);
  const [editPeopleVal, setEditPeopleVal] = useState('');
  const [proposingSwap, setProposingSwap] = useState(false);

  const isOwner = user && listing && listing.owner_id === user.id;
  const isParticipant = listing && listing.is_participant;

  const load = useCallback(async () => {
    setError('');
    try {
      const { listing: found } = await api.listings.get(id);
      setListing(found);

      // Bids are only visible to signed-in students.
      if (found.mode === 'freelance' && user) {
        const { bids: list } = await api.bids.forListing(id);
        setBids(list);
      } else if (found.mode === 'team' && user) {
        const { applications: list } = await api.teams.list(id);
        setTeamApps(list);
      }

      if (found.status === 'completed') {
        const revRes = await api.reviews.forListing(id).catch(() => ({ reviews: [] }));
        setListingReviews(revRes.reviews || []);
      } else {
        setListingReviews([]);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    load();
  }, [load]);
  // Bids, status and payments change while people wait on this page
  useLiveRefresh(load, { intervalMs: 5000, enabled: Boolean(id) });

  const handleAction = async (action) => {
    setError('');
    try {
      await action();
      await load();
      triggerAppRefresh();
    } catch (err) {
      setError(err.message);
    }
  };

  const submitBid = (event) => {
    event.preventDefault();
    return handleAction(async () => {
      await api.bids.create({
        listing_id: id,
        amount: Number(form.amount),
        message: form.message.trim(),
        is_anonymous: Boolean(form.is_anonymous),
      });
      setForm({ amount: '', message: '', is_anonymous: true });
    });
  };

  const submitBidEdit = (event, bidId) => {
    event.preventDefault();
    return handleAction(async () => {
      await api.bids.edit(bidId, {
        amount: Number(editBidForm.amount),
        message: editBidForm.message.trim(),
        is_anonymous: Boolean(editBidForm.is_anonymous),
      });
      setEditingBidId(null);
    });
  };

  const submitTeamApp = (event) => {
    event.preventDefault();
    return handleAction(async () => {
      await api.teams.apply({
        listing_id: id,
        message: form.message.trim(),
      });
      setForm({ amount: '', message: '', is_anonymous: true });
    });
  };

  const handleDelete = async () => {
    setError('');
    try {
      await api.listings.delete(id);
      toast('Post deleted');
      navigate('/dashboard?tab=posts');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUpdatePeople = async () => {
    setError('');
    try {
      await api.listings.updatePeopleRequired(id, Number(editPeopleVal));
      setEditingPeople(false);
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  const proposeSwap = async () => {
    if (proposingSwap) return;
    setProposingSwap(true);
    try {
      await handleAction(() =>
        api.exchanges.propose({ listing_id: id, message: 'I would like to swap skills with you.' })
      );
    } finally {
      setProposingSwap(false);
    }
  };

  if (loading) return <ListSkeleton rows={3} className="h-40" />;
  if (!listing) return <ErrorState message={error || 'This post was not found.'} onRetry={load} />;

  const isFreelance = listing.mode === 'freelance';
  const isTeam = listing.mode === 'team';
  const isQuick = Boolean(listing.is_quick);
  const isExpired = listing.status === 'open' && Boolean(deadlineInfo(listing.deadline)?.ended);
  const canAct = Boolean(user) && !isOwner && listing.status === 'open' && !isExpired;
  
  // Determine who to review (the other participant)
  let targetReviewee = null;
  if (isParticipant && listing.status === 'completed') {
    if (isOwner && listing.assigned_users?.length > 0) {
      targetReviewee =
        listing.assigned_users.find((u) => u.id === selectedRevieweeId) ||
        listing.assigned_users[0];
    } else if (!isOwner && listing.owner) {
      targetReviewee = listing.owner;
    }
  }

  const acceptedBid = bids.find((b) => b.status === 'accepted') || null;
  const freelancerUser =
    listing.assigned_users?.find((u) => u.role === 'freelancer') ||
    (acceptedBid ? acceptedBid.bidder : null);

  const sortedBids = [...bids].sort((a, b) => {
    if (bidSort === 'price-asc') return a.amount - b.amount;
    if (bidSort === 'price-desc') return b.amount - a.amount;
    if (bidSort === 'rating-desc') {
      const aRating = a.bidder?.rating_average || 0;
      const bRating = b.bidder?.rating_average || 0;
      return bRating - aRating;
    }
    // newest (default)
    return new Date(b.created_at) - new Date(a.created_at);
  });

  const share = async () => {
    const url = `${window.location.origin}/listings/${listing.id}`;
    try {
      if (navigator.share) await navigator.share({ title: listing.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast('Link copied');
      }
    } catch (err) {
      if (err.name !== 'AbortError') toast('Could not share the link', 'error');
    }
  };
  const working = listing.status === 'in_progress';
  const finished = listing.status === 'completed';
  const deadline = deadlineInfo(listing.deadline);

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 space-y-6">
        <article className="card overflow-hidden !p-0">
          {listing.image_url && (
            <button type="button" onClick={() => setImage(listing.image_url)} className="block w-full border-b border-cw-border" aria-label="Enlarge picture">
              <img src={listing.image_url} alt="" className="max-h-80 w-full object-cover" />
            </button>
          )}
          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              {isQuick ? <QuickBadge /> : <ModeBadge mode={listing.mode} />}
              <StatusBadge status={isExpired ? 'closed' : listing.status}>{isExpired ? 'Deadline passed' : isQuick && working ? 'Picked' : undefined}</StatusBadge>
              <span className="text-sm text-cw-text-3">Posted {timeAgo(listing.created_at)}</span>
            </div>
            <h1 className="mt-3 break-words text-3xl font-extrabold sm:text-4xl">{listing.title}</h1>
            {listing.description && <p className="mt-4 whitespace-pre-line break-words leading-relaxed">{listing.description}</p>}
            {listing.tags?.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-1.5">
                {listing.tags.map((tag) => <Link key={tag} to={`/browse?q=${encodeURIComponent(tag)}`} className="chip min-h-[1.75rem] hover:border-cw-line">{tag}</Link>)}
              </div>
            )}

            <dl className="mt-6 grid gap-4 border-t border-cw-border pt-6 sm:grid-cols-2">
              {isQuick && <Fact icon={Wallet} label="Price"><QuickPrice listing={listing} isOwner={isOwner} onAct={handleAction} /></Fact>}
              {isFreelance && !isQuick && <Fact icon={Wallet} label="Budget"><span className="font-display text-2xl">{formatINR(listing.budget)}</span></Fact>}
              {listing.mode === 'exchange' && (
                <>
                  <Fact icon={ArrowRight} label="They can teach">{listing.skill_offered}</Fact>
                  <Fact icon={Repeat2} label="They want to learn">{listing.skill_wanted}</Fact>
                </>
              )}
              {isTeam && (
                <Fact icon={Users} label="Looking for">
                  {editingPeople ? (
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <input type="number" min="1" max="100" aria-label="People needed" className="field !w-24" value={editPeopleVal} onChange={(e) => setEditPeopleVal(e.target.value)} />
                      <button type="button" onClick={handleUpdatePeople} className="btn-primary">Save</button>
                      <button type="button" onClick={() => setEditingPeople(false)} className="btn-ghost">Cancel</button>
                    </span>
                  ) : (
                    <>
                      {listing.people_required} {listing.people_required === 1 ? 'person' : 'people'}
                      {isOwner && listing.status === 'open' && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditPeopleVal(listing.people_required);
                            setEditingPeople(true);
                          }}
                          className="ml-2 text-sm text-cw-accent underline"
                        >
                          Change
                        </button>
                      )}
                    </>
                  )}
                </Fact>
              )}
              {deadline && (
                <Fact icon={CalendarDays} label={isQuick ? 'Needed by' : 'Deadline'}>
                  {isQuick ? formatDateTime(listing.deadline) : formatDate(listing.deadline)}
                  {listing.status !== 'completed' && !(isQuick && deadline.ended) && <span className={`block text-sm font-semibold ${deadline.urgent || deadline.ended ? 'text-red-700' : 'text-cw-text-3'}`}>{deadline.label}</span>}
                </Fact>
              )}
            </dl>

            <div className="mt-6 flex flex-wrap gap-2 border-t border-cw-border pt-5">
              {!isOwner && !isQuick && <SaveButton listingId={listing.id} withLabel />}
              <button type="button" onClick={share} className="btn-ghost"><Share2 className="h-4 w-4" /> Share</button>
              {isOwner && !isQuick && listing.status === 'open' && <button type="button" onClick={() => setIsEditing(true)} className="btn-ghost"><Pencil className="h-4 w-4" /> Edit</button>}
              {isOwner && <Link to={`/${isQuick ? 'quick' : 'new'}?from=${listing.id}`} className="btn-ghost"><RotateCcw className="h-4 w-4" /> Post again</Link>}
              {isOwner && <button type="button" onClick={() => setShowDeleteConfirm(true)} className="btn-ghost text-red-700"><Trash2 className="h-4 w-4" /> Delete</button>}
              {user && !isOwner && <button type="button" onClick={() => setIsReportModalOpen(true)} className="btn-ghost text-red-700"><Flag className="h-4 w-4" /> Report</button>}
            </div>
          </div>
        </article>

        {error && <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{error}</p>}

        {user && isParticipant && working && !isQuick && (
          <TaskProgress listingId={listing.id} currentStatus={listing.worker_status} onUpdate={(updated) => setListing({ ...listing, worker_status: updated.worker_status })} />
        )}

        {isOwner && working && (
          <section className="card flex flex-wrap items-center gap-4 !border-2 !border-cw-accent">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="text-lg font-bold">Is the work finished?</h2>
              <p className="text-sm text-cw-text-2">{isFreelance ? 'Complete the task once you have the work and have paid.' : 'Complete it when you are both done.'} You can then leave reviews.</p>
            </div>
            <button type="button" onClick={() => setConfirmFinish(true)} className="btn-primary"><CircleCheckBig className="h-4 w-4" /> Mark as completed</button>
          </section>
        )}

        {finished && user && isParticipant && targetReviewee && (
          <section className="space-y-3">
            {listing.has_reviewed ? (
              <p className="card text-sm font-semibold">Your review is in. Thank you.</p>
            ) : (
              <>
                {isOwner && listing.assigned_users?.length > 1 && (
                  <Field label="Who are you reviewing?" className="card">
                    <select value={targetReviewee.id} onChange={(e) => setSelectedRevieweeId(e.target.value)} className="field">
                      {listing.assigned_users.map((u) => <option key={u.id} value={u.id}>{u.full_name || 'Teammate'}</option>)}
                    </select>
                  </Field>
                )}
                <WorkspaceReview
                  key={targetReviewee.id}
                  listingId={listing.id}
                  reviewee={targetReviewee}
                  onReviewSubmitted={async () => {
                    await load();
                    triggerAppRefresh();
                  }}
                />
              </>
            )}
          </section>
        )}

        {listingReviews.length > 0 && (
          <section className="card">
            <h2 className="text-xl font-bold">Reviews</h2>
            <ul className="mt-3 divide-y divide-cw-border">
              {listingReviews.map((rev) => (
                <li key={rev.id} className="py-4 first:pt-0 last:pb-0">
                  <p className="text-sm">
                    <Link to={`/users/${rev.reviewer_id}`} className="font-bold hover:underline">{rev.reviewer?.full_name || 'Student'}</Link>
                    <span className="text-cw-text-3"> reviewed </span>
                    <Link to={`/users/${rev.reviewee_id}`} className="font-bold hover:underline">{rev.reviewee?.full_name || 'Student'}</Link>
                  </p>
                  <Stars rating={rev.rating} />
                  {rev.comment && <p className="mt-1 whitespace-pre-line break-words text-sm">{rev.comment}</p>}
                  {rev.image_url && <button type="button" onClick={() => setImage(rev.image_url)} className="mt-2 block"><img src={rev.image_url} alt="Review attachment, press to enlarge" className="max-h-40 rounded-lg border border-cw-border" /></button>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {finished && !isOwner && !isParticipant && (
          <EmptyState icon={CircleCheckBig} title="This post is finished">Its bids and messages are private.</EmptyState>
        )}

        {user && isFreelance && !isQuick && (listing.status === 'open' || isOwner || isParticipant) && (
          <section className="card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Bids ({bids.length})</h2>
              {isOwner && bids.length > 1 && (
                <select aria-label="Sort bids" className="field w-auto" value={bidSort} onChange={(e) => setBidSort(e.target.value)}>
                  <option value="newest">Newest first</option>
                  <option value="price-asc">Lowest price</option>
                  <option value="price-desc">Highest price</option>
                  <option value="rating-desc">Best rated</option>
                </select>
              )}
            </div>

            {bids.length === 0 && <p className="text-sm text-cw-text-2">{isOwner ? 'No bids yet. Share the post so more people see it.' : 'No bids yet. Yours could be the first.'}</p>}
            <ul className="space-y-3">
              {sortedBids.map((bid) => {
                const isMyBid = user.id === (bid.bidder?.id ?? bid.bidder_id);
                if (editingBidId === bid.id) {
                  return (
                    <li key={bid.id} className="rounded-xl border-2 border-cw-line p-4">
                      <BidForm values={editBidForm} onChange={setEditBidForm} onSubmit={(e) => submitBidEdit(e, bid.id)} submitText="Save bid">
                        <button type="button" onClick={() => setEditingBidId(null)} className="btn-ghost">Cancel</button>
                      </BidForm>
                    </li>
                  );
                }
                const who = (
                  <>
                    <Avatar user={bid.bidder} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-bold">{bid.bidder?.full_name || 'Student'}{isMyBid && ' (you)'}</span>
                      <span className="block text-xs text-cw-text-3">{bid.bidder?.rating_count === 0 || !bid.bidder?.rating_average ? 'No reviews yet' : `Rated ${Number(bid.bidder.rating_average).toFixed(1)}`} · {timeAgo(bid.created_at)}</span>
                    </span>
                  </>
                );
                const canChange = isMyBid && bid.status === 'pending' && listing.status === 'open' && !isExpired;
                return (
                  <li key={bid.id} className={`rounded-xl border p-4 ${bid.status === 'accepted' ? 'border-cw-accent bg-cw-accent/10' : 'border-cw-border'}`}>
                    <div className="flex items-start justify-between gap-3">
                      {bid.bidder?.id ? <Link to={`/users/${bid.bidder.id}`} className="flex min-w-0 items-center gap-3 hover:underline">{who}</Link> : <div className="flex min-w-0 items-center gap-3">{who}</div>}
                      <span className="shrink-0 font-display text-xl font-extrabold tabular-nums">{formatINR(bid.amount)}</span>
                    </div>
                    <p className="mt-3 break-words text-sm">{bid.message}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <StatusBadge status={bid.status} />
                      {bid.is_anonymous && (isOwner || isMyBid) && <span className="inline-flex items-center gap-1 text-xs text-cw-text-3"><EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Name hidden from other students</span>}
                      <span className="ml-auto flex gap-2">
                        {canChange && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                setEditBidForm({ amount: bid.amount, message: bid.message, is_anonymous: typeof bid.is_anonymous === 'boolean' ? bid.is_anonymous : true });
                                setEditingBidId(bid.id);
                              }}
                              className="btn-ghost"
                            >
                              Edit
                            </button>
                            <button type="button" onClick={() => setDeletingBidId(bid.id)} className="btn-ghost text-red-700">Withdraw</button>
                          </>
                        )}
                        {isOwner && bid.status === 'pending' && listing.status === 'open' && !isExpired && (
                          <button type="button" onClick={() => handleAction(() => api.bids.accept(bid.id))} className="btn-primary">Accept</button>
                        )}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            {!isOwner && isExpired && <p className="mt-4 text-sm text-cw-text-3">The deadline has passed, so new bids are closed.</p>}
          </section>
        )}

        {canAct && isFreelance && !isQuick && (
          <section id="bid" className="card scroll-mt-24">
            <h2 className="mb-4 text-xl font-bold">Place a bid</h2>
            <BidForm values={form} onChange={setForm} onSubmit={submitBid} submitText="Place bid" />
          </section>
        )}

        {user && isTeam && (
          <section className="card">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">{isOwner ? `Applications (${teamApps.length})` : 'Join this team'}</h2>
              {isOwner && (listing.status === 'open' || listing.status === 'closed') && (
                <button type="button" onClick={() => handleAction(() => api.listings.setStatus(id, listing.status === 'open' ? 'closed' : 'open'))} className="btn-ghost">
                  {listing.status === 'open' ? 'Stop applications' : 'Reopen applications'}
                </button>
              )}
            </div>
            <ul className="space-y-3">
              {teamApps.map((app) => (
                <li key={app.id} className="rounded-xl border border-cw-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link to={`/users/${app.applicant?.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
                      <Avatar user={app.applicant} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-bold">{app.applicant?.full_name || 'Student'}</span>
                        <span className="block truncate text-xs text-cw-text-3">{[].concat(app.applicant?.skills_offered ?? []).join(', ')}</span>
                      </span>
                    </Link>
                    <StatusBadge status={app.status} />
                  </div>
                  {app.message && <p className="mt-3 break-words text-sm">{app.message}</p>}
                  {isOwner && app.status === 'pending' && listing.status === 'open' && <button type="button" onClick={() => handleAction(() => api.teams.accept(app.id))} className="btn-primary mt-3">Accept</button>}
                  {isOwner && app.status === 'accepted' && <button type="button" onClick={() => handleAction(() => api.teams.remove(app.id))} className="btn-ghost mt-3 text-red-700">Remove from team</button>}
                </li>
              ))}
            </ul>
            {isOwner && teamApps.length === 0 && <p className="text-sm text-cw-text-2">No applications yet.</p>}
            {canAct && teamApps.length === 0 && (
              <form onSubmit={submitTeamApp} className="space-y-4">
                <Field label="Why do you want to join?"><textarea rows={3} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="What you can do and how much time you have" className="field" /></Field>
                <button type="submit" className="btn-primary">Apply to join</button>
              </form>
            )}
            {!isOwner && teamApps.length === 0 && !canAct && <p className="text-sm text-cw-text-2">This team is not taking new members.</p>}
          </section>
        )}
      </div>

      <aside className="min-w-0 space-y-4 lg:sticky lg:top-24">
        {!user && (
          <div className="card">
            <h2 className="text-lg font-bold">Interested?</h2>
            <p className="mb-4 mt-1 text-sm text-cw-text-2">Sign in with your college email to bid, swap or join.</p>
            <div className="flex flex-wrap gap-2">
              <Link to="/login" className="btn-primary">Sign in</Link>
              <Link to="/register" className="btn-ghost">Join free</Link>
            </div>
          </div>
        )}

        {canAct && isFreelance && !isQuick && !bids.some((b) => user.id === (b.bidder?.id ?? b.bidder_id)) && <a href="#bid" className="btn-primary flex h-12 text-base">Place a bid</a>}

        {user && listing.mode === 'exchange' && !isOwner && listing.status === 'open' && (
          <div className="card">
            {listing.my_exchange ? (
              <>
                <div className="flex items-center justify-between gap-2"><h2 className="font-bold">Your swap proposal</h2><StatusBadge status={listing.my_exchange.status} /></div>
                <Link to="/exchanges" className="btn-ghost mt-4">See your swaps</Link>
              </>
            ) : (
              <>
                <h2 className="text-lg font-bold">Swap skills</h2>
                <p className="mb-4 mt-1 text-sm text-cw-text-2">Teach {listing.skill_wanted} and learn {listing.skill_offered}. If they accept, a private chat opens.</p>
                <button type="button" onClick={proposeSwap} disabled={proposingSwap} className="btn-primary w-full">{proposingSwap ? 'Sending…' : 'Propose a swap'}</button>
              </>
            )}
          </div>
        )}

        {isQuick && user && <QuickPanel listing={listing} isOwner={isOwner} isParticipant={isParticipant} isExpired={isExpired} onAct={handleAction} onReload={load} />}
        {isOwner && listing.status === 'open' && !isExpired && <Promote listing={listing} onChanged={load} />}
        {isQuick && isParticipant && working && <WorkspaceChat key={`chat-${listing.accepted_bid_id}`} listingId={listing.id} />}

        {isFreelance && isParticipant && (working || finished) && (
          <CampusSettlementCard key={isQuick ? `pay-${listing.accepted_bid_id}` : `pay-${listing.id}`} listing={listing} acceptedBid={acceptedBid} currentUser={user} isOwner={isOwner} freelancer={freelancerUser} onNotifyChat={(msg) => api.messages.send(listing.id, msg).catch(() => {})} />
        )}

        {working || finished ? (
          <section className="space-y-2">
            <h2 className="text-lg font-bold">People</h2>
            {listing.owner && <ParticipantCard user={listing.owner} role="Posted this" listingId={listing.id} />}
            {listing.assigned_users?.map((a) => <ParticipantCard key={a.id} user={a} role={a.role} listingId={listing.id} />)}
          </section>
        ) : (
          listing.owner && (
            <Link to={`/users/${listing.owner.id}`} className="card card-link block">
              <p className="mb-3 text-sm text-cw-text-3">Posted by</p>
              <div className="flex items-center gap-3">
                <Avatar user={listing.owner} size="md" />
                <div className="min-w-0">
                  <p className="truncate font-bold">{isOwner ? 'You' : listing.owner.full_name || 'Student'}</p>
                  {listing.owner.rating_count > 0 ? <Stars rating={listing.owner.rating_average} /> : <p className="text-sm text-cw-text-3">No reviews yet</p>}
                </div>
              </div>
            </Link>
          )
        )}

        {user && isParticipant && working && !isQuick && <WorkspaceChat listingId={listing.id} />}
      </aside>

      {isReportModalOpen && <ReportModal reportedUser={listing.owner || { id: listing.owner_id, full_name: 'Listing owner' }} listingId={listing.id} onClose={() => setIsReportModalOpen(false)} />}
      {image && <ImageModal src={image} alt="Picture" onClose={() => setImage(null)} />}
      {isEditing && (
        <EditListingModal
          listing={listing}
          onClose={() => setIsEditing(false)}
          onUpdated={() => {
            setIsEditing(false);
            toast('Post updated');
            load();
          }}
        />
      )}
      {confirmFinish && (
        <ConfirmModal
          title="Mark as completed?"
          message="This closes the work for everyone involved and cannot be undone."
          confirmText="Mark as completed"
          onConfirm={() => handleAction(() => api.listings.setStatus(id, 'completed'))}
          onClose={() => setConfirmFinish(false)}
        />
      )}
      {showDeleteConfirm && (
        <ConfirmModal title="Delete this post?" message={`“${listing.title}” will be deleted for good.`} confirmText="Delete post" isDestructive onConfirm={handleDelete} onClose={() => setShowDeleteConfirm(false)} />
      )}
      {deletingBidId && (
        <ConfirmModal
          title="Withdraw your bid?"
          message="You can place a new bid later while the post is still open."
          confirmText="Withdraw bid"
          isDestructive
          onConfirm={() => handleAction(() => api.bids.delete(deletingBidId))}
          onClose={() => setDeletingBidId(null)}
        />
      )}
    </div>
  );
}
