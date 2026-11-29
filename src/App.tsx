import { lazy, Suspense, useCallback, useEffect, useState, type ComponentType } from 'react';
import {
  BookOpen, CalendarDays, CarFront, ChevronRight, ClipboardList, CloudSun, Ellipsis, MapPin, Radio, ShieldCheck, TriangleAlert, UserRound,
} from 'lucide-react';
import { Sheet } from './components/Sheet';
import { useAuth } from './auth';
import type { Place } from './lib/geo';
import { RegisterScreen } from './screens/RegisterScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeaderLogos, LoginLogos } from './components/LoginLogos';
import { SetupScreen } from './screens/SetupScreen';
import { AccountSheet } from './screens/AccountSheet';

// Bereiche werden erst beim Öffnen geladen → schnellerer Start bei schlechtem Netz.
// Kurz nach dem Start werden alle im Hintergrund nachgeladen, damit sie auch offline verfügbar sind.
const loaders = {
  live: () => import('./modules/live/LivePage').then(m => ({ default: m.LivePage })),
  wetter: () => import('./modules/wetter/WetterPage').then(m => ({ default: m.WetterPage })),
  gefahrstoff: () => import('./modules/gefahrstoff/GefahrstoffPage').then(m => ({ default: m.GefahrstoffPage })),
  navi: () => import('./modules/navi/NaviPage').then(m => ({ default: m.NaviPage })),
  ausbildung: () => import('./modules/ausbildung/AusbildungPage').then(m => ({ default: m.AusbildungPage })),
  termine: () => import('./modules/termine/TerminePage').then(m => ({ default: m.TerminePage })),
  rettungskarten: () => import('./modules/rettungskarten/RettungskartenPage').then(m => ({ default: m.RettungskartenPage })),
  uebungsplan: () => import('./modules/uebungsplan/UebungsplanPage').then(m => ({ default: m.UebungsplanPage })),
  admin: () => import('./modules/admin/AdminPage').then(m => ({ default: m.AdminPage })),
};
const LivePage = lazy(loaders.live);
const WetterPage = lazy(loaders.wetter);
const GefahrstoffPage = lazy(loaders.gefahrstoff);
const NaviPage = lazy(loaders.navi);
const AusbildungPage = lazy(loaders.ausbildung);
const TerminePage = lazy(loaders.termine);
const RettungskartenPage = lazy(loaders.rettungskarten);
const UebungsplanPage = lazy(loaders.uebungsplan);
const AdminPage = lazy(loaders.admin);

/** Gemeinsame Werkzeuge, die jeder Bereich bekommt */
export interface PageProps {
  /** Ziel an die Navi übergeben und dorthin wechseln */
  navigateTo: (target: Place) => void;
  navTarget: Place | null;
  /** Übergebenes Navi-Ziel verwerfen (Zurücksetzen) */
  clearNavTarget: () => void;
}

interface Tab {
  id: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
  page: ComponentType<PageProps>;
  adminOnly?: boolean;
  /** Platz in der Leiste unten; sonst unter „Mehr“ */
  primary?: boolean;
  /** Kurzname im fünften Reiter, solange dieser „Mehr“-Bereich offen ist (muss bei 360 px passen) */
  short?: string;
  /** Beschreibung im „Mehr“-Menü */
  hint?: string;
}

// Neuer Bereich = neuer Eintrag hier + Ordner unter src/modules/
// Leiste unten: die vier wichtigsten Bereiche + „Mehr“ (passt auch auf kleine Handys)
const TABS: Tab[] = [
  { id: 'live', label: 'Live', icon: Radio, page: LivePage, primary: true },
  { id: 'gefahrstoff', label: 'Gefahrgut', icon: TriangleAlert, page: GefahrstoffPage, primary: true },
  { id: 'rettungskarten', label: 'Rettungskarten', icon: CarFront, page: RettungskartenPage, primary: true },
  { id: 'termine', label: 'Termine', icon: CalendarDays, page: TerminePage, primary: true },
  { id: 'uebungsplan', label: 'Übungsplan', short: 'Übungsplan', icon: ClipboardList, page: UebungsplanPage, hint: 'Übungsplan des Jahres (PDF)' },
  { id: 'navi', label: 'Navi', short: 'Navi', icon: MapPin, page: NaviPage, hint: 'Karte, Route zum Einsatzort' },
  { id: 'wetter', label: 'Wetter', short: 'Wetter', icon: CloudSun, page: WetterPage, hint: 'Wetter am Feuerwehrhaus, Wind, Warnungen' },
  { id: 'ausbildung', label: 'Ausbildung', short: 'Quiz', icon: BookOpen, page: AusbildungPage, hint: 'Wissenstest und Quiz' },
  { id: 'admin', label: 'Administration', short: 'Admin', icon: ShieldCheck, page: AdminPage, adminOnly: true, hint: 'Mitglieder, Geräte, Einstellungen' },
];

