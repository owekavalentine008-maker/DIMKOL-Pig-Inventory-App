import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { clearSavedToken, getAccount, getSavedToken, saveToken } from './api';

const SessionContext = createContext(null);

export function SessionProvider({ children }) {
  const [session, setSession] = useState(null);
  const [token, setToken] = useState(null);
  const [activeFarmId, setActiveFarmId] = useState(null);
  const [loading, setLoading] = useState(Platform.OS !== 'web');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (Platform.OS === 'web') {
      return () => { active = false; };
    }

    async function restoreSession() {
      try {
        const savedToken = await getSavedToken();
        if (!savedToken) return;
        const account = await getAccount(savedToken);
        if (active) {
          setToken(savedToken);
          setSession(account);
          setActiveFarmId(account.farms?.[0]?.id || null);
        }
      } catch (loadError) {
        if (loadError.message?.includes('Session is invalid or expired')) {
          try {
            await clearSavedToken();
          } catch (storageError) {
            if (active) setError(storageError.message || 'Could not clear the expired account session.');
          }
        } else if (active) {
          setError(loadError.message || 'Could not verify your account session.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    restoreSession();
    return () => { active = false; };
  }, []);

  const authenticate = useCallback(async (accessToken) => {
    const account = await getAccount(accessToken);
    await saveToken(accessToken);
    setToken(accessToken);
    setSession(account);
    setActiveFarmId(account.farms?.[0]?.id || null);
    setError('');
    return account;
  }, []);

  const clearSession = useCallback(async () => {
    await clearSavedToken();
    setToken(null);
    setSession(null);
    setActiveFarmId(null);
    setError('');
  }, []);

  const activeFarm = session?.farms?.find((farm) => String(farm.id) === String(activeFarmId))
    || session?.farms?.[0]
    || null;
  const selectFarm = useCallback((farmId) => {
    if (session?.farms?.some((farm) => String(farm.id) === String(farmId))) setActiveFarmId(farmId);
  }, [session]);
  const value = useMemo(() => ({
    session,
    token,
    role: session?.user?.platform_role === 'super_admin'
      ? 'super_admin'
      : activeFarm?.role
      || (Platform.OS === 'web' && !session ? 'auditor' : null),
    scopeData: activeFarm?.scope_data || null,
    farmId: activeFarm?.id || null,
    activeFarm,
    activeFarmId: activeFarm?.id || null,
    selectFarm,
    loading,
    error,
    authenticate,
    clearSession,
  }), [session, token, activeFarm, loading, error, authenticate, clearSession, selectFarm]);

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession must be used inside SessionProvider.');
  return session;
}
