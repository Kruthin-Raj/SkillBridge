import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, LogOut, Mail, Monitor, Moon, Sun } from 'lucide-react';
import PasswordInput from '../../components/PasswordInput';
import PhoneAlerts from '../../components/PhoneAlerts';
import { Field, Switch } from '../../components/ui';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { api } from '../../lib/api';
import { downloadFile, formatDate } from '../../lib/format';
import { Section, useSave } from './shared';

export function PaymentsSection() {
  const { user, setUser } = useAuth();
  const { save, saving } = useSave();
  const cacheKey = `skillbridge_upi_${user.id}`;
  const [upi, setUpi] = useState(user.upi_id || localStorage.getItem(cacheKey) || '');

  const submit = (event) => {
    event.preventDefault();
    const clean = upi.trim();
    save(async () => {
      const { user: updated } = await api.users.updateMe({ upi_id: clean });
      setUser(updated);
      // The payment card on a task reads this copy first
      if (clean) localStorage.setItem(cacheKey, clean);
      else localStorage.removeItem(cacheKey);
    }, clean ? 'UPI ID saved' : 'UPI ID removed');
  };

  return (
    <Section title="Payments" text="Students pay each other directly, by UPI or in cash. SkillBridge never holds that money and cannot refund it.">
      <form onSubmit={submit} className="max-w-md space-y-4">
        <Field label="Your UPI ID" hint="Shown only to the person who has to pay you for a task.">
          <input className="field" value={upi} onChange={(e) => setUpi(e.target.value)} maxLength={80} pattern="\s*[\w.\-]+@[A-Za-z0-9.\-]+\s*" title="It looks like name@bank" placeholder="name@bank" autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Field>
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Save UPI ID'}</button>
      </form>
    </Section>
  );
}

const NOTICES = [
  { types: ['message'], label: 'Chat messages', hint: 'Only on your devices, not under the bell' },
  { types: ['quick_task'], label: 'New quick tasks', hint: 'A classmate needs something in the next minutes or hours' },
  { types: ['quick_update'], label: 'Changes to your quick tasks', hint: 'Someone picks your task, gives it back or takes over from you' },
  { types: ['new_bid'], label: 'New bids', hint: 'Someone bids on your task' },
  { types: ['bid_accepted', 'bid_rejected'], label: 'Replies to your bids', hint: 'Your bid is accepted or not chosen' },
  { types: ['exchange_proposal'], label: 'Swap proposals', hint: 'Someone wants to swap skills with you' },
  { types: ['team_application', 'team_accepted', 'team_removed'], label: 'Teams', hint: 'Requests to join, and changes to your place in a team' },
  { types: ['listing_completed'], label: 'Finished work', hint: 'One of your posts is marked as completed' },
  { types: ['announcement'], label: 'Announcements', hint: 'News and events from SkillBridge' },
];

/** Switches save at once and go back if saving fails. */
function useInstantSave(details, setDetails) {
  const { save, saving } = useSave();
  const change = async (patch) => {
    const before = details;
    setDetails({ ...details, ...patch });
    const ok = await save(async () => setDetails((await api.users.saveDetails(patch)).details));
    if (!ok) setDetails(before);
  };
  return { change, saving };
}

export function NotificationsSection({ details, setDetails }) {
  const { change, saving } = useInstantSave(details, setDetails);
  const muted = details.muted_types;
  const toggle = (types, on) => change({ muted_types: on ? muted.filter((t) => !types.includes(t)) : [...new Set([...muted, ...types])] });
  return (
    <Section title="Notifications" text="Choose what you hear about, under the bell and on your devices. Messages about your account always arrive.">
      <PhoneAlerts />
      <div className="mt-4 divide-y divide-cw-border">
        {NOTICES.map(({ types, label, hint }) => (
          <Switch key={label} label={label} hint={hint} disabled={saving} checked={!types.some((t) => muted.includes(t))} onChange={(on) => toggle(types, on)} />
        ))}
      </div>
    </Section>
  );
}

export function PrivacySection({ details, setDetails }) {
  const { change, saving } = useInstantSave(details, setDetails);
  return (
    <Section title="Privacy" text="Your email address, roll number and UPI ID are never on your public profile.">
      <div className="divide-y divide-cw-border">
        <Switch label="Show me in student search" hint="When off, people can still open your profile from your posts and bids" disabled={saving} checked={details.show_in_search} onChange={(on) => change({ show_in_search: on })} />
        <Switch label="Show my department and year" hint="On your public profile" disabled={saving} checked={details.show_department} onChange={(on) => change({ show_department: on })} />
      </div>
    </Section>
  );
}

