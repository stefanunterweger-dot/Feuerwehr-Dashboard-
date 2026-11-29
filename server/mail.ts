// E-Mail an die Admins (z. B. „Zurücksetzung beantragt“) – über den Gratis-Dienst Resend.
// Einrichtung: docs/BENACHRICHTIGUNGEN.md. Ohne RESEND_API_KEY wird keine E-Mail verschickt (Push und die
// Liste im Admin-Bereich funktionieren trotzdem).
import type { Env } from './env';

export const mailConfigured = (env: Env) => !!env.RESEND_API_KEY;

export async function sendMail(env: Env, to: string[], subject: string, text: string): Promise<{ ok: boolean; error?: string }> {
  if (!env.RESEND_API_KEY) return { ok: false, error: 'E-Mail-Versand ist nicht eingerichtet (RESEND_API_KEY fehlt).' };
  if (!to.length) return { ok: false, error: 'Keine Admin-Adresse hinterlegt.' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: env.MAIL_FROM || 'FF Sirnitz App <onboarding@resend.dev>', to, subject, text }),
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) return { ok: true };
    const body = await res.text().catch(() => '');
    return { ok: false, error: `E-Mail-Dienst meldet ${res.status}${body ? `: ${body.slice(0, 200)}` : ''}` };
  } catch {
    return { ok: false, error: 'E-Mail-Dienst nicht erreichbar.' };
  }
}

/** Adressen aus der Einstellung (mehrere mit Komma oder Strichpunkt getrennt) */
export function parseEmails(raw: string): string[] {
  return [...new Set(raw.split(/[,;\s]+/).map(s => s.trim()).filter(s => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(s)))].slice(0, 5);
}
