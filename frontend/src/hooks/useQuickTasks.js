import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { useLiveRefresh } from './useLiveRefresh';

/** The Quick Picks board of the student's own college. Minutes count here, so it refreshes often. */
export function useQuickTasks(intervalMs = 8000) {
  const { user } = useAuth();
  const [tasks, setTasks] = useState(null);
  const [error, setError] = useState('');
  const userId = user?.id;

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const { listings } = await api.quick.list();
      setTasks(listings);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [userId]);
  useEffect(() => {
    setTasks(null);
    load();
  }, [load]);
  useLiveRefresh(load, { intervalMs, enabled: Boolean(userId) });

  return { tasks, error, load };
}
