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

export interface LoginMember {
  id: string;
  name: string;
}

export interface Member extends Me {
  active: boolean;
  /** null = alle Kategorien freigegeben */
  quizAccess: string[] | null;
  createdAt: number;
  lastLogin: number | null;
  loginCount: number;
  quizCount: number;
}

export interface Hazmat {
  un: string;
  name: string;
  hazardClass: string;
  hazardNumber: string;
  risk: string;
  firstActions: string;
  ppe: string;
  evacuation: string;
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

/** PIN: 4 bis 6 Ziffern */
export const PIN_RULE = /^\d{4,6}$/;
