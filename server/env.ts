import type { Me } from '../shared/types';

export interface Env {
  DB: D1Database;
  /** Geheimer Schlüssel für die Geräte-Anmeldung (HMAC) – in Cloudflare als Secret hinterlegt */
  APP_SECRET: string;
  /** Code für die Ersteinrichtung und den Notfall-Zugang für Admins */
  SETUP_CODE?: string;
  /** BlaulichtSMS-Dashboard-Zugang (optional) – alle drei als Secrets in Cloudflare */
  BLAULICHTSMS_CUSTOMER_ID?: string;
  BLAULICHTSMS_USERNAME?: string;
  BLAULICHTSMS_PASSWORD?: string;
  /** E-Mail an die Admins über Resend (optional, Secret) – siehe docs/BENACHRICHTIGUNGEN.md */
  RESEND_API_KEY?: string;
  /** Absender, nur mit eigener Domain bei Resend nötig (Standard: onboarding@resend.dev) */
  MAIL_FROM?: string;
  /** Schlüssel für den täglichen Wecker (Termin-Erinnerungen), optional – siehe cron-worker/ */
  CRON_KEY?: string;
  /** Nur für Tests: andere Adresse der BlaulichtSMS-Schnittstelle */
  BLAULICHTSMS_API?: string;
}

export type AppEnv = { Bindings: Env; Variables: { user: Me; deviceId: string } };
