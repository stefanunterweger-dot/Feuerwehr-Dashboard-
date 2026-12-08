import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Info, MapPin, Navigation, ShieldCheck, Siren, Users } from 'lucide-react';
import type { Alarm, AlarmResponder, EinsatzStatus } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { openNavigation, type Place } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';
import { loadGefahrgut, type AdrItem } from '../gefahrstoff/data';

const REFRESH_MS = 30_000;
const CURRENT_MS = 6 * 3_600_000; // Alarme der letzten 6 Stunden gelten als "aktuell"

/** Kärntner Alarmstufen am Anfang des Alarmtexts: B1–B4 (Brand), T1–T3 (Technik), S1–S3 (Schadstoff) */
const LEVEL = /^([BTS][1-4])\b[\s:–-]*/;
const fmtTime = new Intl.DateTimeFormat('de-AT', { timeStyle: 'short' });

/** Kurz, damit es im Kopfband auch bei 360 px neben der Uhrzeit Platz hat */
const ago = (ms: number) => {
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min`;
  return `vor ${Math.round(min / 60)} Std`;
};

/**
 * Gefahrgut im Alarmtext: ausdrücklich genannte UN-Nummern ("UN 1203", "UN1203") und Warntafeln
 * ("33/1203", "X423 / 1428"). Eine Warntafel allein zählt erst, wenn die Gefahrgut-Daten die
 * Kombination kennen – sonst könnte z. B. "15/2026" als Tafel gelesen werden.
 */
function hazmatIn(text: string) {
  const found: { un: string; hin: string; at: number; plateOnly: boolean }[] = [];
  for (const m of text.matchAll(/\b(X?[2-9]\d{1,2})\s*\/\s*(\d{4})\b/gi)) {
    found.push({ un: m[2], hin: m[1].toUpperCase(), at: m.index ?? 0, plateOnly: true });
  }
  for (const m of text.matchAll(/\bUN[\s-]?(\d{4})\b/gi)) {
    const plate = found.find(f => f.un === m[1]);
    if (plate) plate.plateOnly = false;
    else found.push({ un: m[1], hin: '', at: m.index ?? 0, plateOnly: false });
  }
  return found.sort((a, b) => a.at - b.at).filter((f, i, all) => all.findIndex(g => g.un === f.un) === i);
}

const targetOf = (a: Alarm): Place | string | null => {
  if (!a.location) return null;
  if (a.location.lat !== null && a.location.lng !== null) {
    return { lat: a.location.lat, lng: a.location.lng, label: a.location.address || 'Einsatzort' };
  }
  return a.location.address || null;
};

/**
 * Aktueller Einsatz aus BlaulichtSMS: Alarmtext, Einsatzort, Rückmeldungen.
 * Alarmiert wird weiterhin über BlaulichtSMS – hier nur die Übersicht.
 * onActiveChange: meldet der Live-Seite, ob gerade ein Einsatz läuft (dann tritt das Navi-Formular zurück).
 * mapBelow: darunter steht die Einsatzkarte von Feuerwehr Einsatz Info (LAWZ) – Einsätze, die ohne BlaulichtSMS-Alarm
 * eingetragen werden (z. B. ein Wassertransport), stehen nur dort. Deshalb heißt es hier „Kein aktueller Alarm“.
 */
export function EinsatzCard({ navigateTo, onActiveChange, mapBelow }: {
  navigateTo: (p: Place) => void; onActiveChange?: (active: boolean) => void; mapBelow?: boolean;
}) {
  const toError = useApiError();
  const { me } = useAuth();
  const [status, setStatus] = useState<EinsatzStatus | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    getCached<EinsatzStatus>('/einsatz')
      .then(r => { setStatus(r.data); setError(r.offline ? 'Offline – letzter bekannter Stand' : ''); })
      .catch(err => setError(toError(err)));
  }, [toError]);

  useEffect(() => {
    load();
    // nur im Vordergrund nachladen (im Hintergrund unnötig; zählt sonst auch für „zuletzt aktiv“ in der Administration)
    const t = setInterval(() => document.visibilityState === 'visible' && load(), REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  const latest = status?.configured ? status.alarms[0] : undefined;
  const active = !!latest && Date.now() - latest.date <= CURRENT_MS;
  useEffect(() => { onActiveChange?.(active); }, [active, onActiveChange]);

  if (!status && !error) return null;
  if (status && !status.configured) {
    return me?.role === 'admin' ? (
      <div className="banner blue"><Info /> BlaulichtSMS ist noch nicht verbunden – siehe Anleitung „BlaulichtSMS verbinden“.</div>
    ) : null;
  }
  if (!status) return <div className="banner orange">{error}</div>;

  if (!latest || !active) {
    return (
      <div className="card calm">
        <span className="calm-icon"><ShieldCheck /></span>
        <div className="grow" style={{ flex: 1, minWidth: 0 }}>
          <div className="calm-title">Kein aktueller Alarm</div>
          {latest && (
            <div className="calm-sub">Letzter BlaulichtSMS-Alarm: <b className="num">{formatDateTime(latest.date)}</b> – {latest.text.split('\n')[0]}</div>
          )}
          {mapBelow && (
            <div className="calm-sub calm-note">
              <Info aria-hidden="true" />
              <span>Einsätze, die ohne BlaulichtSMS-Alarm eingetragen werden (z. B. von der LAWZ), stehen nur in der Einsatzkarte unten.</span>
            </div>
          )}
          {error && <div className="calm-sub">{error}</div>}
        </div>
      </div>
    );
  }
  return <AlarmView alarm={latest} open={open} setOpen={setOpen} error={error} navigateTo={navigateTo} />;
}

function AlarmView({ alarm, open, setOpen, error, navigateTo }: {
  alarm: Alarm; open: boolean; setOpen: (v: boolean) => void; error: string; navigateTo: (p: Place) => void;
}) {
  const target = targetOf(alarm);
  const mentioned = useMemo(() => hazmatIn(alarm.text), [alarm.text]);
  const coming = alarm.responders.filter(r => r.participation === 'yes');
  const notComing = alarm.responders.filter(r => r.participation === 'no');
  const pending = alarm.responders.filter(r => r.participation === 'pending');
  const alerted = Math.max(alarm.alertedCount || 0, alarm.responders.length);

  const [first, ...rest] = alarm.text.trim().split('\n');
  const level = first.match(LEVEL);
  const title = (level ? first.slice(level[0].length) : first).trim() || first;
  const text = rest.join('\n').trim();

  // Gefahrgut-Daten für die UN-Nummern im Alarmtext (liegen in der App, danach auch offline)
  const [adr, setAdr] = useState<AdrItem[] | null>(null);
  useEffect(() => {
    if (!mentioned.length) return;
    let alive = true;
    loadGefahrgut().then(d => alive && setAdr(d.adr.items)).catch(() => {});
    return () => { alive = false; };
  }, [mentioned.length]);

  const hazmat = mentioned.flatMap(({ un, hin: fromText, plateOnly }) => {
    const items = adr?.filter(i => i.un === un) ?? [];
    const matching = fromText ? items.filter(i => i.hin.toUpperCase() === fromText) : items;
    if (plateOnly && !matching.length) return [];
    const pick = matching.length ? matching : items;
    const hins = [...new Set(pick.map(i => i.hin).filter(Boolean))];
    const hin = fromText || (hins.length === 1 ? hins[0] : '');
    const it = pick[0];
    // Geschützte Leerzeichen: „Klasse 3“ und „ERICard 3-11“ nicht über zwei Zeilen trennen
    const info = it ? [it.name, `Klasse\u00a0${it.hazardClass}`, it.eric ? `ERICard\u00a0${it.eric}` : ''].filter(Boolean).join(' · ') : '';
    return [{ un, hin, info }];
  });

  // Wie viele mit welcher Funktion kommen (z. B. 3× AS, 1× MA)
  const byFunction = useMemo(() => {
    const map = new Map<string, { count: number; name: string; bg: string | null }>();
    for (const r of alarm.responders) {
      if (r.participation !== 'yes') continue;
      for (const f of r.functions) {
        const e = map.get(f.short) ?? { count: 0, name: f.name, bg: f.bg };
        e.count++;
        map.set(f.short, e);
      }
    }
    return [...map.entries()];
  }, [alarm.responders]);

  return (
    <article className="card alarm" aria-label="Aktueller Einsatz">
      <div className="alarm-band">
        <span className="alarm-beacon" aria-hidden="true"><Siren /></span>
        <span className="alarm-label">Einsatz</span>
        <span className="alarm-time" title={formatDateTime(alarm.date)}>{fmtTime.format(alarm.date)}</span>
        <span className="alarm-ago">{ago(alarm.date)}</span>
      </div>
      <div className="alarm-body">
        <div className="alarm-head">
          {level && <span className="alarm-level" aria-label={`Alarmstufe ${level[1]}`}>{level[1]}</span>}
          <h3 className="alarm-title">{title}</h3>
        </div>
        {text && <div className="alarm-text">{text.replace(/\bUN ?(?=\d{4}\b)/g, 'UN\u00a0')}</div>}

        {(alarm.groups.length > 0 || alarm.location?.address) && (
          <dl className="alarm-facts">
            {alarm.groups.length > 0 && <><dt>Alarmiert</dt><dd>{alarm.groups.join(', ')}</dd></>}
            {alarm.location?.address && <><dt>Einsatzort</dt><dd>{alarm.location.address}</dd></>}
          </dl>
        )}

        {target && (
          <div className="btn-row">
            <button className="btn white" onClick={() => openNavigation(target)}><Navigation /> Navigation</button>
            {typeof target !== 'string' && (
              <button className="btn on-red" onClick={() => navigateTo(target)}><MapPin /> In der App</button>
            )}
          </div>
        )}

        {hazmat.map(({ un, hin, info }) => (
          <a key={un} className="alarm-hazmat" href={`#gefahrstoff?un=${un}${hin ? `&hin=${hin}` : ''}`}>
            <span className="plate mini" aria-label={`Warntafel: Gefahrnummer ${hin || 'unbekannt'}, UN ${un}`}>
              <span>{hin || '–'}</span><span>{un}</span>
            </span>
            <span className="grow" style={{ flex: 1, minWidth: 0 }}>
              <b>Gefahrgut UN&nbsp;{un} anzeigen</b>
              {info && <small>{info}</small>}
            </span>
            <ChevronRight aria-hidden="true" />
          </a>
        ))}

        {alarm.needsAcknowledgement && (
          <div className="responses">
            <div className="responses-head"><span>Rückmeldungen</span><span>{alerted} alarmiert</span></div>
            <div className="response-counts">
              <div className="yes"><b>{coming.length}</b><span>kommen</span></div>
              <div className="no"><b>{notComing.length}</b><span>nicht</span></div>
              <div className="open"><b>{pending.length}</b><span>offen</span></div>
            </div>
            {alarm.responders.length > 0 && (
              <div className="response-bar" aria-hidden="true">
                {coming.length > 0 && <i className="yes" style={{ flex: coming.length }} />}
                {notComing.length > 0 && <i className="no" style={{ flex: notComing.length }} />}
                {pending.length > 0 && <i className="open" style={{ flex: pending.length }} />}
              </div>
            )}
            {byFunction.length > 0 && (
              <div className="chips" aria-label="Kommende nach Funktion">
                {byFunction.map(([short, f]) => (
                  <span key={short} className="fn-chip" title={f.name} style={f.bg ? ({ '--fn': f.bg } as CSSProperties) : undefined}>
                    <b>{f.count}×</b> {short}
                  </span>
                ))}
              </div>
            )}
            {alarm.responders.length > 0 && (
              <button className="disclosure" aria-expanded={open} onClick={() => setOpen(!open)}>
                <Users aria-hidden="true" /> Wer kommt?
                <span className="count">{alarm.responders.length} {alarm.responders.length === 1 ? 'Person' : 'Personen'}</span>
                {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
              </button>
            )}
            {open && (
              <div className="responder-list">
                {[...coming, ...pending, ...notComing].map((r, i) => <ResponderRow key={i} r={r} />)}
              </div>
            )}
          </div>
        )}
        {error && <div className="alarm-source">{error}</div>}
        <div className="alarm-source">Quelle: BlaulichtSMS. Rückmelden bitte wie gewohnt in der BlaulichtSMS-App.</div>
      </div>
    </article>
  );
}

function ResponderRow({ r }: { r: AlarmResponder }) {
  const label = r.participation === 'yes' ? 'kommt' : r.participation === 'no' ? 'kommt nicht' : 'offen';
  return (
    <div className={`responder ${r.participation}`}>
      <span className="grow" style={{ flex: 1, minWidth: 0 }}>
        <span className="responder-name">{r.name}</span>
        {r.functions.length > 0 && <span className="responder-fn"> · {r.functions.map(f => f.short).join(', ')}</span>}
        {r.message && <span className="responder-msg">„{r.message}“</span>}
      </span>
      <span className="responder-state">{label}</span>
    </div>
  );
}
