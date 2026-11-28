import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Me } from '../shared/types';
import { api, ApiError, clearCache, isServerTrouble, readCache, writeCache } from './lib/api';

// Anmeldung: Jedes Handy wird einmal per QR-Code registriert und bleibt danach angemeldet.
// phase: loading → setup (Ersteinrichtung) | register (Gerät nicht registriert) | ready

type Phase = 'loading' | 'setup' | 'register' | 'ready';

interface AuthState {
  phase: Phase;
  me: Me | null;
  /** App läuft mit gespeicherten Daten, weil der Server gerade nicht erreichbar ist */
  offline: boolean;
  startError: string | null;
  /** Registrierung (QR-Code), Notfall-Zugang oder Ersteinrichtung abgeschlossen */
  signedIn: (me: Me) => void;
  /** Dieses Gerät abmelden (danach neue Registrierung nötig) */
  logout: () => Promise<void>;
  /** Aufrufen, wenn der Server 401 meldet (Gerät wurde entfernt) */
  expire: () => void;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  // Mit gespeicherter Anmeldung sofort starten – geprüft wird im Hintergrund (schnell, auch bei schlechtem Netz)
  const [me, setMe] = useState<Me | null>(() => readCache<Me>('me'));
  const [phase, setPhase] = useState<Phase>(() => (readCache<Me>('me') ? 'ready' : 'loading'));
  const [offline, setOffline] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setStartError(null);
    try {
      const status = await api.get<{ setupRequired: boolean }>('/status');
      if (status.setupRequired) {
        clearCache();
        setMe(null);
        return setPhase('setup');
      }
      const user = await api.get<Me>('/me');
      writeCache('me', user);
      setMe(user);
      setOffline(false);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearCache();
        setMe(null);
        return setPhase('register');
      }
      if (isServerTrouble(err) && readCache<Me>('me')) {
        setOffline(true);
        return setPhase('ready');
      }
      setStartError(err instanceof Error ? err.message : String(err));
      setPhase(p => (p === 'loading' ? 'register' : p));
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

  const signedIn = useCallback((user: Me) => {
    writeCache('me', user);
    setMe(user);
    setOffline(false);
    setStartError(null);
    setPhase('ready');
    if (/#\/r\//.test(location.hash)) history.replaceState(null, '', location.pathname); // Code aus der Adresse entfernen
  }, []);

  const logout = useCallback(async () => {
    await api.post('/logout'); // Fehler (z. B. offline) an den Aufrufer weitergeben – sonst bliebe das Gerät registriert
    clearCache();
    setMe(null);
    setPhase('register');
  }, []);

  const expire = useCallback(() => {
    clearCache();
    setMe(null);
    setPhase('register');
  }, []);

  return (
    <AuthContext.Provider value={{ phase, me, offline, startError, signedIn, logout, expire, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth außerhalb von AuthProvider');
  return ctx;
}

/** Gemeinsame Fehlerbehandlung: wurde das Gerät entfernt, zurück zur Registrierung */
export function useApiError() {
  const { expire } = useAuth();
  return useCallback(
    (err: unknown): string => {
      if (err instanceof ApiError && err.status === 401) {
        expire();
        return 'Dieses Gerät ist nicht mehr registriert.';
      }
      return err instanceof Error ? err.message : String(err);
    },
    [expire],
  );
}

