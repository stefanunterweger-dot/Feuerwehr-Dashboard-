import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { CalendarPlus, FileUp, Trash2 } from 'lucide-react';
import type { DocInfo, DocList, EventImport, EventImportResult, Group } from '../../../shared/types';
import { ImportDetails, sendEvents } from '../termine/ImportTools';
import type { Skipped } from '../termine/planImport';
import { api, errorText, getCached } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useAuth } from '../../auth';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { PageProps } from '../../App';

const PdfViewer = lazy(() => import('../rettungskarten/PdfViewer').then(m => ({ default: m.PdfViewer })));

// Übungsplan als PDF: ein Admin lädt ihn je Jahr hoch; Kameraden sehen nur den Plan des aktuellen Jahres.
// Der angezeigte Plan wird am Gerät gespeichert (eigenes Dokument der Feuerwehr) und geht dann auch offline.

const CACHE = 'ffs-docs-v1';
const pdfUrl = (d: DocInfo) => `/api/docs/uebungsplan/${d.year}/pdf?v=${d.uploadedAt}`;

async function loadPdf(d: DocInfo): Promise<ArrayBuffer> {
  const url = pdfUrl(d);
  const cache = typeof caches !== 'undefined' ? await caches.open(CACHE).catch(() => null) : null;
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();
  const res = await fetch(url, { credentials: 'same-origin' });
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('pdf')) {
    const msg = await res.json().then((x: { error?: string }) => x.error).catch(() => undefined);
    throw new Error(msg ?? 'Der Übungsplan konnte nicht geladen werden.');
  }
  const buf = await res.arrayBuffer();
  if (cache) {
    // ältere Fassungen desselben Jahres entfernen, neue speichern
    for (const req of await cache.keys()) {
      if (req.url.includes(`/uebungsplan/${d.year}/`) && !req.url.endsWith(`v=${d.uploadedAt}`)) await cache.delete(req);
    }
    await cache.put(url, new Response(buf.slice(0), { headers: { 'content-type': 'application/pdf' } })).catch(() => {});
  }
  return buf;
}

export function UebungsplanPage(_props: PageProps) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const [list, setList] = useState<DocList | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [data, setData] = useState<ArrayBuffer | null>(null);
  const [error, setError] = useState('');

  const reload = useCallback(() => {
    getCached<DocList>('/docs/uebungsplan', 'docs-uebungsplan')
      .then(r => { setList(r.data); setYear(y => y ?? r.data.currentYear); })
      .catch(err => setError(errorText(err)));
  }, []);
  useEffect(reload, [reload]);

  const doc = list?.docs.find(d => d.year === year) ?? null;

  useEffect(() => {
    setData(null);
    setError('');
    if (!doc) return;
    let cancelled = false;
    loadPdf(doc).then(b => !cancelled && setData(b)).catch(err => !cancelled && setError(errorText(err)));
    return () => { cancelled = true; };
  }, [doc]);

  if (!list) return <div className="stack"><h2 className="page-title">Übungsplan</h2>{error ? <div className="banner red">{error}</div> : <div className="empty">Lädt …</div>}</div>;

  const isCurrent = year === list.currentYear;
  return (
    <div className="stack">
      <h2 className="page-title">Übungsplan {year}</h2>

      {admin && doc && !isCurrent && (
        <div className="banner orange">Vorschau für Admins – die Kameraden sehen diesen Plan erst ab 1. Jänner {year}.</div>
      )}

      {error && <div className="banner red">{error}</div>}

      {!doc && (
        <div className="empty">
          Für {year} ist noch kein Übungsplan veröffentlicht.
          {admin ? ' Unten unter „Übungsplan verwalten“ als PDF hochladen.' : ''}
        </div>
      )}

      {doc && !data && !error && <div className="empty">Übungsplan wird geladen …</div>}

      {doc && data && (
        <ErrorBoundary>
          <Suspense fallback={<div className="empty">Wird angezeigt …</div>}>
            <PdfViewer inline title={`Übungsplan ${doc.year}`} subtitle={`Stand ${formatDateTime(doc.uploadedAt)}`} data={data} />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Verwaltung unter dem Plan: zuerst sieht man den Plan, Admins scrollen zum Hochladen */}
      {admin && (
        <AdminPanel list={list} year={year ?? list.currentYear} data={doc ? data : null} onYear={setYear} onChanged={reload} />
      )}
    </div>
  );
}

