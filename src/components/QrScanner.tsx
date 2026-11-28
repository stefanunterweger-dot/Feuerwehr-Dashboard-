import { useEffect, useRef, useState } from 'react';

/**
 * QR-Code mit der Handykamera lesen (läuft komplett im Gerät, nichts wird hochgeladen).
 * Nutzt BarcodeDetector, wo vorhanden, sonst die Bibliothek jsQR (wird erst hier nachgeladen).
 */
export function QrScanner({ onResult, onCancel }: { onResult: (text: string) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      } catch {
        setError('Kamera nicht verfügbar. Bitte den Zugriff auf die Kamera erlauben – oder den Code unten abtippen.');
        return;
      }
      if (stopped || !video.current) {
        stream.getTracks().forEach(t => t.stop()); // Abbruch während des Kamerastarts: Kamera sofort wieder aus
        return;
      }
      video.current.srcObject = stream;
      await video.current.play().catch(() => {});

      type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
      const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Detector }).BarcodeDetector;
      const detector = BD ? new BD({ formats: ['qr_code'] }) : null;
      const jsQR = detector ? null : (await import('jsqr')).default;

      const tick = async () => {
        if (stopped) return;
        const v = video.current;
        if (v && v.readyState >= 2 && v.videoWidth) {
          try {
            if (detector) {
              const codes = await detector.detect(v);
              if (codes[0]?.rawValue) return onResult(codes[0].rawValue);
            } else if (jsQR && ctx) {
              const scale = Math.min(1, 640 / v.videoWidth);
              canvas.width = Math.round(v.videoWidth * scale);
              canvas.height = Math.round(v.videoHeight * scale);
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
              if (code?.data) return onResult(code.data);
            }
          } catch {
            /* nächstes Bild versuchen */
          }
        }
        frame = requestAnimationFrame(() => void tick());
      };
      void tick();
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach(t => t.stop());
    };
  }, [onResult]);

  return (
    <div className="stack">
      {error ? (
        <div className="banner orange">{error}</div>
      ) : (
        <div className="scanner">
          <video ref={video} playsInline muted />
          <div className="scanner-frame" />
        </div>
      )}
      <button type="button" className="btn ghost" onClick={onCancel}>Abbrechen</button>
    </div>
  );
}
