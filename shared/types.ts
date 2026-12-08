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
  /** darf das Einsatzarchiv sehen (nur in /me gesetzt) */
  archive?: boolean;
  /** Reihenfolge der Reiter, vom Admin für alle festgelegt (nur in /me gesetzt; fehlt = Standard) */
  tabOrder?: string[];
  /** Design der App, vom Admin für alle festgelegt (nur in /me gesetzt) */
  design?: string;
}

/** Alle Bereiche der App (Reihenfolge = Standard) – die ersten vier sichtbaren stehen in der Leiste unten */
export const TAB_IDS = ['live', 'gefahrstoff', 'rettungskarten', 'termine', 'uebungsplan', 'navi', 'wetter', 'ausbildung', 'quiz', 'archiv', 'feedback', 'nachrichten', 'admin'] as const;
export type TabId = (typeof TAB_IDS)[number];

/** Reihenfolge prüfen: nur bekannte Bereiche, keine doppelten, fehlende hinten in Standard-Reihenfolge */
export function normalizeTabOrder(order: unknown): TabId[] {
  const known = new Set<string>(TAB_IDS);
  const list = Array.isArray(order) ? order.filter((x): x is TabId => typeof x === 'string' && known.has(x)) : [];
  const uniq = [...new Set(list)];
  return [...uniq, ...TAB_IDS.filter(id => !uniq.includes(id))];
}

/** Name zur Auswahl beim Notfall-Zugang */
export interface RegisterMember {
  id: string;
  name: string;
}

/** Eine Zeile beim Anlegen mehrerer Mitglieder auf einmal */
export interface ImportRow {
  firstName: string;
  lastName: string;
  passNumber: string;
  rank?: string;
  /** Zuteilungen (Gruppen-IDs) */
  groups?: string[];
  phone?: string;
}

export interface ImportResult {
  created: number;
  /** schon vorhandene Mitglieder (gleiche Passnummer und gleicher Name), deren Zuteilung ergänzt wurde */
  updated?: number;
  /** Zeilen, die nicht angelegt wurden (Zeilennummer ab 1 und Grund) */
  skipped: { line: number; name: string; reason: string }[];
}

export interface DeviceInfo {
  label: string;
  createdAt: number;
  lastSeen: number;
}

/** Eigenes Gerät (Mein Konto) */
export interface OwnDevice extends DeviceInfo {
  id: string;
  /** das Gerät, auf dem man gerade ist */
  current: boolean;
}

/** Kopplungscode für ein weiteres Admin-Gerät (10 Minuten gültig, einmalig) */
export interface PairCode {
  code: string;
  expiresAt: number;
  /** Adresse für den QR-Code: öffnet die App und füllt den Code aus */
  url: string;
}

export interface Member extends Me {
  firstName: string;
  lastName: string;
  /** Feuerwehrpassnummer – nur für Admins sichtbar; null = noch nicht hinterlegt */
  passNumber: string | null;
  active: boolean;
  /** null = alle Kategorien freigegeben */
  quizAccess: string[] | null;
  createdAt: number;
  /** Zuletzt benutztes Gerät (Mitglieder: höchstens eines, Administratoren: bis zu 5) */
  device: DeviceInfo | null;
  /** Anzahl registrierter Geräte */
  deviceCount: number;
  /** Zuletzt aktiv (ms) – auch nach dem Entfernen des Geräts bekannt; null = noch nie */
  lastSeen: number | null;
  quizCount: number;
  /** Zuteilungen (Gruppen-IDs) */
  groups: string[];
  /** Telefonnummer (für die Prüfung bei „Zurücksetzung beantragen“), nur für Admins */
  phone: string | null;
}

