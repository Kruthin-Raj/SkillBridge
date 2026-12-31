import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronDown, ImagePlus, LifeBuoy, MessageSquareText, Plus, X } from 'lucide-react';
import TicketChat from '../components/TicketChat';
import { EmptyState, ErrorState, Field, ListSkeleton, PageHeading, StatusBadge, Tabs } from '../components/ui';
import { useAuth } from '../context/AuthContext';
import { usePaymentConfig } from '../hooks/usePaymentConfig';
import { useToast } from '../context/ToastContext';
import { useLiveRefresh } from '../hooks/useLiveRefresh';
import { api } from '../lib/api';
import { timeAgo } from '../lib/format';
import { compressImage } from '../utils/imageCompressor';

/**
 * Help and support: answers, new tickets and conversations with the team.
 * @author = kruthinraj
 * @date = 2026-10-15
 */

const CATEGORIES = [
  ['account', 'My account or college email'],
  ['payment_dispute', 'A payment or task dispute'],
  ['listing_help', 'Posts, teams and swaps'],
  ['bug_report', 'Something is not working'],
  ['feature_request', 'An idea for SkillBridge'],
  ['general', 'A general question'],
  ['other', 'Something else'],
];
const FAQS = [
  ['Why do I need a college email address?', 'It keeps SkillBridge for students only. Everyone you meet here has confirmed an address from a college on our list.'],
  ['How does a skill swap work?', 'Create a swap with a skill you can teach and one you want to learn. When someone’s proposal is accepted, a private chat opens so you can agree on times.'],
  ['What if someone does not deliver, or tries to cheat me?', 'Report them from their profile or the task page, or send us a ticket with screenshots. We can look at the task, warn the student or block the account.'],
  ['How do ratings work?', 'When a task, swap or team is finished, the people in it can review each other. Your profile shows the average.'],
  ['Who can see my posts and profile?', 'Signed-in students of your own college, and the SkillBridge team. Visitors only see example posts. If your college has several campuses, you only see students and posts from the campus you chose.'],
  ['I chose the wrong campus. Can I change it?', 'Not by yourself, so that campuses stay separate. Send us a ticket with your roll number and we will check it and move you.'],
  ['Who can see my UPI ID?', 'Only the person who has to pay you, once you are working on their task. It is never on your public profile.'],
  ['How do I post the same task again?', 'Open the old post, or find it under My posts on your dashboard, and choose Post again. The form is filled in for you.'],
];

const DIRECT_FAQS = [
  ['Does SkillBridge take a fee?', 'No. You agree on a price and pay each other directly by UPI or in cash. SkillBridge never holds your money.'],
];
const onlineFaqs = (fee) => [
  ['Does SkillBridge take a fee?', `The student who does the work gets the full price. ${fee ? `Paying online adds ${fee}%, shown before you pay.` : 'Paying online costs nothing extra.'} Paying each other directly is free.`],
  ['Is it safe to pay online?', 'Cashfree, a licensed payment company, holds the money until you approve the work. If something is wrong, choose “Report a problem” on the task before the date shown there, and our team decides. SkillBridge itself never holds your money.'],
  ['When do I get my money?', 'After the payer approves your work, usually on the next working day. If they do nothing, you are paid on the date shown on the task.'],
  ['Why do you ask for my PAN?', 'Indian rules require it before a payment company may pay you. It goes straight to Cashfree and SkillBridge does not store it.'],
];

function NewTicket({ onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState({ category: 'account', subject: '', description: '', priority: 'medium' });
  const [proof, setProof] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      setProof(await compressImage(file));
    } catch (err) {
      toast(err.message || 'Could not use that picture', 'error');
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      const { ticket } = await api.support.createTicket({ ...form, subject: form.subject.trim(), description: form.description.trim(), proof_url: proof });
      toast('Ticket sent');
      onCreated(ticket.id);
    } catch (err) {
      toast(err.message, 'error');
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card mx-auto max-w-2xl space-y-5 sm:!p-7">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="What is it about?"><select value={form.category} onChange={set('category')} className="field">{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="How urgent is it?">
          <select value={form.priority} onChange={set('priority')} className="field">
            <option value="low">Not urgent</option>
            <option value="medium">Normal</option>
            <option value="high">It is blocking my task</option>
            <option value="urgent">Scam or safety problem</option>
          </select>
        </Field>
      </div>
      <Field label="Subject"><input required minLength={3} maxLength={150} value={form.subject} onChange={set('subject')} className="field" /></Field>
      <Field label="What happened?"><textarea required minLength={10} maxLength={2000} rows={5} value={form.description} onChange={set('description')} className="field" /></Field>
      <div>
        {proof ? (
          <div className="relative inline-block">
            <img src={proof} alt="Your screenshot" className="max-h-40 rounded-lg border border-cw-border" />
            <button type="button" onClick={() => setProof(null)} aria-label="Remove screenshot" className="absolute right-2 top-2 rounded-full bg-ink p-1.5 text-white"><X className="h-4 w-4" /></button>
          </div>
        ) : (
          <button type="button" onClick={() => input.current.click()} className="btn-ghost"><ImagePlus className="h-4 w-4" /> Add a screenshot</button>
        )}
        <input ref={input} type="file" accept="image/*" onChange={choose} className="hidden" />
      </div>
      <button type="submit" disabled={busy} className="btn-primary">{busy ? 'Sending…' : 'Send ticket'}</button>
    </form>
  );
}

