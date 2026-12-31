import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../lib/api';
import { disconnectPush, keepPushOn } from '../lib/push';

/**
 * React context provider for AuthContext.
 * @author = kruthinraj
 * @date = 2026-08-22
 */

const AuthContext = createContext(null);
const NO_STAFF = { role: null, permissions: [] };

/** Returns true if the profile is considered "empty" and needs setup. */
export function isProfileIncomplete(user) {
  return !user?.full_name || user.full_name.trim() === '';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [staff, setStaff] = useState(NO_STAFF);

  const [college, setCollege] = useState(null);

  /** Loads the account, the admin sections it may open and its college. The server checks again on every request. */
  const loadMe = useCallback(async () => {
    const me = await api.auth.me();
    setStaff(me.staff || NO_STAFF);
    setCollege(me.college || null);
    setUser(me.user);
    return me.user;
  }, []);
  const signOut = useCallback(() => {
    // The next person at this device must not see this student's messages
    disconnectPush().catch(() => {});
    tokenStore.clear();
    setUser(null);
    setStaff(NO_STAFF);
    setCollege(null);
  }, []);
  const startSession = useCallback(
    async (token) => {
      tokenStore.set(token);
      try {
        return await loadMe();
      } catch (err) {
        signOut();
        throw err;
      }
    },
    [loadMe, signOut]
  );

  useEffect(() => {
    if (!tokenStore.get()) {
      setLoading(false);
      return;
    }

    loadMe()
      .catch(() => tokenStore.clear())
      .finally(() => setLoading(false));
  }, [loadMe]);

  const userId = user?.id;
  useEffect(() => {
    if (userId) keepPushOn(userId).catch(() => {});
  }, [userId]);

  useEffect(() => {
    window.addEventListener('unauthorized', signOut);
    return () => window.removeEventListener('unauthorized', signOut);
  }, [signOut]);

  const requestOtp = useCallback((email, purpose) => api.auth.requestOtp(email, purpose), []);

  const loginWithPassword = useCallback(async (email, password) => {
    const { token } = await api.auth.login(email, password);
    return { isNewUser: isProfileIncomplete(await startSession(token)) };
  }, [startSession]);

  const register = useCallback(async (email, password, code, rollNumber) => {
    const { token } = await api.auth.register(email, password, code, rollNumber);
    await startSession(token);
  }, [startSession]);

  const resetPassword = useCallback(async (email, code, password) => {
    const { token } = await api.auth.resetPassword(email, code, password);
    await startSession(token);
  }, [startSession]);

  const value = useMemo(
    () => ({
      user,
      setUser,
      loading,
      staff,
      college,
      setCollege,
      requestOtp,
      loginWithPassword,
      register,
      resetPassword,
      signOut,
    }),
    [user, loading, staff, college, requestOtp, loginWithPassword, register, resetPassword, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
