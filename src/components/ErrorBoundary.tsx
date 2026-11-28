import { Component, type ReactNode } from 'react';

/**
 * Fängt Fehler eines Bereichs ab, statt die ganze App weiß werden zu lassen –
 * typisch nach einem Update, wenn ein alter Programmteil nicht mehr geladen werden kann.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="stack" style={{ padding: '24px 0' }}>
        <div className="banner orange">Dieser Bereich konnte nicht geladen werden – vermutlich gibt es eine neue Version der App.</div>
        <button className="btn" onClick={() => location.reload()}>Neu laden</button>
      </div>
    );
  }
}
