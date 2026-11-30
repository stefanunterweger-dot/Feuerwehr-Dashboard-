import { useCallback, useEffect, useState } from 'react';
import { Bell, BellOff, LayoutGrid, LogOut, Plus, Smartphone, Trash2, X } from 'lucide-react';
import { normalizeTabOrder, type OwnDevice, type PairCode, type TabId } from '../../shared/types';
import { TabOrderEditor } from '../components/TabOrderEditor';
import { DEFAULT_TAB_ORDER, readOwnTabOrder, TAB_META, tabAllowed, writeOwnTabOrder } from '../lib/tabs';
import { disablePush, enablePush, pushState, testPush, type PushState } from '../lib/push';
import { api, errorText } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { useApiError, useAuth } from '../auth';
import { Sheet } from '../components/Sheet';
import { InstallCard } from '../components/InstallButton';

/** Initialen für den Avatar: „Max Mustermann“ → „MM“ */
const initials = (name = '') => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
};

export function AccountSheet({ onClose }: { onClose: () => void }) {
  const { me, logout } = useAuth();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    if (!confirm('Dieses Gerät wirklich abmelden? Danach musst du dich mit Vorname, Nachname und Feuerwehrpassnummer neu registrieren.')) return;
    setBusy(true);
    try {
      await logout();
    } catch (err) {
      setError('Abmelden nicht möglich: ' + errorText(err));
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose}>
      <div className="stack">
        <div className="sheet-head">
          {/* grüner Punkt: dieses Gerät ist registriert */}
          <span className="avatar device" aria-hidden="true">{initials(me?.name)}</span>
          <div className="grow">
            <div className="overline">Mein Konto</div>
            <h2>{me?.name}</h2>
            <div className="muted small">{[me?.rank, me?.role === 'admin' ? 'Administrator' : ''].filter(Boolean).join(' · ')}</div>
          </div>
        </div>
        <DevicesCard admin={me?.role === 'admin'} />
        <InstallCard />
        <PushCard />
        <OwnTabOrderCard />
        <button className="btn danger" onClick={() => void signOut()} disabled={busy}><LogOut /> Dieses Gerät abmelden</button>
        <div className="msg error">{error}</div>
        <button className="btn ghost" onClick={onClose}>Schließen</button>
      </div>
    </Sheet>
  );
}

