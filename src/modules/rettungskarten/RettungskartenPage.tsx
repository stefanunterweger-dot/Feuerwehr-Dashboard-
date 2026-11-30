import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BatteryCharging, CarFront, ChevronDown, ChevronRight, ChevronUp, CircleHelp, CloudDownload, ExternalLink, Fuel, KeyRound, QrCode, RefreshCw, Search, Star, Trash2, X, Zap,
} from 'lucide-react';
import { DRIVES, foldName, HAZARD_DRIVES, type Drive, type PlateLinkInfo, type RescuePack, type RescueSheet } from '../../../shared/types';
import { api, errorText, getCached } from '../../lib/api';
import { useAuth } from '../../auth';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { Sheet } from '../../components/Sheet';
import { isCollection, loadRescueData, searchSheets, sheetTitle, yearsLabel, type RescueData } from './data';
import {
  clearAll, downloadPack, formatBytes, getPdf, offlineEntries, packStats, PdfError, removePack, setPinned, type PackProgress,
} from './offline';
import type { PageProps } from '../../App';

const PdfViewer = lazy(() => import('./PdfViewer').then(m => ({ default: m.PdfViewer })));
const QrScanner = lazy(() => import('../../components/QrScanner').then(m => ({ default: m.QrScanner })));

const EURO_RESCUE = 'https://rescue.euroncap.com';
const OEAMTC = 'https://www.oeamtc.at/mitgliedschaft/leistungen/rettungskarte-zum-ausdrucken-was-ist-das-16185316';
const PAGE_SIZE = 60;
// Filter in der Suche (optional): alternative Antriebe zuerst, Verbrenner zuletzt
const SEARCH_DRIVES: Drive[] = [...HAZARD_DRIVES, 'V'];

const openExternal = (url: string) => window.open(url, '_blank', 'noopener');

export function DriveBadges({ drives }: { drives: Drive[] }) {
  return (
    <span className="drive-badges">
      {drives.filter(d => d !== 'V').map(d => (
        <span key={d} className={`drive drive-${d}`} title={DRIVES[d]}>
          {d === 'E' || d === 'P' || d === 'H' ? <Zap aria-hidden="true" /> : <Fuel aria-hidden="true" />} {DRIVES[d]}
        </span>
      ))}
    </span>
  );
}

interface Open {
  sheet: RescueSheet;
  title: string;
  data: ArrayBuffer;
  fromDevice: boolean;
}