// Adresse: #tab oder #tab?parameter (z. B. #gefahrstoff?un=1203)
const tabFromHash = () => location.hash.replace('#', '').split('?')[0] || 'live';

export function App() {
  const { phase } = useAuth();
  if (phase === 'loading') return <div className="login splash" aria-busy="true"><LoginLogos /></div>;
  if (phase === 'setup') return <SetupScreen />;
  if (phase === 'register') return <RegisterScreen />;
  return <MainApp />;
}

function MainApp() {
  const { me, offline } = useAuth();
  const [tabId, setTabId] = useState(tabFromHash);
  const [navTarget, setNavTarget] = useState<Place | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => Object.values(loaders).forEach(load => void load().catch(() => {})), 3000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    // Alter Registrierungslink (früherer QR-Code) → aus der Adresse entfernen
    if (/#\/r\//.test(location.hash)) history.replaceState(null, '', location.pathname);
    const onHash = () => setTabId(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const tabs = TABS.filter(t => !t.adminOnly || me?.role === 'admin');
  const tab = tabs.find(t => t.id === tabId) ?? tabs[0];
  const go = (id: string) => { location.hash = id; setTabId(id); setMoreOpen(false); };
  const inMore = !tab.primary;

  const navigateTo = useCallback((target: Place) => {
    setNavTarget(target);
    location.hash = 'navi';
    setTabId('navi');
  }, []);

  const clearNavTarget = useCallback(() => setNavTarget(null), []);

  const Page = tab.page;
  // Fünfter Reiter: „Mehr“ – oder, solange ein Mehr-Bereich offen ist, dessen Icon und Kurzname
  const MoreIcon = inMore ? tab.icon : Ellipsis;
  const moreLabel = inMore ? (tab.short ?? tab.label) : 'Mehr';
  return (
    <div className="shell">
      <header className="header">
        <HeaderLogos />
        {/* Nur der Name: Funktion/Dienstgrad steht im Konto-Sheet („Name · Funktion“ würde bei 390 px abgeschnitten) */}
        <div className="grow">
          <h1>FF Sirnitz</h1>
          {me?.name && <small>{me.name}</small>}
        </div>
        {me?.role === 'admin' && (
          <button className="header-btn" aria-label="Administration" aria-current={tab.id === 'admin' ? 'page' : undefined} onClick={() => go('admin')}>
            <ShieldCheck size={22} />
          </button>
        )}
        <button className="header-btn" aria-label="Mein Konto" onClick={() => setAccountOpen(true)}>
          <UserRound size={22} />
        </button>
      </header>
      {offline && <div className="offline-bar">Offline – angezeigt wird der zuletzt geladene Stand</div>}
      <main key={tab.id}>
        <ErrorBoundary>
          <Suspense fallback={<div className="empty">Lädt …</div>}>
            <Page navigateTo={navigateTo} navTarget={navTarget} clearNavTarget={clearNavTarget} />
          </Suspense>
        </ErrorBoundary>
      </main>
      <nav className="tabbar" aria-label="Bereiche">
        {tabs.filter(t => t.primary).map(t => (
          <button key={t.id} aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <t.icon />
            <span>{t.label}</span>
          </button>
        ))}
        <button aria-current={inMore ? 'page' : undefined} aria-haspopup="dialog"
          aria-label={inMore ? `Mehr – ${moreLabel}` : undefined} onClick={() => setMoreOpen(true)}>
          <MoreIcon />
          <span>{moreLabel}</span>
        </button>
      </nav>
      {moreOpen && (
        <Sheet onClose={() => setMoreOpen(false)}>
          <div className="stack">
            <h2>Mehr</h2>
            <div className="list">
              {tabs.filter(t => !t.primary).map(t => (
                <button key={t.id} className="list-item" aria-current={t.id === tab.id ? 'page' : undefined} onClick={() => go(t.id)}>
                  <t.icon size={22} />
                  <span className="grow">
                    <div className="title">{t.label}</div>
                    {t.hint && <div className="sub">{t.hint}</div>}
                  </span>
                  <ChevronRight className="chev" />
                </button>
              ))}
            </div>
            <button className="btn ghost" onClick={() => setMoreOpen(false)}>Schließen</button>
          </div>
        </Sheet>
      )}
      {accountOpen && <AccountSheet onClose={() => setAccountOpen(false)} />}
    </div>
  );
}