/** Anfrage auf Zurücksetzung (neues Handy, Daten vergessen) */
export interface ResetRequest {
  id: string;
  memberId: string;
  name: string;
  createdAt: number;
  deviceLabel: string;
  message: string;
  status: 'open' | 'done';
  doneBy: string;
  doneAt: number | null;
  /** aktuell registriertes Gerät des Mitglieds */
  currentDevice: string | null;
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
  /** Link zur Einsatzkarte für DIESES Gerät (Mannschafts- oder Kommando-Login, wählt der Server) */
  liveUrl: string;
  /** welcher Login im Link steckt */
  liveLogin: 'crew' | 'command';
  /** nur für Admins: Mannschafts-Login-Code */
  liveCode?: string;
  /** nur für Admins: Kommando-Login-Code (leer = nicht eingerichtet) */
  liveCodeCommand?: string;
}

// ---------- Dokumente (Übungsplan)

export interface DocInfo {
  year: number;
  name: string;
  size: number;
  uploadedBy: string;
  uploadedAt: number;
}

export interface DocList {
  /** aktuelles Kalenderjahr (Österreich) – Kameraden sehen nur den Plan dieses Jahres */
  currentYear: number;
  /** für Mitglieder höchstens der Plan des aktuellen Jahres, für Admins alle */
  docs: DocInfo[];
}

// ---------- Rettungskarten

/** Antriebsarten: V Verbrenner, H Hybrid, P Plug-in-Hybrid, E Elektro, G Gas (CNG/LPG), W Wasserstoff */
export const DRIVES = {
  E: 'Elektro', P: 'Plug-in-Hybrid', H: 'Hybrid', W: 'Wasserstoff', G: 'Gas (CNG/LPG)', V: 'Verbrenner',
} as const;
export type Drive = keyof typeof DRIVES;
/** Antriebe mit Hochvolt- oder Hochdruck-Gefahr */
export const HAZARD_DRIVES: Drive[] = ['E', 'P', 'H', 'W', 'G'];

export interface RescueMake {
  id: string;
  name: string;
  /** Offizielles Rettungskarten-Portal des Herstellers */
  portal?: string;
  aliases?: string[];
  /** 'nfz' = Lkw und Busse (eigener Abschnitt in der Herstellerliste) */
  group?: 'nfz';
}

export interface RescueSheet {
  id: string;
  make: string;
  model: string;
  variant?: string;
  from?: number | null;
  to?: number | null;
  drives: Drive[];
  /** Offizielle Adresse der Rettungskarte (PDF beim Hersteller) */
  url: string;
  /** von einem Admin ergänzt */
  custom?: boolean;
  note?: string;
}

export interface RescuePack {
  /** Rettungskarten über unseren Server in der App anzeigen (sonst: Original beim Hersteller öffnen) */
  inApp: boolean;
  /** Offline-Speicherung am Gerät erlaubt (nur zusammen mit inApp; schaltet ein Admin frei) */
  offline: boolean;
  drives: Drive[];
  makes: string[];
  /** nur Fahrzeuge ab diesem Baujahr (null = alle) */
  from: number | null;
}

export interface PlateLinkInfo {
  /** Link hinterlegt UND dieses Mitglied darf ihn verwenden */
  configured: boolean;
  /** in wessen Namen die Abfragen bei feuerwehrapp.at protokolliert werden */
  owner: string;
}

export const EVENT_CATEGORIES = ['Übung', 'Ausbildung', 'Sitzung', 'Veranstaltung', 'Bewerb', 'Sonstiges', 'Ausrückung'] as const;

/** Gruppe/Zuteilung, z. B. 1. Zug, Atemschutz – bestimmt, wer Benachrichtigungen zu einem Termin bekommt */
export interface Group {
  id: string;
  name: string;
  /** Termine dieser Gruppe sehen alle – und alle bekommen die Benachrichtigungen dazu */
  public?: boolean;
}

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
  /** Zielgruppen (leer = alle) */
  groups: string[];
  /** nur im Kalender: keine Zielgruppe gewählt → alle sehen den Termin, niemand wird benachrichtigt
   *  (keine Erinnerung, kein Sofort-Push). Fehlt beim Ändern = bleibt, wie es war (ältere App-Versionen). */
  silent?: boolean;
  createdBy: string;
  updatedAt: number;
}

// ---------- BlaulichtSMS (Einsatzdaten)