export function RettungskartenPage(_props: PageProps) {
  const { me } = useAuth();
  const admin = me?.role === 'admin';
  const [data, setData] = useState<RescueData | null>(null);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('');
  const [drives, setDrives] = useState<Drive[]>([]);
  const [make, setMake] = useState<string | null>(null);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [pack, setPack] = useState<RescuePack | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ sheet: RescueSheet; message: string } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<string | null>(null);
  const [offlineTick, setOfflineTick] = useState(0);
  // 1. Euro RESCUE (eingebettet) – 2. nur wenn dort nichts gefunden: Herstellerliste
  const [maker, setMaker] = useState(() => {
    try { return sessionStorage.getItem('ffs-rk-maker') === '1'; } catch { return false; }
  });
  const toggleMaker = () => setMaker(v => {
    try { sessionStorage.setItem('ffs-rk-maker', v ? '0' : '1'); } catch { /* egal */ }
    return !v;
  });

  useEffect(() => {
    loadRescueData().then(setData).catch(err => setLoadError(errorText(err)));
    getCached<RescuePack>('/rk/pack').then(r => setPack(r.data)).catch(() => {});
    const onChange = () => setOfflineTick(t => t + 1);
    window.addEventListener('ffs-rk-offline', onChange);
    return () => window.removeEventListener('ffs-rk-offline', onChange);
  }, []);

  // Offline-Speicherung vom Admin abgeschaltet → gespeicherte Karten am Gerät entfernen
  useEffect(() => {
    if (pack && !pack.offline && Object.keys(offlineEntries()).length) void clearAll();
  }, [pack]);

  const offlineAllowed = !!pack?.offline;
  // Standard: Original beim Hersteller öffnen (rechtlich sauber); Anzeige über unseren Server nur, wenn ein Admin es freigibt
  const inApp = !!pack?.inApp;
  const yearNum = /^\d{4}$/.test(year) ? Number(year) : null;
  const filtering = !!(query.trim() || yearNum || drives.length || make);
  const results = useMemo(
    () => (data && filtering ? searchSheets(data, { query, year: yearNum, drives, make }) : []),
    [data, filtering, query, yearNum, drives, make],
  );
  useEffect(() => setLimit(PAGE_SIZE), [query, yearNum, drives, make]);

  const stored = useMemo(() => offlineEntries(), [offlineTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // Anzahl Karten je Hersteller (für die Kacheln und für Marken, die nur ein Portal haben)
  const counts = useMemo(() => {
    const out = new Map<string, number>();
    for (const s of data?.sheets ?? []) out.set(s.make, (out.get(s.make) ?? 0) + 1);
    return out;
  }, [data]);

  const openSheet = useCallback(async (sheet: RescueSheet) => {
    if (!data) return;
    if (!inApp) {
      openExternal(sheet.url);
      return;
    }
    const title = sheetTitle(data, sheet);
    setOpening(sheet.id);
    setFailed(null);
    try {
      const r = await getPdf(sheet.url, title, offlineAllowed);
      setOpen({ sheet, title, ...r });
    } catch (err) {
      setFailed({ sheet, message: err instanceof PdfError ? err.message : 'Die Rettungskarte konnte nicht geladen werden.' });
    } finally {
      setOpening(null);
    }
  }, [data, offlineAllowed, inApp]);

  const togglePin = async () => {
    if (!open) return;
    const pinned = !!offlineEntries()[open.sheet.url]?.pinned;
    await setPinned(open.sheet.url, open.title, !pinned).catch(() => {});
  };

  const onScan = useCallback((text: string) => {
    setScanning(false);
    setScanned(text.trim());
  }, []);

  // Marken ohne einzelne Karten (nur Hersteller-Portal): bei Auswahl oder passender Suche direkt aufs Portal verweisen
  const portalOnly = useMemo(() => {
    if (!data || results.length) return [];
    if (make) return data.makes.filter(m => m.id === make && !counts.get(m.id));
    const q = foldName(query);
    if (q.length < 2) return [];
    return data.makes
      .filter(m => !counts.get(m.id) && [m.name, ...(m.aliases ?? [])].some(n => foldName(n).includes(q)))
      .slice(0, 3);
  }, [data, results.length, make, query, counts]);

  const toggleDrive = (d: Drive) => setDrives(list => (list.includes(d) ? list.filter(x => x !== d) : [...list, d]));
  const makeInfo = make && data ? data.makeById.get(make) : null;

  return (
    <div className="stack">
      <h2 className="page-title">Rettungskarten</h2>

      <PlateCard admin={admin} />

      <EuroRescueCard />

      <button className={`btn ${maker ? 'ghost' : 'secondary'} rk-maker-toggle`} aria-expanded={maker} onClick={toggleMaker}>
        {maker ? <><ChevronUp /> Herstellerliste ausblenden</> : <><ChevronDown /> Nicht in Euro RESCUE gefunden? Beim Hersteller suchen</>}
      </button>

      {maker && <>
      <h3 className="section-head">Beim Hersteller suchen</h3>
      <div className="btn-row">
        <button className="btn secondary" onClick={() => { setScanned(null); setScanning(true); }}><QrCode /> QR am Fahrzeug scannen</button>
      </div>

      <div className="card stack">
        <div className="field">
          <div className="search">
            <Search aria-hidden="true" />
            <input className="input" type="search" value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Marke oder Modell" aria-label="Marke oder Modell" aria-describedby="rk-hint" enterKeyHint="search" />
          </div>
          <span id="rk-hint" className="small muted">z. B. Golf, Model 3 oder ID.3</span>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input className="input small num" style={{ width: 110 }} inputMode="numeric" maxLength={4} value={year}
            onChange={e => setYear(e.target.value.replace(/\D/g, ''))} placeholder="Baujahr" aria-label="Baujahr" />
          {make && makeInfo && (
            <button className="chip" aria-pressed onClick={() => setMake(null)} aria-label={`Filter ${makeInfo.name} entfernen`}>{makeInfo.name} <X /></button>
          )}
        </div>
        <div className="chips" role="group" aria-label="Antrieb">
          {SEARCH_DRIVES.map(d => (
            <button key={d} className="chip" aria-pressed={drives.includes(d)} onClick={() => toggleDrive(d)}>{DRIVES[d]}</button>
          ))}
        </div>
      </div>

      {loadError && <div className="banner red">{loadError}</div>}
      {failed && (
        <div className="banner orange stack" style={{ gap: 8 }}>
          <div>{failed.message}</div>
          <button className="btn small secondary" onClick={() => openExternal(failed.sheet.url)}><ExternalLink /> Original beim Hersteller öffnen</button>
        </div>
      )}

      {!data && !loadError && <div className="empty">Fahrzeugliste wird geladen …</div>}

      {data && filtering && (
        <>
          {results.length > 0 && <h3 className="section-head">Treffer <span className="count">{results.length} Rettungskarte{results.length === 1 ? '' : 'n'}</span></h3>}
          {portalOnly.map(m => (
            <div key={m.id} className="banner orange stack" style={{ gap: 8 }}>
              <div>
                Für {m.name} sind in der App keine einzelnen Rettungskarten hinterlegt.
                {m.portal ? ' Im Hersteller-Portal' : ' Bei Euro Rescue (unten)'} nachsehen – oder den QR-Code am Fahrzeug scannen.
              </div>
              {m.portal && (
                <button className="btn small secondary" onClick={() => openExternal(m.portal!)}><ExternalLink /> Portal {m.name} öffnen</button>
              )}
            </div>
          ))}
          {results.length === 0 && !portalOnly.length && (
            <div className="empty">Keine Rettungskarte gefunden. Weniger eingeben oder Filter entfernen.</div>
          )}
          {results.length > 0 && (
            <div className="list">
              {results.slice(0, limit).map(s => (
                <SheetRow key={s.id} data={data} sheet={s} busy={opening === s.id} saved={!!stored[s.url]} external={!inApp} onOpen={() => void openSheet(s)} />
              ))}
            </div>
          )}
          {results.length > limit && <button className="btn ghost" onClick={() => setLimit(l => l + PAGE_SIZE)}>Weitere anzeigen</button>}
          <NotFoundHelp portal={portalOnly.length ? undefined : makeInfo?.portal} makeName={makeInfo?.name} admin={admin} />
        </>
      )}

      {data && !filtering && (
        <>
          <OfflineList data={data} stored={stored} onOpen={openSheet} />
          {([['Pkw und Transporter', data.makes.filter(m => m.group !== 'nfz')], ['Lkw und Busse', data.makes.filter(m => m.group === 'nfz')]] as const)
            .filter(([, list]) => list.length)
            .map(([label, list]) => (
              <section key={label} className="stack" style={{ gap: 'var(--sp-2)' }}>
                <h3 className="section-head">{label} <span className="count">{list.length}</span></h3>
                <div className="make-grid">
                  {list.map(m => {
                    const n = counts.get(m.id) ?? 0;
                    return (
                      <button key={m.id} className="make-tile" onClick={() => setMake(m.id)}
                        aria-label={`${m.name}, ${n ? `${n} Rettungskarte${n === 1 ? '' : 'n'}` : 'Hersteller-Portal'}`}>
                        <span className="make-name">{m.name}</span>
                        <span className="make-count">{n ? n : 'Portal'}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          <NotFoundHelp admin={admin} />
        </>
      )}

      {data && <OfflineCard data={data} pack={pack} />}

      <p className="small muted" style={{ margin: 0 }}>
        Die Herstellerliste verweist direkt auf die offiziellen Seiten der Hersteller{inApp ? '; die Karten werden in der App angezeigt' : ' – die Karte öffnet sich dort als PDF'}.
      </p>
      </>}

      <p className="small muted" style={{ margin: 0 }}>
        Nachrüstungen (z. B. Gasanlage) stehen nicht auf der Rettungskarte – die Kennzeichenabfrage zeigt die zugelassene Antriebsart.
        Ohne Netz: die App „Euro Rescue“ mit offline geladenen Karten oder die Polizei vor Ort (EKIS).
      </p>

      {scanning && (
        <Sheet onClose={() => setScanning(false)}>
          <h2>QR-Code am Fahrzeug</h2>
          <p className="small muted" style={{ margin: 0 }}>Meist im Tankdeckel, an der B-Säule oder an der Scheibe.</p>
          <ErrorBoundary>
            <Suspense fallback={<div className="empty">Kamera wird gestartet …</div>}>
              <QrScanner onResult={onScan} onCancel={() => setScanning(false)} />
            </Suspense>
          </ErrorBoundary>
        </Sheet>
      )}
      {scanned !== null && (
        <ScannedSheet text={scanned} inApp={inApp} onClose={() => setScanned(null)} onOpenPdf={url => {
          setScanned(null);
          void openSheet({ id: 'qr', make: 'qr', model: 'Rettungskarte (QR-Code)', drives: [], url });
        }} />
      )}

      {/* Vollbild-Anzeige direkt in <body> (wie die Fenster), damit am iPhone Kopf- und Reiterleiste nicht darüber liegen */}
      {open && createPortal(
        <ErrorBoundary>
          <Suspense fallback={<div className="pdf-viewer"><div className="empty" style={{ color: '#fff' }}>Wird geöffnet …</div></div>}>
            <PdfViewer
              title={open.sheet.make === 'qr' ? 'Rettungskarte (QR-Code)' : open.title}
              data={open.data}
              fromDevice={open.fromDevice}
              pinned={!!stored[open.sheet.url]?.pinned}
              canPin={offlineAllowed}
              onTogglePin={() => void togglePin()}
              onClose={() => setOpen(null)}
            />
          </Suspense>
        </ErrorBoundary>,
        document.body,
      )}
    </div>
  );
}

function SheetRow({ data, sheet, busy, saved, external, onOpen }: {
  data: RescueData; sheet: RescueSheet; busy: boolean; saved: boolean; external: boolean; onOpen: () => void;
}) {
  const make = data.makeById.get(sheet.make)?.name ?? sheet.make;
  const years = yearsLabel(sheet);
  return (
    <button className="list-item" onClick={onOpen} disabled={busy}>
      <span className="grow" style={{ flex: 1, minWidth: 0 }}>
        <div className="title">{make} {sheet.model} {sheet.variant && <span className="variant">{sheet.variant}</span>}</div>
        <div className="sub num">
          {[years, sheet.custom ? 'von Admin ergänzt' : '', isCollection(sheet) ? 'Sammeldokument – Modell im PDF suchen' : ''].filter(Boolean).join(' · ')}
          {sheet.drives.some(d => d !== 'V') && <> <DriveBadges drives={sheet.drives} /></>}
        </div>
      </span>
      {saved && <Star className="saved" fill="currentColor" aria-label="offline gespeichert" />}
      {busy ? <span className="small muted">lädt …</span> : external ? <ExternalLink className="chev" aria-label="öffnet beim Hersteller" /> : <ChevronRight className="chev" />}
    </button>
  );
}

function OfflineList({ data, stored, onOpen }: { data: RescueData; stored: ReturnType<typeof offlineEntries>; onOpen: (s: RescueSheet) => void }) {
  const pinned = Object.entries(stored).filter(([, e]) => e.pinned);
  if (!pinned.length) return null;
  const byUrl = new Map(data.sheets.map(s => [s.url, s]));
  return (
    <>
      <h3 className="section-head">Offline gemerkt <span className="count">{pinned.length}</span></h3>
      <div className="list">
        {pinned.map(([url, e]) => {
          const sheet = byUrl.get(url) ?? { id: url, make: 'qr', model: e.title, drives: [], url };
          return (
            <button key={url} className="list-item" onClick={() => onOpen(sheet)}>
              <Star aria-hidden="true" />
              <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                <div className="title">{e.title}</div>
                <div className="sub num">{formatBytes(e.size)} · am Gerät gespeichert</div>
              </span>
              <ChevronRight className="chev" />
            </button>
          );
        })}
      </div>
    </>
  );
}

function NotFoundHelp({ portal, makeName, admin }: { portal?: string; makeName?: string; admin: boolean }) {
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <h3><CircleHelp /> Nicht dabei?</h3>
      <div className="link-buttons">
        {portal && <button className="btn secondary small" onClick={() => openExternal(portal)}><ExternalLink /> Portal {makeName}</button>}
        <button className="btn secondary small" onClick={() => openExternal(OEAMTC)}><ExternalLink /> ÖAMTC-Herstellerliste</button>
      </div>
      <div className="small muted">
        Ohne Netz oder ohne Karte: Polizei vor Ort um Marke, Type und Baujahr bitten (EKIS) und nach ÖBFV-Info E-20 vorgehen.
        {admin && ' Als Admin kannst du fehlende Fahrzeuge im Admin-Bereich unter „Rettungskarten“ ergänzen.'}
      </div>
    </div>
  );
}

/**
 * Euro RESCUE (Euro NCAP / CTIF): offizielle Rettungskarten nach ISO 17840 – die Webseite rescue.euroncap.com wird
 * unverändert eingebettet (wie ein Link; keine Kopie). Zuerst hier suchen, erst dann beim Hersteller.
 */
function EuroRescueCard() {
  const [key, setKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  return (
    <section className="card flush rk-euro" aria-label="Euro RESCUE">
      <div className="rk-euro-head">
        <span className="grow"><b>Euro RESCUE</b> <span className="small muted">· offizielle Rettungskarten (Euro NCAP)</span></span>
        <button className="icon-btn" aria-label="Euro RESCUE neu laden" onClick={() => { setLoaded(false); setKey(k => k + 1); }}><RefreshCw size={18} /></button>
      </div>
      <div className="rk-euro-frame">
        {!loaded && <div className="empty rk-euro-loading">Euro RESCUE wird geladen …</div>}
        <iframe key={key} src={EURO_RESCUE} title="Euro RESCUE – Rettungskarten" allow="camera; fullscreen" onLoad={() => setLoaded(true)} />
      </div>
    </section>
  );
}

/** Kennzeichenabfrage über den Teilungs-Link von feuerwehrapp.at */
function PlateCard({ admin }: { admin: boolean }) {
  const [info, setInfo] = useState<PlateLinkInfo | null>(null);
  const [asking, setAsking] = useState(false);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    getCached<PlateLinkInfo>('/rk/plate').then(r => setInfo(r.data)).catch(() => {});
  }, []);

  if (!info) return null;
  if (!info.configured) {
    return admin ? (
      <div className="banner orange">
        <KeyRound /> Kennzeichenabfrage: Im Admin-Bereich den Teilungs-Link von feuerwehrapp.at hinterlegen,
        dann können Administratoren und die Kommandantschaft hier abfragen.
      </div>
    ) : null;
  }

  const start = async () => {
    setAsking(true);
    setUrl('');
    setError('');
    try {
      setUrl((await api.post<{ url: string }>('/rk/plate/open')).url);
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <>
      <button className="btn" onClick={() => void start()}><CarFront /> Kennzeichen abfragen</button>
      {asking && (
        <Sheet onClose={() => setAsking(false)}>
          <div className="stack">
            <h2>Kennzeichenabfrage</h2>
            <div className="banner orange">
              Nur im Einsatz! Jede Abfrage wird bei feuerwehrapp.at protokolliert (§ 47 Abs. 4d KFG)
              {info.owner ? <> – im Namen von <b>{info.owner}</b></> : null}. Die App vermerkt zusätzlich, wer den Link geöffnet hat.
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              Ergebnis: Marke, Type, Baujahr und Antriebsart. Danach oben in Euro RESCUE die Rettungskarte suchen.
              Nur österreichische Kennzeichen – ausländische Fahrzeuge über die Polizei.
            </p>
            {error && <div className="msg error">{error}</div>}
            {url ? (
              <a className="btn" href={url} target="_blank" rel="noopener noreferrer" onClick={() => setAsking(false)}>
                <ExternalLink /> feuerwehrapp.at öffnen
              </a>
            ) : !error && <div className="empty">Link wird geladen …</div>}
            <button className="btn ghost" onClick={() => setAsking(false)}>Abbrechen</button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function ScannedSheet({ text, inApp, onClose, onOpenPdf }: { text: string; inApp: boolean; onClose: () => void; onOpenPdf: (url: string) => void }) {
  let url: URL | null = null;
  try {
    url = /^https?:\/\//i.test(text) ? new URL(text) : null;
  } catch {
    url = null;
  }
  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <h2>QR-Code gelesen</h2>
        {url ? (
          <>
            <div className="explain" style={{ wordBreak: 'break-all' }}>{url.hostname}</div>
            {inApp && <button className="btn" onClick={() => onOpenPdf(url!.href)}>In der App anzeigen</button>}
            <button className={`btn ${inApp ? 'secondary' : ''}`} onClick={() => openExternal(url!.href)}><ExternalLink /> Rettungskarte öffnen</button>
            <p className="small muted" style={{ margin: 0 }}>
              Führt der Code zu einer Webseite statt direkt zur PDF-Datei, bitte „Im Browser öffnen“ verwenden.
            </p>
          </>
        ) : (
          <div className="explain" style={{ wordBreak: 'break-all' }}>{text}</div>
        )}
        <button className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

/** Offline-Pakete: Feuerwehr-Paket, alternative Antriebe, einzelne Hersteller, alles */
function OfflineCard({ data, pack }: { data: RescueData; pack: RescuePack | null }) {
  const [busy, setBusy] = useState<{ name: string; p: PackProgress; ctrl: AbortController } | null>(null);
  const [msg, setMsg] = useState('');
  const [estimate, setEstimate] = useState<{ usage: number; quota: number } | null>(null);
  const [makeChoice, setMakeChoice] = useState('');
  const [, setTick] = useState(0);

  useEffect(() => {
    const onChange = () => setTick(t => t + 1);
    window.addEventListener('ffs-rk-offline', onChange);
    navigator.storage?.estimate?.().then(e => setEstimate({ usage: e.usage ?? 0, quota: e.quota ?? 0 })).catch(() => {});
    return () => window.removeEventListener('ffs-rk-offline', onChange);
  }, [busy]);

  if (!pack || !pack.inApp) return null;
  if (!pack.offline) {
    return (
      <div className="banner">
        <CloudDownload /> Offline-Speicherung von Rettungskarten ist derzeit nicht freigegeben
        (ein Admin kann sie im Admin-Bereich einschalten). Ohne Netz bitte Euro Rescue mit Offline-Daten verwenden.
      </div>
    );
  }

  const title = (s: RescueSheet) => sheetTitle(data, s);
  const packs: { name: string; label: string; items: RescueSheet[] }[] = [
    {
      name: 'feuerwehr', label: 'Feuerwehr-Paket',
      items: data.sheets.filter(s =>
        (!pack.drives.length || s.drives.some(d => pack.drives.includes(d)))
        && (!pack.makes.length || pack.makes.includes(s.make))
        && (!pack.from || !s.to || s.to >= pack.from)),
    },
    { name: 'alternativ', label: 'Elektro, Hybrid, Gas, Wasserstoff', items: data.sheets.filter(s => s.drives.some(d => HAZARD_DRIVES.includes(d))) },
    { name: 'alle', label: 'Alle Rettungskarten', items: data.sheets },
  ];
  const makePacks = Object.values(offlineEntries()).flatMap(e => e.packs ?? []).filter(n => n.startsWith('make:'));
  for (const n of [...new Set(makePacks)]) {
    const id = n.slice(5);
    packs.push({ name: n, label: data.makeById.get(id)?.name ?? id, items: data.sheets.filter(s => s.make === id) });
  }

  const start = async (name: string, items: RescueSheet[]) => {
    const ctrl = new AbortController();
    setMsg('');
    setBusy({ name, p: { done: 0, total: items.length, failed: 0, bytes: 0 }, ctrl });
    const res = await downloadPack(name, items.map(s => ({ url: s.url, title: title(s) })), p => setBusy(b => (b ? { ...b, p } : b)), ctrl.signal);
    setBusy(null);
    setMsg(ctrl.signal.aborted ? 'Abgebrochen – bereits geladene Karten bleiben gespeichert.'
      : `Fertig: ${res.done - res.failed} gespeichert (${formatBytes(res.bytes)})${res.failed ? `, ${res.failed} nicht erreichbar` : ''}.`);
  };

  const total = packStats();
  return (
    <div className="card stack">
      <h3><CloudDownload /> Offline verfügbar</h3>
      <div className="small muted">
        {total.count} Rettungskarten am Gerät ({formatBytes(total.bytes)})
        {estimate?.quota ? ` · frei ca. ${formatBytes(Math.max(0, estimate.quota - estimate.usage))}` : ''}.
        Am besten im WLAN laden. Gemerkte Karten (Stern) bleiben immer gespeichert.
      </div>
      {busy && (
        <div className="stack" style={{ gap: 6 }}>
          <div className="small">{packs.find(p => p.name === busy.name)?.label ?? busy.name}: {busy.p.done} / {busy.p.total} ({formatBytes(busy.p.bytes)})</div>
          <div className="progress"><div style={{ width: `${(busy.p.done / Math.max(1, busy.p.total)) * 100}%` }} /></div>
          <button className="btn ghost small" onClick={() => busy.ctrl.abort()}>Abbrechen</button>
        </div>
      )}
      {packs.map(p => {
        const s = packStats(p.name);
        return (
          <div key={p.name} className="row" style={{ alignItems: 'center' }}>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{p.label}</div>
              <div className="small muted num">{p.items.length} Karten{s.count ? ` · ${s.count} gespeichert (${formatBytes(s.bytes)})` : ''}</div>
            </span>
            <button className="btn small secondary" disabled={!!busy || !p.items.length} onClick={() => void start(p.name, p.items)}>
              {s.count ? 'Aktualisieren' : 'Laden'}
            </button>
            {s.count > 0 && (
              <button className="icon-btn danger" disabled={!!busy} aria-label={`${p.label} entfernen`} onClick={() => void removePack(p.name)}><Trash2 /></button>
            )}
          </div>
        );
      })}
      <div className="row">
        <select className="input small grow" value={makeChoice} onChange={e => setMakeChoice(e.target.value)} aria-label="Hersteller für offline wählen">
          <option value="">Hersteller wählen …</option>
          {data.makes.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
        <button className="btn small secondary" disabled={!makeChoice || !!busy}
          onClick={() => void start(`make:${makeChoice}`, data.sheets.filter(s => s.make === makeChoice))}>
          <BatteryCharging size={16} /> Laden
        </button>
      </div>
      {msg && <div className="msg ok">{msg}</div>}
    </div>
  );
}
