import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../shared/types';
import { api, ApiError, clearCache, OfflineError, readCache, writeCache } from './lib/api';

type Phase = 'loading' | 'setup' | 'login' | 'ready';

interface AuthState {
  phase: Phase;
  me: Me | null;
  /** App läuft ohne Serververbindung mit gespeicherten Daten */
  offline: boolean;
  startError: string | null;
  login: (memberId: string, pin: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
  /** Aufrufen, wenn der Server 401 meldet (Sitzung abgelaufen) */
  expire: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [offline, setOffline] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStartError(null);
    try {
      const status = await api.get<{ setupRequired: boolean }>('/status');
      if (status.setupRequired) return setPhase('setup');
      const user = await api.get<Me>('/me');
      writeCache('me', user);
      setMe(user);
      setOffline(false);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setMe(null);
        return setPhase('login');
      }
      const cached = readCache<Me>('me');
      if (err instanceof OfflineError && cached) {
        setMe(cached);
        setOffline(true);
        return setPhase('ready');
      }
      setStartError(err instanceof Error ? err.message : String(err));
      setPhase('login');
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Wieder online → Verbindung erneut prüfen
  useEffect(() => {
    const onOnline = () => offline && void refresh();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [offline, refresh]);

  const login = useCallback(async (memberId: string, pin: string, remember: boolean) => {
    const user = await api.post<Me>('/login', { memberId, pin, remember });
    writeCache('me', user);
    setMe(user);
    setOffline(false);
    setPhase('ready');
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/logout');
    } catch {
      /* auch offline lokal abmelden */
    }
    clearCache();
    setMe(null);
    setPhase('login');
  }, []);

  const expire = useCallback(() => {
    clearCache();
    setMe(null);
    setPhase('login');
  }, []);

  return (
    <AuthContext.Provider value={{ phase, me, offline, startError, login, logout, expire, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth außerhalb von AuthProvider');
  return ctx;
}

/** Gemeinsame Fehlerbehandlung: bei abgelaufener Sitzung zurück zum Login */
export function useApiError() {
  const { expire } = useAuth();
  return useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError && err.status === 401) {
        expire();
        return 'Sitzung abgelaufen – bitte neu anmelden.';
      }
      return err instanceof Error ? err.message : String(err);
    },
    [expire],
  );
}
