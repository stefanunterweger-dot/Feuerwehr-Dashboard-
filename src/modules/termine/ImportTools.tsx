import { useState } from 'react';
import { Download, FileUp } from 'lucide-react';
import type { EventImport, EventImportResult, Group } from '../../../shared/types';
import { api, errorText } from '../../lib/api';
import { useApiError } from '../../auth';
import { csvTemplate, downloadText, parseTermineCsv, type Skipped } from './planImport';

const fmt = new Intl.DateTimeFormat('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' });
const fmtTime = new Intl.DateTimeFormat('de-AT', { hour: '2-digit', minute: '2-digit' });

export const whenText = (e: EventImport) => `${fmt.format(e.startsAt)}${e.allDay ? '' : `, ${fmtTime.format(e.startsAt)}`}`;

/** Termine an den Server schicken (in Teilen, damit eine Anfrage klein bleibt) */
export async function sendEvents(events: EventImport[], planYear?: number): Promise<EventImportResult> {
  // Übungsplan: in einem Stück, weil der Server die alten Plan-Termine dabei ersetzt
  if (planYear !== undefined) return api.post<EventImportResult>('/admin/termine/import', { events, planYear });
  const total: EventImportResult = { created: 0, skipped: 0, replaced: 0 };
  for (let i = 0; i < events.length; i += 200) {
    const r = await api.post<EventImportResult>('/admin/termine/import', { events: events.slice(i, i + 200) });
    total.created += r.created;
    total.skipped += r.skipped;
  }
  return total;
}

/** Liste der Termine bzw. der nicht übernommenen Zeilen (aufklappbar) */
export function ImportDetails({ events, groups, skipped, warnings = [] }: { events: EventImport[]; groups: Group[]; skipped: Skipped[]; warnings?: string[] }) {
  const name = (id: string) => groups.find(g => g.id === id)?.name ?? id;
  return (
    <div className="stack" style={{ gap: 6 }}>
      {skipped.length > 0 && (
        <div className="banner orange">
          <b>{skipped.length === 1 ? '1 Termin wurde' : `${skipped.length} Termine wurden`} nicht übernommen:</b>
          <ul className="plain-list">{skipped.map((s, i) => <li key={i}>{s.text} – {s.reason}</li>)}</ul>
        </div>
      )}
      {warnings.length > 0 && <div className="banner blue"><ul className="plain-list">{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
      {events.length > 0 && (
        <details className="import-list">
          <summary>{events.length} erkannte Termine anzeigen</summary>
          <ul>
            {events.map((e, i) => (
              <li key={i}>
                <span className="num">{whenText(e)}</span> · <b>{e.title}</b>
                <span className="muted"> · {e.category}{e.groups.length ? ` · ${e.groups.map(name).join(', ')}` : ' · alle'}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** CSV-Vorlage herunterladen, am PC ausfüllen, wieder importieren (nur Admins) */
export function CsvImportCard({ year, groups, onDone }: { year: number; groups: Group[]; onDone: () => void }) {
  const toError = useApiError();
  const [parsed, setParsed] = useState<ReturnType<typeof parseTermineCsv> | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const pick = async (file: File | undefined) => {
    setMsg(null);
    setParsed(null);
    if (!file) return;
    try {
      const r = parseTermineCsv(await file.text(), groups);
      if (!r.events.length && !r.skipped.length) throw new Error(r.examples ? 'In der Datei stehen nur die Beispielzeilen – bitte eigene Termine eintragen.' : 'In der Datei sind keine Termine.');
      setParsed(r);
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  };

  const run = async () => {
    if (!parsed?.events.length) return;
    setBusy(true);
    try {
      const r = await sendEvents(parsed.events);
      setMsg({ ok: true, text: `Fertig: ${r.created} Termine übernommen${r.skipped ? `, ${r.skipped} waren schon eingetragen` : ''}. Sie stehen jetzt im Jahresplan und bei „Kommende“.` });
      setParsed(null);
      onDone();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card stack" style={{ gap: 10 }}>
      <h3><FileUp /> Termine importieren (CSV)</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Nur für Administratoren. <b>1.</b> Vorlage herunterladen und am PC mit Excel öffnen. <b>2.</b> Pro Zeile einen Termin
        eintragen (Datum, Beginn, Ende, Titel, Kategorie, Gruppen, Ort, Beschreibung – ohne Uhrzeit = ganztägig, Gruppen mit
        / trennen, leer = alle). Die Beispielzeilen löschen oder stehen lassen – sie werden ignoriert. <b>3.</b> Als
        „CSV UTF-8“ speichern und hier auswählen. Schon vorhandene Termine (gleicher Beginn und Titel) werden nicht doppelt angelegt.
      </p>
      <button className="btn secondary small" onClick={() => downloadText(csvTemplate(year, groups), `Termine-Vorlage-${year}.csv`)}>
        <Download /> Vorlage {year} herunterladen
      </button>
      <input className="input small" type="file" accept=".csv,text/csv" onChange={e => void pick(e.target.files?.[0])} aria-label="CSV-Datei mit Terminen wählen" />
      {parsed && (
        <>
          <div className="small">{parsed.events.length} Termine erkannt{parsed.examples ? ` (${parsed.examples} Beispielzeilen ignoriert)` : ''}.</div>
          <ImportDetails events={parsed.events} groups={groups} skipped={parsed.skipped} warnings={parsed.warnings} />
          <button className="btn" disabled={busy || !parsed.events.length} onClick={() => void run()}>
            {busy ? 'Speichern …' : `${parsed.events.length} Termine übernehmen`}
          </button>
        </>
      )}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}
