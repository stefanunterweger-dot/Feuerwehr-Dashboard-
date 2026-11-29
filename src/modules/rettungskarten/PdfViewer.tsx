import { useCallback, useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { ArrowLeft, Minus, Plus, RotateCw, Star } from 'lucide-react';

/**
 * Zeigt ein PDF direkt in der App an (pdf.js) – gleich auf iPhone und Android, ohne Download.
 * Zoomen mit zwei Fingern oder +/−, Drehen für Querformat-Karten am hochgehaltenen Handy.
 */

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;
function loadPdfjs() {
  pdfjsPromise ??= Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]).then(([pdfjs, worker]) => {
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    return pdfjs;
  });
  return pdfjsPromise;
}

const MAX_CANVAS_PIXELS = 12_000_000; // iPhones verweigern sehr große Zeichenflächen (≈16 Mio. Pixel)

export function PdfViewer({ title, subtitle, data, fromDevice = false, pinned = false, canPin = false, onTogglePin, onClose, inline = false }: {
  title: string;
  /** Zeile unter dem Titel (sonst Herkunft der Rettungskarte) */
  subtitle?: string;
  data: ArrayBuffer;
  fromDevice?: boolean;
  pinned?: boolean;
  canPin?: boolean;
  onTogglePin?: () => void;
  onClose?: () => void;
  /** im Reiter eingebettet statt bildschirmfüllend */
  inline?: boolean;
}) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState('');
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [width, setWidth] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const [gesture, setGesture] = useState(1);

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    loadPdfjs()
      .then(pdfjs => {
        if (cancelled) return null;
        const t = pdfjs.getDocument({
          data: new Uint8Array(data.slice(0)),
          standardFontDataUrl: '/pdfjs/standard_fonts/',
          cMapUrl: '/pdfjs/cmaps/',
          cMapPacked: true,
          wasmUrl: '/pdfjs/wasm/',
          useWasm: false, // WebAssembly bräuchte eine gelockerte Sicherheitsrichtlinie – die JS-Ersatzteile genügen
          enableXfa: false,
        });
        task = t;
        return t.promise;
      })
      .then(d => { if (d && !cancelled) setDoc(d); })
      .catch(() => !cancelled && setError('Die Rettungskarte konnte nicht angezeigt werden.'));
    return () => {
      cancelled = true;
      void task?.destroy();
    };
  }, [data]);

  // verfügbare Breite messen (auch nach Drehen des Handys)
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const changeZoom = useCallback((z: number) => setZoom(Math.min(5, Math.max(1, Math.round(z * 100) / 100))), []);

  // Zwei-Finger-Zoom: während der Geste nur vergrößern (schnell), danach scharf neu zeichnen
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const start = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch.current = { dist: dist(e.touches), zoom };
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch.current) return;
      e.preventDefault();
      const target = Math.min(5, Math.max(1, pinch.current.zoom * (dist(e.touches) / pinch.current.dist)));
      setGesture(target / zoom);
    };
    const end = () => {
      if (!pinch.current) return;
      const factor = gestureRef.current;
      pinch.current = null;
      setGesture(1);
      changeZoom(zoom * factor);
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [zoom, changeZoom]);
  const gestureRef = useRef(1);
  gestureRef.current = gesture;

  return (
    <div className={`pdf-viewer${inline ? ' inline' : ''}`} {...(inline ? {} : { role: 'dialog', 'aria-modal': true })} aria-label={title}>
      <div className="pdf-bar">
        {onClose && <button className="icon-btn" onClick={onClose} aria-label="Zurück"><ArrowLeft /></button>}
        <div className="pdf-title">
          {/* eingebettet steht der Titel schon als Seitentitel darüber – hier nur der Stand */}
          {!inline && <div className="t">{title}</div>}
          <div className="s">{subtitle ?? (fromDevice ? 'Offline vom Gerät' : 'Offizielle Rettungskarte des Herstellers')}</div>
        </div>
        {canPin && (
          <button className={`icon-btn ${pinned ? 'active' : ''}`} onClick={onTogglePin}
            aria-pressed={pinned} aria-label={pinned ? 'Offline-Speicherung aufheben' : 'Offline verfügbar machen'}>
            <Star fill={pinned ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>
      <div className="pdf-scroll" ref={scroller}>
        {error ? <div className="empty" style={inline ? undefined : { color: '#fff' }}>{error}</div>
          : !doc ? <div className="empty" style={inline ? undefined : { color: '#fff' }}>{inline ? 'Wird geladen …' : 'Rettungskarte wird geladen …'}</div>
            : (
              <div ref={pages} className="pdf-pages" style={{ transform: gesture !== 1 ? `scale(${gesture})` : undefined }}>
                {Array.from({ length: doc.numPages }, (_, i) => (
                  <PdfPage key={i} doc={doc} index={i + 1} width={Math.max(0, width - 16) * zoom} rotation={rotation} />
                ))}
              </div>
            )}
      </div>
      <div className="pdf-tools">
        <button className="icon-btn" onClick={() => changeZoom(zoom / 1.5)} disabled={zoom <= 1} aria-label="Verkleinern"><Minus /></button>
        <button className="btn ghost small" onClick={() => changeZoom(1)}>{Math.round(zoom * 100)} %</button>
        <button className="icon-btn" onClick={() => changeZoom(zoom * 1.5)} disabled={zoom >= 5} aria-label="Vergrößern"><Plus /></button>
        <button className="icon-btn" onClick={() => setRotation(r => (r + 90) % 360)} aria-label="Drehen"><RotateCw /></button>
      </div>
    </div>
  );
}

function PdfPage({ doc, index, width, rotation }: { doc: PDFDocumentProxy; index: number; width: number; rotation: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    if (!width) return;
    let task: { cancel: () => void; promise: Promise<void> } | null = null;
    let cancelled = false;
    void doc.getPage(index).then(page => {
      if (cancelled || !canvas.current) return;
      const base = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
      const cssScale = width / base.width;
      let pixelRatio = Math.min(window.devicePixelRatio || 1, 3);
      const area = base.width * base.height * cssScale * cssScale * pixelRatio * pixelRatio;
      if (area > MAX_CANVAS_PIXELS) pixelRatio *= Math.sqrt(MAX_CANVAS_PIXELS / area);
      const viewport = page.getViewport({ scale: cssScale * pixelRatio, rotation: (page.rotate + rotation) % 360 });
      const c = canvas.current;
      c.width = Math.floor(viewport.width);
      c.height = Math.floor(viewport.height);
      setSize({ w: viewport.width / pixelRatio, h: viewport.height / pixelRatio });
      task = page.render({ canvas: c, viewport, background: '#ffffff' });
      task.promise.catch(() => {});
    });
    return () => {
      cancelled = true;
      task?.cancel();
    };
  }, [doc, index, width, rotation]);

  return (
    <canvas ref={canvas} className="pdf-page" aria-label={`Seite ${index}`}
      style={size ? { width: size.w, height: size.h } : { width, height: width * 0.7 }} />
  );
}