function MyTickets({ openId, setOpenId, onNew }) {
  const toast = useToast();
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(
    () =>
      api.support
        .myTickets()
        .then((d) => {
          setTickets(d.tickets);
          setError('');
        })
        .catch((err) => setError(err.message)),
    []
  );
  useEffect(() => {
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs: 20000 });

  if (!tickets) return error ? <ErrorState message={error} onRetry={load} /> : <ListSkeleton />;
  if (tickets.length === 0) return <EmptyState icon={MessageSquareText} title="No tickets yet" action={<button type="button" onClick={onNew} className="btn-primary">Send a ticket</button>}>Your conversations with our team appear here.</EmptyState>;

  const ticket = tickets.find((t) => t.id === openId);
  const resolved = ticket?.status === 'resolved' || ticket?.status === 'closed';
  const setStatus = async (status) => {
    try {
      await api.support.updateStatus(ticket.id, status);
      await load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[20rem_minmax(0,1fr)]">
      <ul className={`space-y-2 ${ticket ? 'hidden lg:block' : ''}`}>
        {tickets.map((t) => (
          <li key={t.id}>
            <button type="button" aria-pressed={t.id === openId} onClick={() => setOpenId(t.id)} className={`card w-full !p-3 text-left ${t.id === openId ? '!border-cw-line !bg-cw-bg-alt' : 'hover:border-cw-line'}`}>
              <span className="flex items-center justify-between gap-2"><StatusBadge status={t.status} /><span className="text-xs text-cw-text-3">{timeAgo(t.updated_at || t.created_at)}</span></span>
              <span className="mt-1.5 block truncate text-sm font-bold">{t.subject}</span>
              <span className="block truncate text-xs text-cw-text-3">{t.last_message || t.description}</span>
            </button>
          </li>
        ))}
      </ul>
      {ticket ? (
        <TicketChat
          key={ticket.id}
          ticket={ticket}
          onSent={load}
          header={
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => setOpenId(null)} aria-label="Back to tickets" className="icon-btn lg:hidden"><ArrowLeft className="h-5 w-5" /></button>
              <h2 className="min-w-0 flex-1 truncate font-bold">{ticket.subject}</h2>
              <button type="button" onClick={() => setStatus(resolved ? 'open' : 'resolved')} className="btn-ghost shrink-0">{resolved ? 'Reopen' : 'Mark as solved'}</button>
            </div>
          }
        />
      ) : (
        <div className="hidden lg:block"><EmptyState icon={MessageSquareText} title="Choose a ticket">The conversation opens here.</EmptyState></div>
      )}
    </div>
  );
}

export default function Support() {
  const { user } = useAuth();
  const payments = usePaymentConfig();
  const faqs = [...(payments.enabled ? onlineFaqs(payments.fee_percent) : DIRECT_FAQS), ...FAQS];
  const [params, setParams] = useSearchParams();
  const [openId, setOpenId] = useState(null);
  const tab = ['new', 'tickets'].includes(params.get('tab')) ? params.get('tab') : 'answers';
  const go = (key) => setParams(key === 'answers' ? {} : { tab: key }, { replace: true });
  const signIn = <EmptyState icon={LifeBuoy} title="Sign in to contact us" action={<Link to="/login" className="btn-primary">Sign in</Link>}>We answer in a private chat linked to your account.</EmptyState>;

  return (
    <div>
      <PageHeading title="Help & support">Find a quick answer, or talk to our team.</PageHeading>
      <Tabs
        label="Support sections"
        value={tab}
        onChange={go}
        items={[
          { key: 'answers', label: 'Answers', icon: LifeBuoy },
          { key: 'new', label: 'Send a ticket', icon: Plus },
          { key: 'tickets', label: 'My tickets', icon: MessageSquareText },
        ]}
      />
      <div className="mt-6">
        {tab === 'answers' && (
          <div className="mx-auto max-w-3xl space-y-3">
            {faqs.map(([question, answer]) => (
              <details key={question} className="card group !p-0">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 font-bold [&::-webkit-details-marker]:hidden">{question}<ChevronDown className="h-5 w-5 shrink-0 text-cw-text-3 transition group-open:rotate-180" aria-hidden="true" /></summary>
                <p className="px-4 pb-4 text-sm leading-relaxed text-cw-text-2">{answer}</p>
              </details>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-ink p-5 text-white">
              <p className="font-bold">Didn’t find your answer?</p>
              <button type="button" onClick={() => go('new')} className="btn-sun">Send a ticket</button>
            </div>
          </div>
        )}
        {tab !== 'answers' && !user && signIn}
        {tab === 'new' && user && (
          <NewTicket
            onCreated={(id) => {
              setOpenId(id);
              go('tickets');
            }}
          />
        )}
        {tab === 'tickets' && user && <MyTickets openId={openId} setOpenId={setOpenId} onNew={() => go('new')} />}
      </div>
    </div>
  );
}
