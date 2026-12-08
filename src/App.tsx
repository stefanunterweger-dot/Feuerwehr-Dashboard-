import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { ChevronRight, CircleHelp, Ellipsis, ShieldCheck, UserRound } from 'lucide-react';
import type { TabId } from '../shared/types';
import { BAR_SLOTS, readOwnTabOrder, visibleTabs } from './lib/tabs';
import { Sheet } from './components/Sheet';
import { useAuth } from './auth';
import type { Place } from './lib/geo';
import { RegisterScreen } from './screens/RegisterScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HeaderLogos, LoginLogos } from './components/LoginLogos';
import { SetupScreen } from './screens/SetupScreen';
import { AccountSheet } from './screens/AccountSheet';
import { applyDesign } from './lib/design';
import { HelpSheet } from './help/HelpSheet';
import { HELP } from './help/content';
import { api } from './lib/api';

// Bereiche werden erst beim Öffnen geladen → schnellerer Start bei schlechtem Netz.
// Kurz nach dem Start werden alle im Hintergrund nachgeladen, damit sie auch offline verfügbar sind.
const loaders = {
  live: () => import('./modules/live/LivePage').then(m => ({ default: m.LivePage })),
  wetter: () => import('./modules/wetter/WetterPage').then(m => ({ default: m.WetterPage })),
  gefahrstoff: () => import('./modules/gefahrstoff/GefahrstoffPage').then(m => ({ default: m.GefahrstoffPage })),
  navi: () => import('./modules/navi/NaviPage').then(m => ({ default: m.NaviPage })),
  // Reiter „Ausbildung“ = Lehrgänge der Landesfeuerwehrschule; das Quiz (Wissenstest) hat einen eigenen Reiter
  ausbildung: () => import('./modules/lehrgaenge/LehrgaengePage').then(m => ({ default: m.LehrgaengePage })),
  quiz: () => import('./modules/quiz/QuizPage').then(m => ({ default: m.QuizPage })),
  termine: () => import('./modules/termine/TerminePage').then(m => ({ default: m.TerminePage })),
  rettungskarten: () => import('./modules/rettungskarten/RettungskartenPage').then(m => ({ default: m.RettungskartenPage })),
  uebungsplan: () => import('./modules/uebungsplan/UebungsplanPage').then(m => ({ default: m.UebungsplanPage })),
  admin: () => import('./modules/admin/AdminPage').then(m => ({ default: m.AdminPage })),
  archiv: () => import('./modules/archiv/ArchivPage').then(m => ({ default: m.ArchivPage })),
  feedback: () => import('./modules/feedback/FeedbackPage').then(m => ({ default: m.FeedbackPage })),
  nachrichten: () => import('./modules/nachrichten/NachrichtenPage').then(m => ({ default: m.NachrichtenPage })),
};
const LivePage = lazy(loaders.live);
const WetterPage = lazy(loaders.wetter);
const GefahrstoffPage = lazy(loaders.gefahrstoff);
const NaviPage = lazy(loaders.navi);
const LehrgaengePage = lazy(loaders.ausbildung);
const QuizPage = lazy(loaders.quiz);
const TerminePage = lazy(loaders.termine);
const RettungskartenPage = lazy(loaders.rettungskarten);
const UebungsplanPage = lazy(loaders.uebungsplan);
const AdminPage = lazy(loaders.admin);
const ArchivPage = lazy(loaders.archiv);
const FeedbackPage = lazy(loaders.feedback);
const NachrichtenPage = lazy(loaders.nachrichten);

/** Gemeinsame Werkzeuge, die jeder Bereich bekommt */
export interface PageProps {
  /** Ziel an die Navi übergeben und dorthin wechseln */
  navigateTo: (target: Place) => void;
  navTarget: Place | null;
  /** Übergebenes Navi-Ziel verwerfen (Zurücksetzen) */
  clearNavTarget: () => void;
  /** Bereich schließen: zurück zum vorher offenen Reiter (sonst zum ersten) – für „Schließen“-Knöpfe auf Seiten */
  closePage: () => void;
}

// Neuer Bereich = Eintrag in shared/types.ts (TAB_IDS), src/lib/tabs.ts (TAB_META), hier + Ordner unter src/modules/
const PAGES: Record<TabId, ComponentType<PageProps>> = {
  live: LivePage,
  gefahrstoff: GefahrstoffPage,
  rettungskarten: RettungskartenPage,
  termine: TerminePage,
  uebungsplan: UebungsplanPage,
  navi: NaviPage,
  wetter: WetterPage,
  ausbildung: LehrgaengePage,
  quiz: QuizPage,
  archiv: ArchivPage,
  feedback: FeedbackPage,
  nachrichten: NachrichtenPage,
  admin: AdminPage,
};

// Adresse: #tab oder #tab?parameter (z. B. #gefahrstoff?un=1203)
const tabFromHash = () => location.hash.replace('#', '').split('?')[0] || 'live';

