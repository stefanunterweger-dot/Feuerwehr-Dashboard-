import { useRef, useState } from 'react';
import { FileUp, Save, Trash2, TriangleAlert } from 'lucide-react';
import { lfsRange, type LfsCourse, type LfsDateInput, type LfsYearInfo } from '../../../shared/types';
import { api } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { useApiError } from '../../auth';
import { detectYear, parseProgram, parseRequirements, readPdf, type PdfContent } from './lfsParse';

// Admin: die zwei PDFs der Landesfeuerwehrschule hochladen – Termine und Voraussetzungen werden hier im Browser
// ausgelesen und erst nach Kontrolle gespeichert. Jedes Jahr gleich: Programm-PDF + Voraussetzungen-PDF auswählen, Speichern.

interface Parsed {
  program: PdfContent;
  courses: LfsCourse[];
  year: number;
  dates: LfsDateInput[];
  /** mit Voraussetzungen-PDF ausgelesen */
  withRequirements: boolean;
}

export function LfsAdminCard({ years, onSaved }: { years: LfsYearInfo[]; onSaved: () => void }) {
  const toError = useApiError();
  const [progFile, setProgFile] = useState<File | null>(null);
  const [reqFile, setReqFile] = useState<File | null>(null);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // Wer beide PDFs schnell nacheinander wählt, startet zwei Auswertungen – es zählt nur die letzte
  // (sonst könnte das Ergebnis ohne Voraussetzungen-PDF angezeigt und gespeichert werden).
  const run = useRef(0);

  const analyse = async (prog: File | null, req: File | null) => {
    const mine = ++run.current;
    setParsed(null);
    setMsg(null);
    if (!prog) { setBusy(''); return; }
    setBusy('Die PDFs werden ausgelesen …');
    try {
      const program = await readPdf(await prog.arrayBuffer(), true);
      const reqText = req ? (await readPdf(await req.arrayBuffer())).text : [];
      if (mine !== run.current) return;
      const courses = parseRequirements(reqText);
      const year = detectYear(program.text) ?? detectYear(reqText) ?? new Date().getFullYear() + 1;
      const dates = parseProgram(program, year, courses);
      if (!dates.length) throw new Error('Im Programm-PDF wurden keine Termine gefunden. Ist es das „Lehrveranstaltungsprogramm“ (Jahreskalender) der Landesfeuerwehrschule?');
      setParsed({ program, courses, year, dates, withRequirements: !!req });
    } catch (err) {
      if (mine === run.current) setMsg({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      if (mine === run.current) setBusy('');
    }
  };

  const changeYear = (y: number) => {
    if (!parsed || !Number.isInteger(y) || y < 2020 || y > 2100) return;
    setParsed({ ...parsed, year: y, dates: parseProgram(parsed.program, y, parsed.courses) });
  };

  const save = async () => {
    if (!parsed) return;
    if (years.some(y => y.year === parsed.year) && !confirm(`Für ${parsed.year} gibt es schon ein Programm. Ersetzen? (Abgegebene Anmeldewünsche bleiben erhalten.)`)) return;
    setBusy('Wird gespeichert …');
    setMsg(null);
    try {
      const r = await api.put<{ dates: number; courses: number }>(`/admin/lfs/${parsed.year}`, { courses: parsed.courses, dates: parsed.dates });
      setMsg({ ok: true, text: `Gespeichert: ${r.dates} Termine und ${r.courses} Lehrgänge für ${parsed.year}. Die Kameraden sehen sie jetzt im Reiter Ausbildung.` });
      setParsed(null);
      setProgFile(null);
      setReqFile(null);
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy('');
    }
  };

  const remove = async (y: number) => {
    if (!confirm(`Lehrgangsprogramm ${y} entfernen? Die Termine verschwinden aus dem Reiter (Anmeldewünsche bleiben erhalten).`)) return;
    try {
      await api.del(`/admin/lfs/${y}`);
      onSaved();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };

  const unmatched = parsed ? [...new Set(parsed.dates.filter(d => !d.course).map(d => d.title))] : [];
  return (
    <div className="card stack">
      <h3><FileUp /> LFS-Programm hochladen</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Nur für Admins. Einmal im Jahr die beiden PDFs der Landesfeuerwehrschule auswählen – die App liest Termine, Dauer und Voraussetzungen
        selbst aus. Vor dem Speichern siehst du, was erkannt wurde.
      </p>
      <div className="field">
        <label htmlFor="lfs-prog">1. Lehrveranstaltungsprogramm (Jahreskalender, PDF)</label>
        <input id="lfs-prog" className="input" type="file" accept="application/pdf,.pdf" onChange={e => { const f = e.target.files?.[0] ?? null; setProgFile(f); void analyse(f, reqFile); }} />
      </div>
      <div className="field">
        <label htmlFor="lfs-req">2. Voraussetzungen Lehrveranstaltungsbesuch (PDF)</label>
        <input id="lfs-req" className="input" type="file" accept="application/pdf,.pdf" onChange={e => { const f = e.target.files?.[0] ?? null; setReqFile(f); void analyse(progFile, f); }} />
      </div>
      {busy && <div className="msg ok">{busy}</div>}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}

      {parsed && (
        <div className="stack" style={{ gap: 8 }}>
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <label htmlFor="lfs-year" className="small">Jahr</label>
            <input id="lfs-year" className="input small num" style={{ width: 100 }} type="number" min={2020} max={2100} value={parsed.year} onChange={e => changeYear(Number(e.target.value))} />
          </div>
          <div className="banner green">
            Erkannt: <b>{parsed.dates.length} Termine</b> ({parsed.dates[0] && lfsRange(parsed.dates[0].start, parsed.dates[0].start)} bis {parsed.dates.at(-1) && lfsRange(parsed.dates.at(-1)!.end, parsed.dates.at(-1)!.end)})
            {parsed.withRequirements ? <> und <b>{parsed.courses.length} Lehrgänge</b> mit Voraussetzungen.</> : '.'}
          </div>
          {!parsed.withRequirements && <div className="banner orange"><TriangleAlert size={16} /> Ohne das Voraussetzungen-PDF fehlen Voraussetzungen und Dauer der Kurse. Es kann auch später zusammen mit dem Programm nochmal hochgeladen werden.</div>}
          {parsed.dates.length < 40 && <div className="banner orange"><TriangleAlert size={16} /> Ungewöhnlich wenige Termine – ist das wirklich das Lehrveranstaltungsprogramm?</div>}
          {!!unmatched.length && parsed.withRequirements && (
            <details className="disclosure">
              <summary>{unmatched.length} Veranstaltungen ohne Eintrag in den Voraussetzungen</summary>
              <p className="small muted">Das sind meist Sonderveranstaltungen (Bewerterschulungen, Leistungsprüfungen). Sie werden trotzdem angezeigt – nur ohne Voraussetzungen.</p>
              <ul className="plain-list small">{unmatched.map(t => <li key={t}>{t}</li>)}</ul>
            </details>
          )}
          <details className="disclosure">
            <summary>Alle erkannten Termine ansehen</summary>
            <ul className="plain-list small num">
              {parsed.dates.map((d, i) => <li key={i}>{lfsRange(d.start, d.end)} – {d.title}</li>)}
            </ul>
          </details>
          <button className="btn" disabled={!!busy} onClick={() => void save()}><Save /> Für {parsed.year} speichern</button>
        </div>
      )}

      {!!years.length && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="overline">Hochgeladen</div>
          {years.map(y => (
            <div key={y.year} className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <span className="small"><b className="num">{y.year}</b> · {y.dates} Termine · {y.courses ? `${y.courses} Lehrgänge` : 'ohne Voraussetzungen'} · {y.uploadedBy}, {formatDateTime(y.uploadedAt)}</span>
              <button className="icon-btn danger" aria-label={`Programm ${y.year} entfernen`} onClick={() => void remove(y.year)}><Trash2 size={18} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
