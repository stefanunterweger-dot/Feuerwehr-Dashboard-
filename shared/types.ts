// Gemeinsame Typen für App (src/) und Server (server/).

export const RANKS = [
  'Kommandant',
  'Kommandant-Stellvertreter',
  'Zugskommandant',
  'Gruppenkommandant',
  'Maschinist',
  'Atemschutzträger',
  'Feuerwehrmann/-frau',
  'Jugend',
] as const;

export type Role = 'admin' | 'member';

export interface Me {
  id: string;
  name: string;
  rank: string;
  role: Role;
  aiAccess: boolean;
}

/** Name zur Auswahl bei der Geräte-Registrierung */
export interface RegisterMember {
  id: string;
  name: string;
  /** true = für diesen Namen ist schon ein Gerät registriert */
  registered: boolean;
  /** Admins können sich nicht per QR-Code registrieren */
  admin?: boolean;
}

export interface DeviceInfo {
  label: string;
  createdAt: number;
  lastSeen: number;
}

export interface Member extends Me {
  active: boolean;
  /** null = alle Kategorien freigegeben */
  quizAccess: string[] | null;
  createdAt: number;
  /** Registriertes Gerät (max. eines pro Mitglied) */
  device: DeviceInfo | null;
  quizCount: number;
}

export interface QuizCategory {
  name: string;
  count: number;
}

export interface QuizQuestion {
  id: number;
  question: string;
  answers: string[];
  correct: number;
  explanation: string;
}

export interface QuizStatsMember {
  memberId: string;
  name: string;
  quizCount: number;
  average: number;
  categories: { category: string; average: number; count: number }[];
}

export interface Settings {
  liveUrl: string;
}

export const EVENT_CATEGORIES = ['Übung', 'Ausbildung', 'Sitzung', 'Veranstaltung', 'Bewerb', 'Sonstiges'] as const;

export interface EventItem {
  id: string;
  title: string;
  category: string;
  /** Beginn in Millisekunden (bei ganztägig: Mitternacht Ortszeit) */
  startsAt: number;
  endsAt: number | null;
  allDay: boolean;
  location: string;
  description: string;
  createdBy: string;
  updatedAt: number;
}

/** Registrierungscode aus dem QR-Code: Großbuchstaben/Ziffern ohne verwechselbare Zeichen */
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
export const formatCode = (s: string) => s.replace(/(.{5})(?=.)/g, '$1-');