/** Abstand der Lebenszeichen (der Server speichert höchstens alle 5 Minuten; „gerade aktiv“ = letzte 10 Minuten) */
const PING_MS = 4 * 60_000;

export function App() {
  const { phase } = useAuth();
  if (phase === 'loading') return <div className="login splash" aria-busy="true"><LoginLogos /></div>;
  if (phase === 'setup') return <SetupScreen />;
  if (phase === 'register') return <RegisterScreen />;
  return <MainApp />;
}

function MainApp() {
  const { me, offline } = useAuth();
  // Design vom Server (Admin hat es für alle gewählt) – nicht während der Vorschau im Admin-Bereich
  useEffect(() => {
    if (me?.design && !document.documentElement.dataset.designPreview) applyDesign(me.design);
  }, [me?.design]);
  const [tabId, setTabId] = useState(tabFromHash);
  const [navTarget, setNavTarget] = useState<Place | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [ownOrder, setOwnOrder] = useState(readOwnTabOrder);

  useEffect(() => {
    const update = () => setOwnOrder(readOwnTabOrder());
    window.addEventListener('ffs-tab-order', update);
    return () => window.removeEventListener('ffs-tab-order', update);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => Object.values(loaders).forEach(load => void load().catch(() => {})), 3000);
    return () => clearTimeout(t);
  }, []);

  // Lebenszeichen für „zuletzt aktiv“ (Administration → Aktivität), auch in Reitern ohne eigene Server-Abfragen:
  // beim Zurückholen in den Vordergrund und alle 4 Minuten, solange die App sichtbar ist – im Hintergrund nie.
  // Beim Start nicht nötig: die Anmeldung (/me) zählt schon.
  useEffect(() => {
    let last = Date.now();
    const ping = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < 60_000) return;
      last = Date.now();
      api.post('/ping').catch(() => {});
    };
    const timer = setInterval(ping, PING_MS);
    document.addEventListener('visibilitychange', ping);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', ping); };
  }, []);

  useEffect(() => {
    // Alter Registrierungslink (früherer QR-Code) → aus der Adresse entfernen
    if (/#\/r\//.test(location.hash)) history.replaceState(null, '', location.pathname);
    const onHash = () => setTabId(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Leiste unten: die ersten vier sichtbaren Bereiche (Reihenfolge einstellbar) + „Mehr“
  const tabs = visibleTabs(me, ownOrder);
  const bar = tabs.slice(0, BAR_SLOTS);
  const more = tabs.slice(BAR_SLOTS);
  const tab = tabs.find(t => t.id === tabId) ?? tabs[0];
  const go = (id: string) => { location.hash = id; setTabId(id); setMoreOpen(false); };
  // vorher offener Reiter (für „Schließen“ auf Seiten wie Feedback und Nachrichten)
  const lastTab = useRef<{ current: string; previous: string | null }>({ current: tab.id, previous: null });
  if (lastTab.current.current !== tab.id) lastTab.current = { current: tab.id, previous: lastTab.current.current };
  const closePage = () => {
    const prev = lastTab.current.previous;
    go(prev && prev !== tab.id && tabs.some(t => t.id === prev) ? prev : tabs[0].id);
  };
  const inMore = !bar.includes(tab);

  const navigateTo = useCallback((target: Place) => {
    setNavTarget(target);
    location.hash = 'navi';
    setTabId('navi');
  }, []);

  const clearNavTarget = useCallback(() => setNavTarget(null), []);

  const Page = PAGES[tab.id];
  // Fünfter Reiter: „Mehr“ – oder, solange ein Mehr-Bereich offen ist, dessen Icon und Kurzname
  const MoreIcon = inMore ? tab.icon : Ellipsis;
  const moreLabel = inMore ? (tab.short ?? tab.label) : 'Mehr';
  return (
    <div className="shell">
      {/* Admins haben drei Knöpfe (Administration, Hilfe, Konto) – dann etwas kompakter, damit der Name ganz bleibt */}
      <header className={`header${me?.role === 'admin' && HELP.length > 0 ? ' three-btn' : ''}`}>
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
        {HELP.length > 0 && (
          <button className="header-btn" aria-label="Hilfe" onClick={() => setHelpOpen(true)}>
            <CircleHelp size={22} />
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
            <Page navigateTo={navigateTo} navTarget={navTarget} clearNavTarget={clearNavTarget} closePage={closePage} />
          </Suspense>
        </ErrorBoundary>
      </main>
      <nav className="tabbar" aria-label="Bereiche">
        {bar.map(t => (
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
              {more.map(t => (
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
      {helpOpen && <HelpSheet tabId={tab.id} onClose={() => setHelpOpen(false)} onFeedback={() => { setHelpOpen(false); go('feedback'); }} />}
    </div>
  );
}
