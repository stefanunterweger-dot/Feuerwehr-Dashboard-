import { api } from './api';
import { isIos, isStandalone } from './device';

// Benachrichtigungen (Web-Push): Termin-Erinnerungen und Termin-Infos.
// iPhone: erst ab iOS 16.4 und nur in der App am Home-Bildschirm. Android-App (Capacitor): kommt später.

export type PushState = 'unsupported' | 'ios-install' | 'native-app' | 'denied' | 'off' | 'on';

const isNativeApp = () => !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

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
  if (isNativeApp()) return 'native-app';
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

export async function disablePush(): Promise<PushState> {
  const reg = await navigator.serviceWorker?.getRegistration();
  await (await reg?.pushManager.getSubscription())?.unsubscribe().catch(() => false);
  await api.del('/push/subscribe').catch(() => {});
  return 'off';
}

export const testPush = () => api.post('/push/test');