function AdminPanel({ list, year, data, onYear, onChanged }: {
  list: DocList; year: number; data: ArrayBuffer | null; onYear: (y: number) => void; onChanged: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [planCount, setPlanCount] = useState(0);
  const [result, setResult] = useState<{ res: EventImportResult | null; events: EventImport[]; skipped: Skipped[]; note: string } | null>(null);

  useEffect(() => {
    getCached<{ groups: Group[] }>('/groups', 'groups').then(r => setGroups(r.data.groups)).catch(() => {});
  }, []);
  const loadCount = useCallback(() => {
    api.get<{ count: number }>(`/admin/termine/plan/${year}`).then(r => setPlanCount(r.count)).catch(() => setPlanCount(0));
  }, [year]);
  useEffect(() => { setResult(null); loadCount(); }, [loadCount]);

  /** Termine aus dem PDF erkennen und in den Kalender übernehmen (ersetzt früher aus diesem Plan übernommene) */
  const importPlan = async (bytes: Uint8Array | ArrayBuffer) => {
    setResult({ res: null, events: [], skipped: [], note: 'Termine im Übungsplan werden erkannt …' });
    try {
      const { readPlanPdf } = await import('../termine/planImport');
      const { events, skipped } = await readPlanPdf(bytes, year, groups);
      if (!events.length) {
        setResult({ res: null, events, skipped, note: 'Im PDF wurden keine Termine erkannt (z. B. eingescannter Plan ohne Text). Die Termine bitte unter Termine → „Termine importieren (CSV)“ oder mit „Neu“ eintragen.' });
        return;
      }
      const res = await sendEvents(events, year);
      setResult({ res, events, skipped, note: '' });
      loadCount();
    } catch (err) {
      setResult({ res: null, events: [], skipped: [], note: `Termine konnten nicht übernommen werden: ${errorText(err)}` });
    }
  };

  const removePlanEvents = async () => {
    if (!confirm(`Die ${planCount} aus dem Übungsplan ${year} übernommenen Termine aus dem Kalender entfernen? Der Übungsplan (PDF) bleibt.`)) return;
    try {
      await api.del(`/admin/termine/plan/${year}`);
      setResult(null);
      setMsg({ ok: true, text: 'Die übernommenen Termine wurden entfernt.' });
      loadCount();
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    }
  };
  const years = [...new Set([list.currentYear, list.currentYear + 1, ...list.docs.map(d => d.year)])].sort((a, b) => b - a);
  const existing = list.docs.find(d => d.year === year);

  const upload = async () => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      return setMsg({ ok: false, text: `Die Datei hat ${(file.size / 1048576).toFixed(1)} MB – höchstens 2 MB. Bitte das PDF verkleinern (z. B. beim Speichern als PDF „Minimale Größe“ wählen).` });
    }
    if (existing && !confirm(`Den vorhandenen Übungsplan ${year} ersetzen?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch(`/api/admin/docs/uebungsplan/${year}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/pdf', 'x-filename': encodeURIComponent(file.name) },
        body: file,
      });
      const body = await res.json().catch(() => ({})) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? `Hochladen nicht möglich (Fehler ${res.status}) – bitte ein kleineres PDF versuchen.`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      setFile(null);
      setMsg({ ok: true, text: year === list.currentYear ? `Übungsplan ${year} ist jetzt für alle sichtbar.` : `Gespeichert – sichtbar für alle ab 1. Jänner ${year}.` });
      onChanged();
      await importPlan(bytes);
    } catch (err) {
      setMsg({ ok: false, text: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing || !confirm(`Übungsplan ${year} löschen?`)) return;
    await api.del(`/admin/docs/uebungsplan/${year}`).catch(() => {});
    if (planCount > 0 && confirm(`Auch die ${planCount} daraus übernommenen Termine aus dem Kalender entfernen?`)) {
      await api.del(`/admin/termine/plan/${year}`).catch(() => {});
      loadCount();
    }
    setResult(null);
    onChanged();
  };

  return (
    <div className="card stack">
      <h3><FileUp /> Übungsplan verwalten</h3>
      <div className="field">
        <label htmlFor="up-year">Jahr</label>
        <select id="up-year" className="input small" value={year} onChange={e => onYear(Number(e.target.value))}>
          {years.map(y => <option key={y} value={y}>{y}{list.docs.some(d => d.year === y) ? ' – hochgeladen' : ''}</option>)}
        </select>
      </div>
      {existing && (
        <div className="small muted">
          {existing.name} · {Math.max(1, Math.round(existing.size / 1024))} kB · hochgeladen von {existing.uploadedBy}, {formatDateTime(existing.uploadedAt)}
        </div>
      )}
      <input className="input small" type="file" accept="application/pdf,.pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} aria-label="PDF-Datei wählen" />
      <div className="btn-row">
        <button className="btn secondary" disabled={!file || busy} onClick={() => void upload()}>{busy ? 'Lädt hoch …' : existing ? 'Ersetzen' : 'Hochladen'}</button>
        {existing && <button className="btn danger" onClick={() => void remove()}><Trash2 /> Löschen</button>}
      </div>
      <p className="small muted" style={{ margin: 0 }}>
        PDF, höchstens 2 MB. Die Kameraden sehen immer nur den Plan des aktuellen Jahres ({list.currentYear}) – ein Plan
        für {list.currentYear + 1} erscheint bei allen am 1. Jänner. <b>Die Termine im Plan werden beim Hochladen automatisch
        erkannt</b> und in Jahresplan und „Kommende“ eingetragen (mit Erinnerung, ohne Sofort-Benachrichtigung). Wird der Plan
        ersetzt, werden auch diese Termine ersetzt.
      </p>
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
      {result && (
        <div className="stack" style={{ gap: 8 }}>
          {result.note && <div className={`banner ${result.res || result.note.endsWith('…') ? 'blue' : 'orange'}`}>{result.note}</div>}
          {result.res && (
            <div className="banner green">
              <b>{result.res.created} Termine</b> aus dem Übungsplan in Jahresplan und „Kommende“ übernommen
              {result.res.skipped ? ` · ${result.res.skipped} waren schon eingetragen` : ''}
              {result.res.replaced ? ` · ${result.res.replaced} früher übernommene ersetzt` : ''}.
              Einzelne Termine lassen sich unter Termine ändern oder löschen.
            </div>
          )}
          <ImportDetails events={result.events} groups={groups} skipped={result.skipped} />
        </div>
      )}
      {existing && (
        <div className="btn-row" style={{ flexWrap: 'wrap' }}>
          <button className="btn secondary small" disabled={!data || result?.note.endsWith('…')} onClick={() => data && void importPlan(data)}>
            <CalendarPlus /> {planCount ? 'Termine erneut übernehmen' : 'Termine aus dem Plan übernehmen'}
          </button>
          {planCount > 0 && <button className="btn ghost small" onClick={() => void removePlanEvents()}>Übernommene Termine entfernen ({planCount})</button>}
        </div>
      )}
    </div>
  );
}