const LOOKS = [
  { key: 'light', label: 'Light', icon: Sun },
  { key: 'dark', label: 'Dark', icon: Moon },
  { key: 'system', label: 'Same as device', icon: Monitor },
];

export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  return (
    <Section title="Appearance" text="Saved on this device only.">
      <div role="group" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
        {LOOKS.map(({ key, label, icon: Icon }) => (
          <button key={key} type="button" aria-pressed={theme === key} onClick={() => setTheme(key)} className={`flex items-center gap-3 rounded-xl border-2 p-4 font-semibold sm:flex-col sm:py-7 ${theme === key ? 'border-cw-accent bg-cw-accent/10' : 'border-cw-border hover:border-cw-line'}`}>
            <Icon className="h-6 w-6" aria-hidden="true" /> {label}
          </button>
        ))}
      </div>
    </Section>
  );
}

function ChangePassword() {
  const { user, resetPassword } = useAuth();
  const { save, saving } = useSave();
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [form, setForm] = useState({ code: '', password: '', again: '' });
  const [error, setError] = useState('');
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (!wait) return undefined;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  const send = async () => {
    if (await save(() => api.auth.requestOtp(user.email, 'reset'), `Code sent to ${user.email}`)) {
      setSent(true);
      setWait(60);
    }
  };
  const submit = async (event) => {
    event.preventDefault();
    if (form.password !== form.again) return setError('The two passwords are not the same.');
    setError('');
    if (await save(() => resetPassword(user.email, form.code.trim(), form.password), 'Password changed')) {
      setSent(false);
      setForm({ code: '', password: '', again: '' });
    }
    return undefined;
  };

  if (!sent) {
    return <button type="button" disabled={saving} onClick={send} className="btn-ghost"><Mail className="h-4 w-4" /> {saving ? 'Sending…' : 'Email me a code to change it'}</button>;
  }
  return (
    <form onSubmit={submit} className="max-w-md space-y-4">
      <Field label="6-digit code" hint="Check your college inbox and the spam folder."><input className="field tracking-[0.3em]" required inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} value={form.code} onChange={set('code')} /></Field>
      <div><label htmlFor="new-password" className="label">New password</label><PasswordInput id="new-password" required minLength={6} autoComplete="new-password" value={form.password} onChange={set('password')} /></div>
      <div><label htmlFor="new-password-again" className="label">New password again</label><PasswordInput id="new-password-again" required minLength={6} autoComplete="new-password" value={form.again} onChange={set('again')} /></div>
      {error && <p role="alert" className="text-sm font-semibold text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="btn-primary">{saving ? 'Saving…' : 'Change password'}</button>
        <button type="button" disabled={saving || wait > 0} onClick={send} className="btn-ghost">{wait ? `Send again in ${wait}s` : 'Send a new code'}</button>
      </div>
    </form>
  );
}

export function AccountSection({ details }) {
  const { user, signOut } = useAuth();
  const { save, saving } = useSave();
  const navigate = useNavigate();

  const exportData = () =>
    save(async () => {
      const [dashboard, saved, received, given] = await Promise.all([api.dashboard.get(), api.saved.list(), api.reviews.forUser(user.id), api.reviews.byReviewer(user.id)]);
      const data = { account: user, details, dashboard, saved: saved.listings, reviews_received: received.reviews, reviews_given: given.reviews };
      downloadFile('skillbridge-my-data.json', JSON.stringify(data, null, 2), 'application/json');
    }, 'Your data was downloaded');

  const facts = [['College email', user.email], ['Roll number', user.roll_number || 'Not added'], ['Member since', formatDate(user.created_at)]];
  return (
    <Section title="Account and security">
      <dl className="grid gap-4 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-cw-text-3">{label}</dt>
            <dd className="break-words font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-6 border-t border-cw-border pt-6">
        <h3 className="mb-3 font-bold">Password</h3>
        <ChangePassword />
      </div>
      <div className="mt-6 border-t border-cw-border pt-6">
        <h3 className="font-bold">Your data</h3>
        <p className="mb-3 mt-1 text-sm text-cw-text-2">Download your profile, posts, bids and reviews as one file.</p>
        <button type="button" disabled={saving} onClick={exportData} className="btn-ghost"><Download className="h-4 w-4" /> Download my data</button>
      </div>
      <div className="mt-6 border-t border-cw-border pt-6">
        <button
          type="button"
          onClick={() => {
            signOut();
            navigate('/');
          }}
          className="btn-ghost text-red-700"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>
      </div>
    </Section>
  );
}
