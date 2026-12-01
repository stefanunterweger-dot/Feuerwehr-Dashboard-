import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { DESIGNS, isDesignId, type DesignId } from '../../../shared/types';
import { api } from '../../lib/api';
import { applyDesign, currentDesign, resetDesignPreview } from '../../lib/design';
import { useApiError, useAuth } from '../../auth';

/** Admin: Design der App für alle wählen. Antippen = Vorschau nur auf diesem Gerät, „Für alle übernehmen“ speichert. */
export function DesignCard() {
  const toError = useApiError();
  const { me, refresh } = useAuth();
  const saved: DesignId = isDesignId(me?.design) ? me.design : currentDesign();
  const [preview, setPreview] = useState<DesignId>(saved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // Seite verlassen ohne Speichern → Vorschau beenden
  useEffect(() => () => {
    delete document.documentElement.dataset.designPreview;
    resetDesignPreview();
  }, []);

  const pick = (id: DesignId) => {
    setPreview(id);
    setMsg(null);
    if (id === savedRef.current) {
      delete document.documentElement.dataset.designPreview;
      resetDesignPreview();
    } else {
      document.documentElement.dataset.designPreview = '1';
      applyDesign(id, false);
    }
  };

  const save = async () => {
    setBusy(true);
    setMsg(null);
    try {
      await api.put('/admin/design', { design: preview });
      delete document.documentElement.dataset.designPreview;
      applyDesign(preview);
      await refresh();
      setMsg({ ok: true, text: `„${DESIGNS.find(d => d.id === preview)?.name}“ gilt jetzt für alle – die anderen Geräte wechseln beim nächsten Öffnen der App.` });
    } catch (err) {
      setMsg({ ok: false, text: toError(err) });
    } finally {
      setBusy(false);
    }
  };

  const changed = preview !== saved;
  return (
    <div className="card stack">
      <h3><Palette /> Design der App</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Gilt für alle Geräte. Antippen zeigt die Vorschau sofort – aber nur hier, bis du „Für alle übernehmen“ tippst.
        Jedes Design gibt es hell und dunkel (je nach Einstellung des Handys).
      </p>
      <div className="design-grid" role="radiogroup" aria-label="Design">
        {DESIGNS.map(d => (
          <button key={d.id} type="button" className="design-tile" data-design-scope={d.id} role="radio"
            aria-checked={preview === d.id} aria-pressed={preview === d.id} onClick={() => pick(d.id)}>
            <span className="dt-header" aria-hidden="true"><span className="dt-emblem" /><span className="dt-title">FF Sirnitz</span></span>
            <span className="dt-body" aria-hidden="true">
              <span className="dt-pagetitle">Einsatzlage</span>
              <span className="dt-card"><span className="dt-line" /><span className="dt-line short" /></span>
              <span className="dt-btn" />
            </span>
            <span className="dt-label">
              <span className="dt-name">{d.name}{saved === d.id && <> <Check size={14} aria-label="aktuell" /></>}</span>
              <span className="dt-hint" style={{ display: 'block' }}>{d.hint}</span>
            </span>
          </button>
        ))}
      </div>
      {changed && (
        <div className="btn-row">
          <button className="btn small" disabled={busy} onClick={() => void save()}>Für alle übernehmen</button>
          <button className="btn small ghost" onClick={() => pick(saved)}>Vorschau beenden</button>
        </div>
      )}
      {msg && <div className={`msg ${msg.ok ? 'ok' : 'error'}`}>{msg.text}</div>}
    </div>
  );
}
