import { api } from './api';
import { isIos, isStandalone } from './device';

// Benachrichtigungen (Web-Push): Termin-Erinnerungen und Termin-Infos.
// iPhone: erst ab iOS 16.4 und nur in der App am Home-Bildschirm.

export type PushState = 'unsupported' | 'ios-install' | 'denied' | 'off' | 'on';


function supported() {
  return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

function keyBytes(b64: string): Uint8Array<ArrayBuffer> {
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return isIos() && !isStandalone() ? 'ios-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub || Notification.permission !== 'granted') return 'off';
  // Server kennt das Abo? (z. B. nach Gerätewechsel neu anmelden)
  const status = await api.get<{ subscribed: boolean }>('/push/status').catch(() => ({ subscribed: true }));
  return status.subscribed ? 'on' : 'off';
}

/** Einschalten – muss durch einen Fingertipp ausgelöst werden (Browser-Regel) */
export async function enablePush(): Promise<PushState> {
  if (!supported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';
  const reg = await navigator.serviceWorker.ready;
  const { publicKey } = await api.get<{ publicKey: string }>('/push/key');
  let sub = await reg.pushManager.getSubscription();
  // Abo mit fremdem Schlüssel (z. B. nach Server-Neuaufsetzen) ersetzen
  const current = sub?.options.applicationServerKey;
  if (sub && current) {
    const a = new Uint8Array(current);
    const b = keyBytes(publicKey);
    if (a.length !== b.length || a.some((x, i) => x !== b[i])) {
      await sub.unsubscribe();
      sub = null;
    }
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
  await api.post('/push/subscribe', sub.toJSON());
  return 'on';
}

/**
 * Beim Registrieren: die Erlaubnis gleich mit dem Fingertipp auf „Gerät registrieren“ anfragen – vor dem Netzaufruf,
 * sonst lassen iPhone/Browser die Abfrage nicht mehr zu. Gibt das Ergebnis zurück (oder null, wenn nicht möglich).
 */
export function askPermissionEarly(): Promise<NotificationPermission> | null {
  if (!supported()) return null;
  if (Notification.permission !== 'default') return Promise.resolve(Notification.permission);
  try {
    return Notification.requestPermission();
  } catch {
    return null;
  }
}

/** Nach erfolgreicher Registrierung: Benachrichtigungen einschalten, wenn erlaubt (still, ohne Fehlermeldung) */
export async function subscribeAfterRegister(permission: Promise<NotificationPermission> | null): Promise<void> {
  if (!permission || (await permission.catch(() => 'default')) !== 'granted') return;
  await enablePush().catch(() => {});
}

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker?.getRegistration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => false);
  await api.del('/push/subscribe').catch(() => {});
  return 'off';
}

export const testPush = () => api.post('/push/test');
