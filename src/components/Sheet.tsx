import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Von unten einfahrendes Fenster (Details, Bearbeiten).
 * Wird direkt in <body> gezeichnet (Portal), nicht im scrollbaren Inhaltsbereich: Safari am iPhone legt sonst
 * Kopfzeile und Reiterleiste über das Fenster – bei langen Fenstern verschwand so der untere Teil mit „Schließen“.
 */
export function Sheet({ onClose, children }: { onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return createPortal(
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <div className="grip" />
        {children}
      </div>
    </div>,
    document.body,
  );
}