export interface AlarmResponder {
  name: string;
  participation: 'yes' | 'no' | 'pending';
  /** Freitext der Rückmeldung, z. B. "in 5 Minuten da" */
  message: string;
  functions: { short: string; name: string; bg: string | null; fg: string | null }[];
}

export interface Alarm {
  id: string;
  date: number;
  /** Ende des Rückmelde-Zeitraums */
  endDate: number | null;
  author: string;
  text: string;
  groups: string[];
  needsAcknowledgement: boolean;
  alertedCount: number;
  location: { lat: number | null; lng: number | null; address: string } | null;
  responders: AlarmResponder[];
}

export interface EinsatzStatus {
  /** false = BlaulichtSMS-Zugang in Cloudflare (noch) nicht eingetragen */
  configured: boolean;
  /** neueste zuerst: aktive Alarme der letzten 24 h und der letzte Alarm */
  alarms: Alarm[];
  fetchedAt: number;
}

/** Codes (z. B. SETUP_CODE): Groß-/Kleinschreibung und Trennzeichen egal */
export const normalizeCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Feuerwehrpassnummer vergleichbar machen: Leerzeichen, Bindestriche, Punkte egal */
export const normalizePass = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');

/** Telefonnummer vereinheitlichen (Österreich): +43 664 …, 0043 664 …, 0664 … → 43664… */
export function normalizePhone(s: string): string {
  let d = s.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = `43${d.slice(1)}`;
  return d.replace(/\D/g, '');
}

/** Namen vergleichbar machen: Groß/klein, Umlaute (ä = ae), Akzente, Bindestriche und doppelte Leerzeichen egal */
export const foldName = (s: string) =>
  s.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[-‐‑–_.]/g, ' ').replace(/\s+/g, ' ').trim();

// ---------- Einsatzarchiv

/** Rückmeldung zu einem archivierten Einsatz (aus BlaulichtSMS) */
export type ArchiveResponder = AlarmResponder;

export interface ArchiveEntry {
  id: string;
  startedAt: number;
  endedAt: number | null;
  /** Stichwort, z. B. „T UNWETTER 1, Baum auf Fahrbahn“ */
  title: string;
  /** Beschreibung aus Feuerwehr Einsatz Info */
  description: string;
  /** vollständiger Alarmtext aus BlaulichtSMS */
  alarmText: string;
  /** Straße/Ortsinfo */
  address: string;
  municipality: string;
  /** alarmierte Dienststellen/Einheiten (Einsatz Info) */
  units: string;
  /** alarmierte BlaulichtSMS-Gruppen */
  groups: string[];
  /** Alarmgeber, z. B. „Leitstellenverbund Kärnten“ */
  author: string;
  level: string;
  status: string;
  lat: number | null;
  lng: number | null;
  responders: ArchiveResponder[];
  alertedCount: number | null;
  /** Rückmelde-Zahlen ohne Namen (aus dem BlaulichtSMS-Export) */
  counts: { yes: number; no: number; other: number; pending: number } | null;
  /** Notiz der Admins (z. B. eingesetzte Fahrzeuge, Übung, Fehlalarm) */
  note: string;
  sources: ('blaulichtsms' | 'einsatzinfo' | 'manuell')[];
}

export interface ArchiveList {
  years: { year: number; count: number }[];
  year: number;
  entries: ArchiveEntry[];
  /** nur für Admins */
  visibility?: 'command' | 'all';
}

/** Eine Zeile aus der Einsatz-Info-Übersichtsliste (CSV „Als CSV herunterladen“) */
export interface ArchiveImportRow {
  datum: string;
  ereignis: string;
  beschreibung: string;
  strasse: string;
  hausnummer: string;
  ortsinfo: string;
  gemeinde: string;
  dienststellen: string;
  alarmstufe: string;
  status: string;
  link: string;
  lat?: number | null;
  lng?: number | null;
}

