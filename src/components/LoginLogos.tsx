import wappen from '../assets/wappen.svg';
import feuerwehr from '../assets/logo-feuerwehr.svg';

/**
 * Wappen der Gemeinde Albeck und Flamme der Feuerwehr Kärnten – immer auf heller Plakette
 * (die rote Flamme verschwindet auf Rot, die schwarze Wappenhälfte auf Dunkel). Reihenfolge: Wappen, Flamme.
 */

/** Große Plakette für Anmeldung, Einrichtung und Ladebildschirm */
export function LoginLogos() {
  return (
    <div className="login-logos" role="img" aria-label="Wappen der Gemeinde Albeck und Logo der Feuerwehr">
      <img src={wappen} alt="" width={76} height={86} />
      <span className="sep" aria-hidden="true" />
      <img src={feuerwehr} alt="" width={46} height={86} />
    </div>
  );
}

/** Rote Fläche oben auf Anmeldung und Einrichtung: Plakette, „Freiwillige Feuerwehr Sirnitz“, Reflexstreifen (CSS) */
export function LoginHero() {
  return (
    <header className="login-hero">
      <LoginLogos />
      <div className="login-kicker">Freiwillige Feuerwehr</div>
      <h1>Sirnitz</h1>
      <div className="sub">Gemeinde Albeck · Kärnten</div>
    </header>
  );
}

/** Kleine Plakette links in der Kopfzeile (ersetzt das frühere „FF“-Abzeichen) */
export function HeaderLogos() {
  return (
    <span className="header-logos" role="img" aria-label="Wappen der Gemeinde Albeck und Logo der Feuerwehr">
      <img src={wappen} alt="" width={37} height={42} />
      <span className="sep" aria-hidden="true" />
      <img src={feuerwehr} alt="" width={22} height={42} />
    </span>
  );
}