/** Eigene Geräte; Administratoren können weitere Geräte per Kopplungscode hinzufügen (bis zu 5) */
function DevicesCard({ admin }: { admin: boolean }) {
  const toError = useApiError();
  const [list, setList] = useState<{ max: number; devices: OwnDevice[] } | null>(null);
  const [pair, setPair] = useState<PairCode | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => api.get<{ max: number; devices: OwnDevice[] }>('/account/devices').then(setList), []);
  useEffect(() => { load().catch(() => {}); }, [load]);

  const start = async () => {
    setMsg(null);
    try {
      setPair(await api.post<PairCode>('/account/pair'));
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const remove = async (d: OwnDevice) => {
    if (!confirm(`„${d.label}“ abmelden? Dieses Gerät muss danach neu gekoppelt werden.`)) return;
    try {
      await api.del(`/account/devices/${d.id}`);
      await load();
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    }
  };
  const paired = useCallback(() => {
    setPair(null);
    setMsg({ ok: true, text: 'Neues Gerät ist verbunden.' });
  }, []);

  const devices = list?.devices ?? [];
  const multi = admin || devices.length > 1;
  return (
    <div className="card inset stack" style={{ gap: 8 }}>
      <h3><Smartphone /> {multi ? 'Meine Geräte' : 'Dieses Gerät'}</h3>
      {multi ? (
        <div className="list" style={{ boxShadow: 'none' }}>
          {devices.map(d => (
            <div key={d.id} className="list-item" style={{ cursor: 'default' }}>
              <span className="grow" style={{ flex: 1 }}>
                <div className="title">{d.label || 'Gerät'}{d.current && <> <span className="badge grey">dieses Gerät</span></>}</div>
                <div className="sub">zuletzt aktiv {formatDateTime(d.lastSeen)}</div>
              </span>
              {!d.current && (
                <button className="icon-btn danger" aria-label={`${d.label} abmelden`} onClick={() => void remove(d)}><Trash2 size={18} /></button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="device-status"><i className="dot device" aria-hidden="true" /> Registriert{devices[0]?.label ? ` · ${devices[0].label}` : ''}</div>
      )}
      {admin ? (
        pair ? <PairPanel pair={pair} known={devices.length} reload={load} onPaired={paired} onClose={() => setPair(null)} />
          : (
            <>
              <button className="btn secondary" disabled={!list || devices.length >= list.max} onClick={() => void start()}>
                <Plus /> Weiteres Gerät hinzufügen
              </button>
              <div className="small muted">
                Als Administrator kannst du bis zu {list?.max ?? 5} Geräte nutzen (z. B. Handy und PC). Das neue Gerät wird hier
                mit einem Kopplungscode freigeschaltet.
              </div>
            </>
          )
      ) : (
        <div className="small muted">
          Bleibt angemeldet. Neues Handy? Dort einfach mit Vorname, Nachname und Feuerwehrpassnummer
          registrieren – vorher hier abmelden oder einen Admin bitten, das alte Gerät zu entfernen.
        </div>
      )}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}

/** QR-Code + Code zum Abtippen; schaut alle paar Sekunden, ob das neue Gerät schon verbunden ist */
function PairPanel({ pair, known, reload, onPaired, onClose }: {
  pair: PairCode; known: number; reload: () => Promise<unknown>; onPaired: () => void; onClose: () => void;
}) {
  const [qr, setQr] = useState('');
  const [left, setLeft] = useState(() => pair.expiresAt - Date.now());

  useEffect(() => {
    let alive = true;
    import('qrcode')
      .then(m => m.default.toDataURL(pair.url, { margin: 1, width: 240, errorCorrectionLevel: 'M' }))
      .then(url => alive && setQr(url))
      .catch(() => {});
    return () => { alive = false; };
  }, [pair.url]);

  useEffect(() => {
    const tick = setInterval(() => setLeft(pair.expiresAt - Date.now()), 1000);
    const poll = setInterval(() => {
      void api.get<{ devices: OwnDevice[] }>('/account/devices').then(r => {
        if (r.devices.length > known) {
          void reload();
          onPaired();
        }
      }).catch(() => {});
    }, 4000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [pair.expiresAt, known, reload, onPaired]);

  const expired = left <= 0;
  const mm = Math.max(0, Math.floor(left / 60000));
  const ss = String(Math.max(0, Math.floor((left % 60000) / 1000))).padStart(2, '0');
  return (
    <div className="pair-panel stack" style={{ gap: 10 }}>
      {expired ? (
        <div className="banner orange">Der Code ist abgelaufen. Bitte einen neuen erzeugen.</div>
      ) : (
        <>
          {qr && <img className="pair-qr" src={qr} width={200} height={200} alt="QR-Code zum Koppeln" />}
          <div className="pair-code-big num" aria-label={`Kopplungscode ${pair.code.split('').join(' ')}`}>
            {pair.code.slice(0, 4)}-{pair.code.slice(4)}
          </div>
          <div className="small muted center">gültig noch {mm}:{ss} Minuten · nur einmal verwendbar</div>
          <ol className="steps small">
            <li>Am neuen Gerät die Kamera auf den QR-Code richten und den Link öffnen – oder die App öffnen und
              „Administrator: weiteres Gerät mit Kopplungscode verbinden“ wählen und den Code eintippen.</li>
            <li>iPhone: die App zuerst über Safari zum Home-Bildschirm hinzufügen und <b>dort</b> den Code eintippen.</li>
          </ol>
        </>
      )}
      <button className="btn ghost small" onClick={onClose}><X /> {expired ? 'Schließen' : 'Abbrechen'}</button>
    </div>
  );
}

const PUSH_TEXT: Record<PushState, string> = {
  on: 'Eingeschaltet – du bekommst Termin-Erinnerungen und Termin-Infos für deine Gruppen.',
  off: 'Ausgeschaltet.',
  denied: 'Im Handy blockiert. Bitte in den Einstellungen des Handys Benachrichtigungen für die App erlauben.',
  'ios-install': 'Am iPhone gehen Benachrichtigungen nur in der App am Home-Bildschirm (Teilen → Zum Home-Bildschirm, ab iOS 16.4).',
  unsupported: 'Dieses Gerät oder dieser Browser unterstützt keine Benachrichtigungen.',
};

/** Benachrichtigungen ein-/ausschalten, Probe senden */
function PushCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    pushState().then(setState).catch(() => setState('unsupported'));
  }, []);

  const run = async (action: () => Promise<PushState | unknown>, ok?: string) => {
    setBusy(true);
    setMsg('');
    try {
      const r = await action();
      if (typeof r === 'string') setState(r as PushState);
      if (ok) setMsg(ok);
    } catch (err) {
      setMsg(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  if (!state) return null;
  return (
    <div className="card inset stack" style={{ gap: 8 }}>
      <h3>{state === 'on' ? <Bell /> : <BellOff />} Benachrichtigungen</h3>
      <div className="small muted">{PUSH_TEXT[state]}</div>
      {state === 'off' && <button className="btn" disabled={busy} onClick={() => void run(enablePush)}><Bell /> Einschalten</button>}
      {state === 'on' && (
        <div className="btn-row">
          <button className="btn secondary small" disabled={busy} onClick={() => void run(testPush, 'Probe gesendet – kommt in wenigen Sekunden.')}>Probe senden</button>
          <button className="btn ghost small" disabled={busy} onClick={() => void run(disablePush)}>Ausschalten</button>
        </div>
      )}
      {msg && <div className="msg">{msg}</div>}
    </div>
  );
}

/** Eigene Reihenfolge der Reiter – nur auf diesem Gerät */
function OwnTabOrderCard() {
  const { me } = useAuth();
  const base = me?.tabOrder ? normalizeTabOrder(me.tabOrder) : DEFAULT_TAB_ORDER;
  const [own, setOwn] = useState<TabId[] | null>(readOwnTabOrder);
  const [open, setOpen] = useState(false);
  const hidden = (Object.keys(TAB_META) as TabId[]).filter(id => !tabAllowed(TAB_META[id], me));
  const change = (next: TabId[] | null) => {
    setOwn(next);
    writeOwnTabOrder(next);
  };
  return (
    <div className="card stack">
      <h3><LayoutGrid /> Reihenfolge der Reiter</h3>
      {!open ? (
        <>
          <p className="small muted" style={{ margin: 0 }}>
            {own ? 'Auf diesem Gerät gilt deine eigene Reihenfolge.' : 'Es gilt die Reihenfolge, die die Administratoren für alle festgelegt haben.'}
          </p>
          <div className="btn-row">
            <button className="btn small secondary" onClick={() => setOpen(true)}>Ändern</button>
            {own && <button className="btn small ghost" onClick={() => change(null)}>Wie für alle</button>}
          </div>
        </>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>Die ersten vier stehen in der Leiste unten. Gilt nur auf diesem Gerät und sofort.</p>
          <TabOrderEditor value={own ?? base} onChange={change} hidden={hidden} />
          <div className="btn-row">
            <button className="btn small" onClick={() => setOpen(false)}>Fertig</button>
            {own && <button className="btn small ghost" onClick={() => change(null)}>Wie für alle</button>}
          </div>
        </>
      )}
    </div>
  );
}
