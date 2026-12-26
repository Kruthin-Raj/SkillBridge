import { useState } from 'react';
import { useToast } from '../../context/ToastContext';

export function Section({ title, text, children }) {
  return (
    <section className="card animate-fade-in sm:!p-7">
      <h2 className="text-2xl font-extrabold">{title}</h2>
      {text && <p className="mt-1 text-sm text-cw-text-2">{text}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** Runs a save and shows its result. Resolves to true when it worked. */
export function useSave() {
  const toast = useToast();
  const [saving, setSaving] = useState(false);
  const save = async (action, message) => {
    setSaving(true);
    try {
      await action();
      if (message) toast(message);
      return true;
    } catch (err) {
      toast(err.message || 'Could not save. Please try again.', 'error');
      return false;
    } finally {
      setSaving(false);
    }
  };
  return { save, saving };
}
