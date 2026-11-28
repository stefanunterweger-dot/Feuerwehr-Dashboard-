import { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, Navigation, Siren, TriangleAlert } from 'lucide-react';
import type { Alarm, AlarmResponder, EinsatzStatus } from '../../../shared/types';
import { getCached } from '../../lib/api';
import { formatDateTime } from '../../lib/format';
import { openNavigation, type Place } from '../../lib/geo';
import { useApiError, useAuth } from '../../auth';

const REFRESH_MS = 30_000;
const CURRENT_MS = 6 * 3_600_000; // Alarme der letzten 6 Stunden gelten als "aktuell"

const ago = (ms: number) => {
  const min = Math.round((Date.now() - ms) / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min`;
  const h = Math.floor(min / 60);
  return h < 24 ? `vor ${h} Std ${min % 60} Min` : formatDateTime(ms);
};

/** UN-Nummern im Alarmtext erkennen, z. B. "UN 1203" oder "UN1203" */
const unNumbers = (text: string) => [...new Set([...text.matchAll(/\bUN[\s-]?(\d{4})\b/gi)].map(m => m[1]))];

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
 */
export function EinsatzCard({ navigateTo }: { navigateTo: (p: Place) => void }) {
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
    const t = setInterval(load, REFRESH_MS);
    const onVisible = () => document.visibilityState === 'visible' && load();
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  if (!status && !error) return null;
  if (status && !status.configured) {
    return me?.role === 'admin' ? (
      <div className="small muted">BlaulichtSMS ist noch nicht verbunden – siehe Anleitung „BlaulichtSMS verbinden“.</div>
    ) : null;
  }
  if (!status) return <div className="banner orange">{error}</div>;

  const latest = status.alarms[0];
  if (!latest || Date.now() - latest.date > CURRENT_MS) {
    return (
      <div className="card row">
        <Siren size={20} className="muted" />
        <div className="grow small">
          <b>Kein aktueller Einsatz</b>
          {latest && <div className="muted">Letzter Alarm: {formatDateTime(latest.date)} – {latest.text.split('\n')[0]}</div>}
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
  const uns = unNumbers(alarm.text);
  const coming = alarm.responders.filter(r => r.participation === 'yes');
  const notComing = alarm.responders.filter(r => r.participation === 'no');
  const pending = alarm.responders.filter(r => r.participation === 'pending');

  // Wie viele mit welcher Funktion kommen (z. B. 3× AS, 1× MA)
  const byFunction = useMemo(() => {
    const map = new Map<string, { count: number; name: string; bg: string | null; fg: string | null }>();
    for (const r of coming) for (const f of r.functions) {
      const e = map.get(f.short) ?? { count: 0, name: f.name, bg: f.bg, fg: f.fg };
      e.count++;
      map.set(f.short, e);
    }
    return [...map.entries()];
  }, [coming]);

  return (
    <div className="card alarm stack">
      <div className="row">
        <Siren size={22} />
        <div className="grow">
          <div className="display" style={{ fontSize: 22, lineHeight: 1 }}>Einsatz</div>
          <div className="small">{ago(alarm.date)} · {formatDateTime(alarm.date)}</div>
        </div>
      </div>
      <div className="alarm-text">{alarm.text}</div>
      {alarm.groups.length > 0 && <div className="small" style={{ opacity: 0.9 }}>Alarmiert: {alarm.groups.join(', ')}</div>}

      {target && (
        <>
          {alarm.location?.address && <div className="row small"><MapPin size={16} /> {alarm.location.address}</div>}
          <div className="btn-row">
            <button className="btn white" onClick={() => openNavigation(target)}><Navigation /> Navigation</button>
            {typeof target !== 'string' && (
              <button className="btn on-red" onClick={() => navigateTo(target)}><MapPin /> In der App</button>
            )}
          </div>
        </>
      )}

      {uns.map(un => (
        <a key={un} className="btn on-red" href={`#gefahrstoff?un=${un}`}><TriangleAlert /> Gefahrgut UN {un} anzeigen</a>
      ))}

      {alarm.needsAcknowledgement && (
        <div className="responses">
          <div className="response-counts">
            <span><b>{coming.length}</b> kommen</span>
            <span><b>{notComing.length}</b> nicht</span>
            <span><b>{pending.length}</b> offen</span>
          </div>
          {byFunction.length > 0 && (
            <div className="chips">
              {byFunction.map(([short, f]) => (
                <span key={short} className="badge" title={f.name}
                  style={f.bg ? { background: f.bg, color: f.fg ?? '#fff' } : undefined}>{f.count}× {short}</span>
              ))}
            </div>
          )}
          <button className="btn on-red small" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(!open)}>
            {open ? <ChevronUp /> : <ChevronDown />} {open ? 'Weniger' : 'Wer kommt?'}
          </button>
          {open && (
            <div className="responder-list">
              {[...coming, ...pending, ...notComing].map((r, i) => <ResponderRow key={i} r={r} />)}
            </div>
          )}
        </div>
      )}
      {error && <div className="small" style={{ opacity: 0.9 }}>{error}</div>}
      <div className="small" style={{ opacity: 0.8 }}>Quelle: BlaulichtSMS. Rückmelden bitte wie gewohnt in der BlaulichtSMS-App.</div>
    </div>
  );
}

function ResponderRow({ r }: { r: AlarmResponder }) {
  const label = r.participation === 'yes' ? 'kommt' : r.participation === 'no' ? 'kommt nicht' : 'offen';
  return (
    <div className={`responder ${r.participation}`}>
      <span className="grow">
        {r.name}
        {r.functions.length > 0 && <span className="small" style={{ opacity: 0.85 }}> · {r.functions.map(f => f.short).join(', ')}</span>}
        {r.message && <div className="small" style={{ opacity: 0.85 }}>„{r.message}“</div>}
      </span>
      <span className="small" style={{ fontWeight: 700 }}>{label}</span>
    </div>
  );
}