/** Eine Zeile aus dem BlaulichtSMS-Alarmexport (Auswertungen → Alarme → Exportieren, Excel) */
export interface BlsExportRow {
  id: string;
  startDate: string;
  endDate: string;
  authorName: string;
  groups: string;
  userAlerted: number | null;
  yes: number | null;
  no: number | null;
  other: number | null;
  pending: number | null;
  alarmText: string;
  type: string;
  lat: number | null;
  lng: number | null;
}

/** Ein Termin für den Sammel-Import (aus dem Übungsplan-PDF oder einer CSV-Datei) */
export interface EventImport {
  title: string;
  category: string;
  startsAt: number;
  endsAt: number | null;
  allDay: boolean;
  location: string;
  description: string;
  /** Gruppen-IDs (leer = alle) */
  groups: string[];
}

export interface EventImportResult {
  created: number;
  /** schon vorhanden (gleicher Beginn und Titel bzw. eigener Termin zur selben Zeit) */
  skipped: number;
  /** beim Ersetzen eines Übungsplans entfernte, früher übernommene Termine */
  replaced: number;
}

// ---------- Feedback

export const FEEDBACK_KINDS = ['Problem', 'Änderungswunsch', 'Sonstiges'] as const;

export interface FeedbackItem {
  id: string;
  kind: string;
  /** Bereich der App (Reiter), leer = allgemein */
  area: string;
  text: string;
  status: 'open' | 'done';
  /** Antwort/Notiz eines Admins – sieht auch der Absender */
  reply: string;
  doneBy: string;
  doneAt: number | null;
  createdAt: number;
  /** Name des Absenders – nur für Admins */
  author?: string;
  mine: boolean;
}

export interface FeedbackList {
  mine: FeedbackItem[];
  /** alle Meldungen – nur für Admins */
  inbox?: FeedbackItem[];
}

// ---------- Nachrichten an alle (Push, nur Administratoren)

export interface Broadcast {
  id: string;
  title: string;
  body: string;
  /** Zielgruppen (leer = alle) */
  groups: string[];
  sentBy: string;
  sentAt: number;
  /** an so viele Geräte verschickt */
  devices: number;
}

export interface BroadcastInfo {
  log: Broadcast[];
  /** aktive Mitglieder insgesamt / davon mit eingeschalteten Benachrichtigungen */
  members: number;
  pushMembers: number;
  /** je Gruppe: Mitglieder mit eingeschalteten Benachrichtigungen */
  pushByGroup: Record<string, number>;
}

// ---------- Ausbildung: Lehrveranstaltungsprogramm der Landesfeuerwehrschule (LFS) Kärnten

/** Lehrgang laut „Voraussetzungen Lehrveranstaltungsbesuch“ */
export interface LfsCourse {
  name: string;
  /** Bereich (Überschrift), z. B. ATEMSCHUTZAUSBILDUNG */
  category: string;
  /** z. B. „3 Tage“, „1,5 Tage“ */
  duration: string;
  days: number | null;
  /** z. B. „Bezirksveranstaltung“, „Außenveranstaltung“ */
  note: string;
  requirements: string;
}

/** Termin aus dem Programm-Kalender (vor dem Speichern) */
export interface LfsDateInput {
  title: string;
  /** passender Lehrgang aus den Voraussetzungen */
  course: string | null;
  category: string;
  /** JJJJ-MM-TT */
  start: string;
  end: string;
  days: number;
}

export interface LfsDate extends LfsDateInput {
  id: string;
}

export interface LfsYearInfo {
  year: number;
  uploadedAt: number;
  uploadedBy: string;
  dates: number;
  /** Lehrgänge aus dem Voraussetzungen-PDF (0 = ohne dieses PDF gespeichert) */
  courses: number;
}

export interface LfsProgram {
  /** alle hochgeladenen Jahre (neueste zuerst) */
  years: LfsYearInfo[];
  /** Termine der angezeigten Jahre (ohne ?year: aktuelles und kommende Jahre) */
  dates: LfsDate[];
  /** Voraussetzungen je Jahr */
  catalogs: Record<string, LfsCourse[]>;
  /** darf Anmeldewünsche bestätigen (Gruppe „Ausbildung“ oder Admin) */
  canManage: boolean;
  /** nur für Admins: wer Anmeldewünsche per Push bekommt */
  team?: LfsTeam;
}

