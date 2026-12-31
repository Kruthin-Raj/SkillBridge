import { useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { isPushOn, pushSupport, turnPushOff, turnPushOn } from '../lib/push';

const HELP = {
  iphone: 'On an iPhone or iPad this works once SkillBridge is on your Home Screen. Open this site in Safari, tap Share, then “Add to Home Screen”. Open SkillBridge from there, sign in and come back to this page.',
  blocked: 'Notifications are blocked for this site. Open your browser’s settings for this site, allow notifications and load this page again.',
  unsupported: 'This app or browser cannot receive them. Open SkillBridge in Chrome, Edge or Firefox on your phone or computer and turn them on there.',
};

function useAlerts() {
  const { user } = useAuth();
  const toast = useToast();
  const [on, setOn] = useState(() => isPushOn(user.id));
  const [support, setSupport] = useState(pushSupport);
  const [busy, setBusy] = useState(false);
  const change = async (wanted) => {
    setBusy(true);
    try {
      await (wanted ? turnPushOn : turnPushOff)(user.id);
      setOn(wanted);
      toast(wanted ? 'Notifications are on for this device' : 'Notifications are off for this device');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setSupport(pushSupport());
      setBusy(false);
    }
  };
  return { on, support, busy, change };
}

/** The switch in Settings. */
export default function PhoneAlerts() {
  const { on, support, busy, change } = useAlerts();
  return (
    <div className={`rounded-xl border-2 p-4 ${on ? 'border-cw-accent bg-cw-accent/10' : 'border-cw-line'}`}>
      <h3 className="flex items-center gap-2 text-lg font-bold"><BellRing className="h-5 w-5 shrink-0" aria-hidden="true" /> {on ? 'On for this device' : 'Get them on this device'}</h3>
      <p className="mt-1 text-sm text-cw-text-2">{HELP[support] ?? (on ? 'You hear from SkillBridge even when it is closed.' : 'Hear about quick tasks, bids and messages even when SkillBridge is closed.')}</p>
      {support === 'ready' && <button type="button" disabled={busy} onClick={() => change(!on)} className={`mt-3 ${on ? 'btn-ghost' : 'btn-primary'}`}>{busy ? 'One moment…' : on ? 'Turn off' : 'Turn on'}</button>}
    </div>
  );
}

const HIDDEN = 'skillbridge.push.asked';

/** A short invitation on Quick Picks, where minutes count. Closing it hides it for good. */
export function PhoneAlertsInvite() {
  const { on, support, busy, change } = useAlerts();
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN) === '1');
  if (on || hidden || support !== 'ready') return null;
  const hide = () => {
    localStorage.setItem(HIDDEN, '1');
    setHidden(true);
  };
  return (
    <div className="mb-6 flex items-center gap-3 rounded-xl bg-sun-soft p-3 text-ink sm:px-4">
      <BellRing className="h-5 w-5 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1 text-sm font-semibold">Get an alert on this device for each new task.</p>
      <button type="button" disabled={busy} onClick={() => change(true)} className="min-h-[2.75rem] shrink-0 rounded-lg bg-ink px-3 text-sm font-bold text-white">{busy ? '…' : 'Turn on'}</button>
      <button type="button" aria-label="Do not show this again" onClick={hide} className="flex h-11 w-9 shrink-0 items-center justify-center"><X className="h-5 w-5" /></button>
    </div>
  );
}
