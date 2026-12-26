import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

/** The posts this student has saved, shared by every card on the page. */
const SavedContext = createContext({ savedIds: new Set(), toggleSaved: () => {} });

export function SavedProvider({ children }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [savedIds, setSavedIds] = useState(new Set());
  const userId = user?.id;

  useEffect(() => {
    setSavedIds(new Set());
    if (!userId) return undefined;
    let current = true;
    api.saved
      .list()
      .then(({ ids }) => current && setSavedIds(new Set(ids)))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [userId]);

  const toggleSaved = useCallback(
    async (id) => {
      if (!userId) {
        toast('Sign in to save posts');
        navigate('/login');
        return;
      }
      const saving = !savedIds.has(id);
      const apply = (on) =>
        setSavedIds((prev) => {
          const next = new Set(prev);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });
      apply(saving);
      try {
        await (saving ? api.saved.add(id) : api.saved.remove(id));
        toast(saving ? 'Saved. Find it under Saved posts.' : 'Removed from saved posts');
      } catch (err) {
        apply(!saving);
        toast(err.message, 'error');
      }
    },
    [userId, savedIds, toast, navigate]
  );

  const value = useMemo(() => ({ savedIds, toggleSaved }), [savedIds, toggleSaved]);
  return <SavedContext.Provider value={value}>{children}</SavedContext.Provider>;
}

export const useSaved = () => useContext(SavedContext);