/** Empfänger der Anmeldewünsche (Gruppe Ausbildung, sonst Admins) – Hinweis für Admins */
export interface LfsTeam {
  /** aktive Mitglieder der Gruppe Ausbildung */
  members: number;
  /** davon mit eingeschalteten Benachrichtigungen */
  withPush: number;
  /** Administratoren mit eingeschalteten Benachrichtigungen (Ersatz, wenn aus der Gruppe niemand erreichbar ist) */
  adminsWithPush: number;
}

/** Antwort auf „Ich möchte teilnehmen“ */
export interface LfsRequestResult {
  id: string;
  /** Geräte, an die der Push ging */
  devices: number;
  /** aus der Gruppe Ausbildung niemand erreichbar → an die Admins */
  fallback: boolean;
  /** Absender gehört selbst zu den Empfängern (Gruppe Ausbildung oder Admin) – an sich selbst geht kein Push */
  self: boolean;
  /** Absender ist Mitglied der Gruppe Ausbildung */
  inGroup: boolean;
  /** weitere aktive Mitglieder der Gruppe Ausbildung (ohne Absender) */
  groupMembers: number;
  /** Geräte des Absenders mit eingeschalteten Benachrichtigungen (für die Rückmeldung „vorangemeldet“) */
  ownDevices: number;
}

/** Upload eines Jahres (vom Admin im Browser aus den PDFs gelesen) */
export interface LfsUpload {
  courses: LfsCourse[];
  dates: LfsDateInput[];
}

export interface LfsRequestList {
  mine: LfsRequest[];
  /** nur für die Gruppe Ausbildung und Admins */
  inbox?: LfsRequest[];
}

export interface LfsRequest {
  id: string;
  dateId: string;
  title: string;
  start: string;
  end: string;
  note: string;
  status: 'open' | 'confirmed';
  createdAt: number;
  confirmedBy: string;
  confirmedAt: number | null;
  /** nur für die Gruppe Ausbildung */
  memberName?: string;
  mine: boolean;
}

/** „11.–13.01.2027“, „30.03.–02.04.2027“, „14.01.2027“ (Termine im Format JJJJ-MM-TT) */
export function lfsRange(start: string, end: string): string {
  const [y1, m1, d1] = start.split('-');
  const [y2, m2, d2] = end.split('-');
  if (start === end) return `${d1}.${m1}.${y1}`;
  if (y1 === y2 && m1 === m2) return `${d1}.–${d2}.${m2}.${y2}`;
  if (y1 === y2) return `${d1}.${m1}.–${d2}.${m2}.${y2}`;
  return `${d1}.${m1}.${y1}–${d2}.${m2}.${y2}`;
}

// ---------- Design der App (Admin wählt für alle)

export const DESIGNS = [
  { id: 'klassik', name: 'Klassik', hint: 'Feuerwehr-Rot mit Reflexstreifen gelb-silber-gelb – das bisherige Design' },
  { id: 'nachteinsatz', name: 'Nachteinsatz', hint: 'Immer dunkel wie ein Einsatz bei Nacht: Carbon, rotes Leuchten, Blaulicht' },
  { id: 'signal', name: 'Tagesleuchtfarbe', hint: 'Grelles Signalrot mit Warnmarkierung wie am Heck des Tanklöschfahrzeugs' },
  { id: 'einsatzjacke', name: 'Einsatzjacke', hint: 'Dunkelblau mit Neongelb und Reflexstreifen wie die Schutzbekleidung' },
  { id: 'oldtimer', name: 'Oldtimer', hint: 'Dunkelrot, Messing und Gold wie ein historisches Löschfahrzeug' },
] as const;
export type DesignId = (typeof DESIGNS)[number]['id'];
export const DEFAULT_DESIGN: DesignId = 'klassik';
export const isDesignId = (v: unknown): v is DesignId => typeof v === 'string' && DESIGNS.some(d => d.id === v);
