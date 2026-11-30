import type { ComponentType } from 'react';
import {
  Archive, BookOpen, CalendarDays, CarFront, ClipboardList, CloudSun, GraduationCap, MapPin, Megaphone, MessageSquarePlus, Radio, ShieldCheck, TriangleAlert,
} from 'lucide-react';
import { normalizeTabOrder, TAB_IDS, type Me, type TabId } from '../../shared/types';

export interface TabMeta {
  id: TabId;
  label: string;
  icon: ComponentType<{ size?: number }>;
  adminOnly?: boolean;
  /** nur sichtbar, wenn das Einsatzarchiv freigegeben ist (Kommando oder alle) */
  archive?: boolean;
  /** Kurzname im fünften Reiter, solange dieser „Mehr“-Bereich offen ist (muss bei 360 px passen) */
  short?: string;
  /** Beschreibung im „Mehr“-Menü */
  hint?: string;
}

/** Plätze in der Leiste unten (der fünfte ist „Mehr“) */
export const BAR_SLOTS = 4;

export const TAB_META: Record<TabId, TabMeta> = {
  live: { id: 'live', label: 'Live', icon: Radio, hint: 'Einsatzmonitor, Einsatzkarte' },
  gefahrstoff: { id: 'gefahrstoff', label: 'Gefahrgut', icon: TriangleAlert, hint: 'UN-Nummern, Gefahrstoffe' },
  rettungskarten: { id: 'rettungskarten', label: 'Rettungskarten', short: 'Rettung', icon: CarFront, hint: 'Rettungskarten, Kennzeichenabfrage' },
  termine: { id: 'termine', label: 'Termine', icon: CalendarDays, hint: 'Übungen und Termine' },
  uebungsplan: { id: 'uebungsplan', label: 'Übungsplan', short: 'Übungsplan', icon: ClipboardList, hint: 'Übungsplan des Jahres (PDF)' },
  navi: { id: 'navi', label: 'Navi', short: 'Navi', icon: MapPin, hint: 'Karte, Route zum Einsatzort' },
  wetter: { id: 'wetter', label: 'Wetter', short: 'Wetter', icon: CloudSun, hint: 'Wetter am Feuerwehrhaus, Wind, Warnungen' },
  ausbildung: { id: 'ausbildung', label: 'Ausbildung', short: 'Ausbildung', icon: GraduationCap, hint: 'Lehrgänge der Landesfeuerwehrschule, Anmeldewunsch' },
  quiz: { id: 'quiz', label: 'Quiz', short: 'Quiz', icon: BookOpen, hint: 'Wissenstest: Fragen nach Kategorien' },
  archiv: { id: 'archiv', label: 'Einsatzarchiv', short: 'Archiv', icon: Archive, archive: true, hint: 'Vergangene Einsätze mit Alarmtext, Karte und Rückmeldungen' },
  feedback: { id: 'feedback', label: 'Feedback', short: 'Feedback', icon: MessageSquarePlus, hint: 'Probleme melden, Änderungswünsche einbringen' },
  nachrichten: { id: 'nachrichten', label: 'Nachrichten', short: 'Nachricht', icon: Megaphone, adminOnly: true, hint: 'Nachricht per Push an alle oder an Gruppen senden' },
  admin: { id: 'admin', label: 'Administration', short: 'Admin', icon: ShieldCheck, adminOnly: true, hint: 'Mitglieder, Geräte, Einstellungen' },
};

export const DEFAULT_TAB_ORDER: TabId[] = [...TAB_IDS];

const OWN_KEY = 'ffs-tab-order';

/** Eigene Reihenfolge auf diesem Gerät (null = die vom Admin festgelegte verwenden) */
export function readOwnTabOrder(): TabId[] | null {
  try {
    const raw = localStorage.getItem(OWN_KEY);
    return raw ? normalizeTabOrder(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeOwnTabOrder(order: TabId[] | null) {
  try {
    if (order) localStorage.setItem(OWN_KEY, JSON.stringify(order));
    else localStorage.removeItem(OWN_KEY);
  } catch {
    /* Speicher gesperrt */
  }
  window.dispatchEvent(new Event('ffs-tab-order'));
}

/** Darf dieses Konto den Bereich sehen? */
export const tabAllowed = (t: TabMeta, me: Me | null) => (!t.adminOnly || me?.role === 'admin') && (!t.archive || !!me?.archive);

/** Sichtbare Bereiche in der gültigen Reihenfolge: eigene (Gerät) → vom Admin → Standard */
export function visibleTabs(me: Me | null, own: TabId[] | null): TabMeta[] {
  const order = own ?? (me?.tabOrder ? normalizeTabOrder(me.tabOrder) : DEFAULT_TAB_ORDER);
  return order.map(id => TAB_META[id]).filter(t => tabAllowed(t, me));
}
