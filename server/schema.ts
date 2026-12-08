import quizSeed from '../data/quiz.json';

/** Kartenansicht für Feuerwehr Einsatz Info (Ebenen, Zoom …) – aus dem Link der alten App übernommen */
export const DEFAULT_LIVE_VIEW =
  '{map:{tl:opho,z:17,az:1,dl:{wts:1,fzg:1,BMA:1,DEF:1,HWS:1,HSL:1,PHO:1,SLK:1,KNG:1,OIL:1,WAS:1,INF:1,DEB:1,NOT:0,OBB:0,STK:0},om:1,gps:1,lm:1,pb:1,ob:1,zb:1},mo:{wd:6,to:0},qsw:0}';
export const LIVE_BASE = 'https://feuerwehr.einsatz.or.at/l/';
/** Link zur Einsatzkarte aus einem Login-Code */
export const liveUrlFromCode = (code: string) => `${LIVE_BASE}${code}?c=${DEFAULT_LIVE_VIEW}`;
/** Standard: Login-Code aus der alten App */

// Die Datenbank legt sich beim ersten Aufruf selbst an – keine manuellen Schritte in Cloudflare nötig.
// Änderungen am Schema: neuen Eintrag an MIGRATIONS anhängen, bestehende Einträge nie ändern.
// WICHTIG: Jede Migration muss gefahrlos zweimal laufen können (IF NOT EXISTS, neue Tabellen statt
// ALTER TABLE), weil beim ersten Aufruf nach einem Update mehrere Server-Instanzen gleichzeitig starten.
const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      rank TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'member',
      pin_hash TEXT NOT NULL,
      ai_access INTEGER NOT NULL DEFAULT 0,
      quiz_access TEXT,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      last_login INTEGER,
      login_count INTEGER NOT NULL DEFAULT 0,
      failed_logins INTEGER NOT NULL DEFAULT 0,
      lock_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`,
    `CREATE TABLE IF NOT EXISTS hazmat (un TEXT PRIMARY KEY)`, // ab Version 2 entfernt
    `CREATE TABLE IF NOT EXISTS quiz_questions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      question TEXT NOT NULL,
      answers TEXT NOT NULL,
      correct INTEGER NOT NULL,
      explanation TEXT NOT NULL DEFAULT '',
      position INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_quiz_category ON quiz_questions(category, position)`,
    `CREATE TABLE IF NOT EXISTS quiz_results (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_results_member ON quiz_results(member_id)`,
  ],
  // 2: Gefahrstoffe kommen jetzt aus amtlichen Daten (public/data/), alte Tabelle entfällt
  [`DROP TABLE IF EXISTS hazmat`],
  // 3: Termine
  [
    `CREATE TABLE IF NOT EXISTS events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Sonstiges',
      starts_at INTEGER NOT NULL,
      ends_at INTEGER,
      all_day INTEGER NOT NULL DEFAULT 0,
      location TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS idx_events_start ON events(starts_at)`,
  ],
  // 4: Anmeldung per registriertem Gerät (QR-Code) statt PIN; Begrenzung von Fehlversuchen
  [
    `CREATE TABLE IF NOT EXISTS devices (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL UNIQUE REFERENCES members(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS throttle (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL,
      window_start INTEGER NOT NULL
    )`,
    `DROP TABLE IF EXISTS sessions`,
  ],
  // 5: Anmeldedaten je Mitglied: Vorname, Nachname, Feuerwehrpassnummer (eindeutig)
  [
    `CREATE TABLE IF NOT EXISTS member_login (
      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      pass_number TEXT NOT NULL UNIQUE
    )`,
    `DELETE FROM settings WHERE key = 'registrationCode'`,
  ],
  // 6: Rettungskarten – von Admins ergänzte Fahrzeuge; Protokoll der Kennzeichenabfrage (wer hat den Link geöffnet)
  [
    `CREATE TABLE IF NOT EXISTS rescue_custom (
      id TEXT PRIMARY KEY,
      make TEXT NOT NULL,
      model TEXT NOT NULL,
      variant TEXT NOT NULL DEFAULT '',
      year_from INTEGER,
      year_to INTEGER,
      drives TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_by TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS plate_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      member_id TEXT NOT NULL,
      name TEXT NOT NULL,
      at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS plate_log_at ON plate_log (at)`,
  ],
  // 7: Gruppen (Züge, Atemschutz, Maschinisten …), Zielgruppen von Terminen, Push-Benachrichtigungen
  [
    `CREATE TABLE IF NOT EXISTS groups (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort INTEGER NOT NULL DEFAULT 0)`,
    `INSERT OR IGNORE INTO groups (id, name, sort) VALUES
      ('zug1', '1. Zug', 1), ('zug2', '2. Zug', 2), ('atemschutz', 'Atemschutz', 3), ('maschinisten', 'Maschinisten', 4)`,
    `CREATE TABLE IF NOT EXISTS member_groups (
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      PRIMARY KEY (member_id, group_id)
    )`,
    `CREATE TABLE IF NOT EXISTS event_groups (
      event_id TEXT NOT NULL REFERENCES events(id) ON DELETE CASCADE,
      group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
      PRIMARY KEY (event_id, group_id)
    )`,
    `CREATE TABLE IF NOT EXISTS push_subs (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_ok INTEGER
    )`,
    `CREATE TABLE IF NOT EXISTS push_queue (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sub_id TEXT NOT NULL REFERENCES push_subs(id) ON DELETE CASCADE,
      payload TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS push_queue_next ON push_queue (next_at)`,
    // Erinnerung einige Tage vorher (Standard 4, einstellbar): reminder_at gesetzt = erledigt (gesendet oder bewusst ausgelassen)
    `CREATE TABLE IF NOT EXISTS event_push (
      event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
      reminder_at INTEGER
    )`,
    // Bestehende Termine in den nächsten 7 Tagen nicht nachträglich erinnern
    `INSERT OR IGNORE INTO event_push (event_id, reminder_at)
      SELECT id, CAST(strftime('%s', 'now') AS INTEGER) * 1000 FROM events
      WHERE starts_at <= (CAST(strftime('%s', 'now') AS INTEGER) + 7 * 86400) * 1000`,
    `INSERT OR IGNORE INTO settings (key, value) VALUES ('pushTick', '0')`,
  ],
  // 8: Dokumente (z. B. Übungsplan je Jahr) – das PDF liegt in Stücken in der Datenbank (D1: max. 2 MB pro Zeile)
  [
    `CREATE TABLE IF NOT EXISTS documents (
      kind TEXT NOT NULL,
      year INTEGER NOT NULL,
      name TEXT NOT NULL,
      size INTEGER NOT NULL,
      pages INTEGER,
      uploaded_by TEXT NOT NULL,
      uploaded_at INTEGER NOT NULL,
      PRIMARY KEY (kind, year)
    )`,
    `CREATE TABLE IF NOT EXISTS document_chunks (
      kind TEXT NOT NULL,
      year INTEGER NOT NULL,
      idx INTEGER NOT NULL,
      data TEXT NOT NULL,
      PRIMARY KEY (kind, year, idx)
    )`,
  ],
  // 9: Telefonnummer je Mitglied, Anfragen auf Zurücksetzung (neues Handy / Daten vergessen)
  [
    `CREATE TABLE IF NOT EXISTS member_phone (
      member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
      phone TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS reset_requests (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      device_label TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      done_by TEXT NOT NULL DEFAULT '',
      done_at INTEGER
    )`,
    `CREATE INDEX IF NOT EXISTS reset_requests_status ON reset_requests (status, created_at)`,
  ],
  // Administratoren dürfen mehrere Geräte haben: devices ohne UNIQUE(member_id) neu aufbauen.
  // Läuft die Migration doppelt (gleichzeitige Instanzen), baut sie die Tabelle einfach nochmal aus dem
  // aktuellen Stand auf – es geht nichts verloren.
  [
    `CREATE TABLE IF NOT EXISTS devices_new (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL,
      last_seen INTEGER NOT NULL
    )`,
    `INSERT OR IGNORE INTO devices_new (id, member_id, token_hash, label, created_at, last_seen)
     SELECT id, member_id, token_hash, label, created_at, last_seen FROM devices`,
    `DROP TABLE devices`,
    `ALTER TABLE devices_new RENAME TO devices`,
    `CREATE INDEX IF NOT EXISTS devices_member ON devices (member_id)`,
    // Push-Abo ↔ Gerät (Admins mit mehreren Geräten bekommen auf jedem Gerät Benachrichtigungen)
    `CREATE TABLE IF NOT EXISTS push_sub_device (
      sub_id TEXT PRIMARY KEY REFERENCES push_subs(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS push_sub_device_device ON push_sub_device (device_id)`,
    // Kopplungscodes: ein angemeldetes Admin-Gerät schaltet ein weiteres Gerät frei (10 Minuten, einmalig)
    `CREATE TABLE IF NOT EXISTS pair_codes (
      code_hash TEXT PRIMARY KEY,
      member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    )`,
    // Gruppe „Kommandantschaft“ – nur, wenn es sie (auch von Hand angelegt) noch nicht gibt
    `INSERT OR IGNORE INTO groups (id, name, sort)
     SELECT 'kommandantschaft', 'Kommandantschaft', COALESCE(MAX(sort), 0) + 1 FROM groups
     WHERE NOT EXISTS (SELECT 1 FROM groups WHERE lower(trim(name)) = 'kommandantschaft')`,
  ],
  // Einsatzarchiv: BlaulichtSMS-Alarme (mit Rückmeldungen) + Einsatz-Info-Import, je Einsatz eine Zeile
  [
    `CREATE TABLE IF NOT EXISTS einsaetze (
      id TEXT PRIMARY KEY,
      started_at INTEGER NOT NULL,
      ended_at INTEGER,
      title TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      alarm_text TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      municipality TEXT NOT NULL DEFAULT '',
      units TEXT NOT NULL DEFAULT '',
      groups_json TEXT NOT NULL DEFAULT '[]',
      author TEXT NOT NULL DEFAULT '',
      level TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT '',
      lat REAL,
      lng REAL,
      responders_json TEXT NOT NULL DEFAULT '[]',
      alerted_count INTEGER,
      note TEXT NOT NULL DEFAULT '',
      bls_id TEXT UNIQUE,
      bls_hash TEXT,
      fwei_ref TEXT UNIQUE,
      manual INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS einsaetze_started ON einsaetze (started_at)`,
  ],
  // Einsatzarchiv: Rückmelde-Zahlen (aus dem BlaulichtSMS-Export, der keine Namen enthält)
  [
    `CREATE TABLE IF NOT EXISTS einsatz_counts (
      einsatz_id TEXT PRIMARY KEY REFERENCES einsaetze(id) ON DELETE CASCADE,
      yes INTEGER NOT NULL DEFAULT 0,
      no INTEGER NOT NULL DEFAULT 0,
      other INTEGER NOT NULL DEFAULT 0,
      pending INTEGER NOT NULL DEFAULT 0
    )`,
  ],
  // Termine, die automatisch aus einem Übungsplan (PDF) übernommen wurden – beim Ersetzen des Plans werden sie erneuert
  [
    `CREATE TABLE IF NOT EXISTS plan_events (
      event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE,
      year INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS plan_events_year ON plan_events (year)`,
  ],
  // Feedback der Kameraden (Probleme, Änderungswünsche) – geht als Push an die Administratoren
  [
    `CREATE TABLE IF NOT EXISTS feedback (
      id TEXT PRIMARY KEY,
      member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
      kind TEXT NOT NULL,
      area TEXT NOT NULL DEFAULT '',
      text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      reply TEXT NOT NULL DEFAULT '',
      done_by TEXT NOT NULL DEFAULT '',
      done_at INTEGER,
      created_at INTEGER NOT NULL
    )`,
    `CREATE INDEX IF NOT EXISTS feedback_created ON feedback (created_at)`,
  ],
  // Nachrichten an alle (Push) – Protokoll, und zum Nachlesen im Live-Reiter
  [
    `CREATE TABLE IF NOT EXISTS broadcasts (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      groups_json TEXT NOT NULL DEFAULT '[]',
      sent_by TEXT NOT NULL,
      sent_at INTEGER NOT NULL,
      devices INTEGER NOT NULL DEFAULT 0
    )`,
    `CREATE INDEX IF NOT EXISTS broadcasts_sent ON broadcasts (sent_at)`,
  ],
  // Gruppen „Einsatzgruppe“ und „Chargen“ (Zug-Tabelle der FF, Übungsplan) – nur, wenn es sie noch nicht gibt
  [
    `INSERT OR IGNORE INTO groups (id, name, sort)
     SELECT 'einsatzgruppe', 'Einsatzgruppe', COALESCE(MAX(sort), 0) + 1 FROM groups
     WHERE NOT EXISTS (SELECT 1 FROM groups WHERE lower(trim(name)) = 'einsatzgruppe')`,
    `INSERT OR IGNORE INTO groups (id, name, sort)
     SELECT 'chargen', 'Chargen', COALESCE(MAX(sort), 0) + 1 FROM groups
     WHERE NOT EXISTS (SELECT 1 FROM groups WHERE lower(trim(name)) = 'chargen')`,
  ],
  // Gruppen, deren Termine alle sehen (Push trotzdem nur an die Gruppe) – Einsatzgruppe von Anfang an
  [
    `INSERT OR IGNORE INTO settings (key, value)
     SELECT 'publicGroups', json_group_array(id) FROM groups WHERE lower(trim(name)) = 'einsatzgruppe'`,
  ],
  // Zug-Termine sehen alle (wer im 1. Zug ist, sieht auch den 2. Zug und umgekehrt; ohne Zuteilung: alle + beide Züge).
  // Push weiterhin nur an den Zug. Bestehende Einstellungen bleiben erhalten (Gruppen werden nur ergänzt).
  [
    `INSERT OR IGNORE INTO settings (key, value) VALUES ('publicGroups', '[]')`,
    `UPDATE settings SET value = (
       SELECT json_group_array(id) FROM (
         SELECT j.value AS id FROM settings s, json_each(s.value) j WHERE s.key = 'publicGroups'
         UNION
         SELECT id FROM groups WHERE id IN ('zug1', 'zug2') OR lower(trim(name)) IN ('1. zug', '2. zug')
       )
     ) WHERE key = 'publicGroups'`,
  ],
  // Ausbildung: Lehrveranstaltungsprogramm der Landesfeuerwehrschule (je Jahr aus den PDFs gelesen) und Anmeldewünsche
  [
    `CREATE TABLE IF NOT EXISTS lfs_years (
      year INTEGER PRIMARY KEY,
      courses_json TEXT NOT NULL DEFAULT '[]',
      uploaded_by TEXT NOT NULL,
      uploaded_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS lfs_dates (
      id TEXT PRIMARY KEY,
      year INTEGER NOT NULL,
      title TEXT NOT NULL,
      course TEXT,
      category TEXT NOT NULL DEFAULT '',
      start TEXT NOT NULL,
      end TEXT NOT NULL,
      days INTEGER NOT NULL DEFAULT 1
    )`,
    `CREATE INDEX IF NOT EXISTS lfs_dates_year ON lfs_dates (year, start)`,
    // Titel und Datum werden mitgespeichert: ein neu hochgeladenes Programm ändert bestehende Wünsche nicht
    `CREATE TABLE IF NOT EXISTS lfs_requests (
      id TEXT PRIMARY KEY,
      member_id TEXT NOT NULL,
      date_id TEXT NOT NULL,
      title TEXT NOT NULL,
      start TEXT NOT NULL,
      end TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'open',
      created_at INTEGER NOT NULL,
      confirmed_by TEXT NOT NULL DEFAULT '',
      confirmed_at INTEGER
    )`,
    `CREATE INDEX IF NOT EXISTS lfs_requests_member ON lfs_requests (member_id, created_at)`,
    `INSERT OR IGNORE INTO groups (id, name, sort)
     SELECT 'ausbildung', 'Ausbildung', COALESCE(MAX(sort), 0) + 1 FROM groups
     WHERE NOT EXISTS (SELECT 1 FROM groups WHERE lower(trim(name)) = 'ausbildung')`,
  ],
  // „Nur im Kalender“: Termine ohne Zielgruppe, zu denen niemand benachrichtigt wird (keine Erinnerung, kein Sofort-Push)
  [
    `CREATE TABLE IF NOT EXISTS event_silent (
      event_id TEXT PRIMARY KEY REFERENCES events(id) ON DELETE CASCADE
    )`,
  ],
  // „Zuletzt aktiv“ auch je Mitglied (members.last_login), damit es nach dem Entfernen eines Geräts erhalten bleibt:
  // einmal aus den vorhandenen Geräten übernehmen (wiederholbar – setzt nur spätere Zeitpunkte)
  [
    `UPDATE members SET last_login = (SELECT MAX(d.last_seen) FROM devices d WHERE d.member_id = members.id)
     WHERE (SELECT MAX(d.last_seen) FROM devices d WHERE d.member_id = members.id) > COALESCE(last_login, 0)`,
  ],
];

let ready: Promise<void> | null = null;

export function ensureSchema(db: D1Database): Promise<void> {
  ready ??= migrate(db).catch(err => {
    ready = null; // beim nächsten Aufruf erneut versuchen
    throw err;
  });
  return ready;
}

async function migrate(db: D1Database): Promise<void> {
  await db.prepare(`CREATE TABLE IF NOT EXISTS schema_version (version INTEGER NOT NULL)`).run();
  const row = await db.prepare(`SELECT MAX(version) AS version, COUNT(*) AS n FROM schema_version`).first<{ version: number | null; n: number }>();
  if (!row?.n) await db.prepare(`INSERT INTO schema_version (version) VALUES (0)`).run();
  let version = row?.version ?? 0;

  while (version < MIGRATIONS.length) {
    await db.batch([
      ...MIGRATIONS[version].map(sql => db.prepare(sql)),
      // nie zurücksetzen, auch wenn eine andere Instanz schon weiter ist
      db.prepare(`UPDATE schema_version SET version = MAX(version, ?)`).bind(version + 1),
    ]);
    version++;
  }
  await seed(db);
}

/** Fingerabdruck von data/quiz.json – ändert sich die Datei, werden die Fragen neu eingespielt */
async function quizFingerprint(): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(quizSeed)));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

/** Startdaten: Quizfragen immer im Stand von data/quiz.json.
 *  Der Login-Code für Feuerwehr Einsatz Info ist ein Zugangsgeheimnis – er steht nie im Quelltext,
 *  sondern wird von einem Admin im Admin-Bereich eingetragen (gespeichert nur in der Datenbank). */
async function seed(db: D1Database): Promise<void> {
  const fingerprint = await quizFingerprint();
  const state = await db
    .prepare(
      `SELECT (SELECT value FROM settings WHERE key = 'quizFingerprint') AS quiz`,
    )
    .first<{ quiz: string | null }>();
  if (state?.quiz !== fingerprint) {
    // Fragen komplett ersetzen – in einem Batch (= eine Transaktion), damit nie ein halber Stand sichtbar ist.
    // Ergebnisse hängen nur am Kategorienamen und bleiben erhalten.
    const stmts: D1PreparedStatement[] = [db.prepare(`DELETE FROM quiz_questions`)];
    for (const cat of quizSeed) {
      cat.questions.forEach((q, i) =>
        stmts.push(
          db
            .prepare(
              `INSERT OR IGNORE INTO quiz_questions (category, question, answers, correct, explanation, position)
               VALUES (?, ?, ?, ?, ?, ?)`,
            )
            .bind(cat.category, q.question, JSON.stringify(q.answers), q.correct, q.explanation, i),
        ),
      );
    }
    stmts.push(db.prepare(`INSERT OR REPLACE INTO settings VALUES ('quizFingerprint', ?)`).bind(fingerprint));
    await db.batch(stmts);
  }
}
