import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import { DEMO_POSTS } from '../lib/demoPosts';

/** Open posts from the student's own college, or the examples when nobody is signed in. */
export function usePosts() {
  const { user, loading } = useAuth();
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState('');
  const userId = user?.id;
  // Answers that arrive after somebody signs in or out are dropped
  const viewer = useRef(userId);
  viewer.current = userId;

  const load = useCallback(async () => {
    if (loading) return;
    if (!userId) {
      setPosts(DEMO_POSTS);
      setError('');
      return;
    }
    try {
      const { listings } = await api.listings.list();
      if (viewer.current !== userId) return;
      setPosts(listings);
      setError('');
    } catch (err) {
      if (viewer.current !== userId) return;
      setPosts((old) => old ?? []);
      setError(err.message);
    }
  }, [userId, loading]);

  useEffect(() => {
    setPosts(null);
    load();
  }, [load]);

  return { posts, error, load };
}
