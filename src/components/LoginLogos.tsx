import wappen from '../assets/wappen.svg';
import feuerwehr from '../assets/logo-feuerwehr.svg';

/** Wappen und Feuerwehr-Logo für Anmeldung, Einrichtung und Ladebildschirm */
export function LoginLogos() {
  return (
    <div className="login-logos">
      <img src={wappen} alt="Wappen" width={64} height={72} />
      <span className="sep" aria-hidden="true" />
      <img src={feuerwehr} alt="Feuerwehr-Logo" width={38} height={72} />
    </div>
  );
}
