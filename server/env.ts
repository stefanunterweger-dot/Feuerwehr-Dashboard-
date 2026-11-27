import type { Me } from '../shared/types';

export interface Env {
  DB: D1Database;
  /** Geheimer Schlüssel ("Pepper") für PIN-Hashes – in Cloudflare als Secret hinterlegt */
  APP_SECRET: string;
  /** Einmaliger Code für die Ersteinrichtung des ersten Admins */
  SETUP_CODE?: string;
}

export type AppEnv = { Bindings: Env; Variables: { user: Me } };
