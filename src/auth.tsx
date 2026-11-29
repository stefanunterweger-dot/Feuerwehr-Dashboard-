import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Me } from '../shared/types';
import { api, ApiError, clearCache, currentCacheEpoch, isServerTrouble, readCache, writeCache } from './lib/api';

// Anmeldung: Jedes Handy wird einmal mit Vorname, Nachname und Feuerwehrpassnummer registriert und bleibt danach angemeldet.
// phase: loading → setup (Ersteinrichtung) | register (Gerät nicht registriert) | ready

type Phase = 'loading' | 'setup' | 'register' | 'ready';

interface AuthState {
  phase: Phase;
  me: Me | null;
  /** App läuft mit gespeicherten Daten, weil der Server gerade nicht erreichbar ist */
  offline: boolean;
  startError: string | null;
  /** Registrierung, Notfall-Zugang oder Ersteinrichtung abgeschlossen */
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

  const inFlight = useRef(false);

  const refresh = useCallback(async () => {
    if (inFlight.current) return; // nicht mehrfach gleichzeitig prüfen
    inFlight.current = true;
    setStartError(null);
    try {
      const status = await api.get<{ setupRequired: boolean }>('/status');
      if (status.setupRequired) {
        clearCache();
        setMe(null);
        return setPhase('setup');
      }
      const epoch = currentCacheEpoch();
      const user = await api.get<Me>('/me');
      if (epoch !== currentCacheEpoch() && !readCache<Me>('me')) return; // inzwischen abgemeldet
      writeCache('me', user);
      setMe(user);
      setOffline(false);
      setPhase('ready');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        if (readCache<Me>('me')) setStartError('Dieses Gerät wurde abgemeldet (z. B. von einem Admin entfernt). Bitte neu registrieren.');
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
    } finally {
      inFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Wieder erreichbar → Verbindung erneut prüfen (Netz zurück, App wieder im Vordergrund, erfolgreiche Anfrage)
  useEffect(() => {
    if (!offline) return;
    const retry = () => void refresh();
    const onVisible = () => document.visibilityState === 'visible' && retry();
    window.addEventListener('online', retry);
    window.addEventListener('ffs-server-ok', retry);
    document.addEventListener('visibilitychange', onVisible);
    const timer = setInterval(retry, 60_000);
    return () => {
      window.removeEventListener('online', retry);
      window.removeEventListener('ffs-server-ok', retry);
      document.removeEventListener('visibilitychange', onVisible);
      clearInterval(timer);
    };
  }, [offline, refresh]);

  const signedIn = useCallback((user: Me) => {
    // anderes Konto als zuvor auf diesem Gerät → gespeicherte Daten des alten Kontos verwerfen
    if (readCache<Me>('me')?.id !== user.id) clearCache();
    writeCache('me', user);
    setMe(user);
    setOffline(false);
    setStartError(null);
    setPhase('ready');
    // Codes aus der Adresse entfernen (alter QR-Link, Kopplungscode)
    if (/#\/r\//.test(location.hash) || location.search.includes('koppeln=')) history.replaceState(null, '', location.pathname);
    // vollständige Angaben (z. B. Freigabe fürs Einsatzarchiv) nachladen
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    try {
      await api.post('/logout');
    } catch (err) {
      // 401 = Gerät war schon entfernt → Ziel erreicht. Andere Fehler (offline) weitergeben, sonst bliebe es registriert.
      if (!(err instanceof ApiError && err.status === 401)) throw err;
    }
    clearCache();
    setMe(null);
    setPhase('register');
  }, []);

  const expire = useCallback(() => {
    setStartError('Dieses Gerät wurde abgemeldet (z. B. von einem Admin entfernt). Bitte neu registrieren.');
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

