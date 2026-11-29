import { useEffect, useState } from 'react';
import {
  BarChart3, Biohazard, BookOpen, Check, ChevronLeft, ChevronRight, Droplet, Droplets, ExternalLink, FireExtinguisher, Flag, Flame, HeartPulse, LifeBuoy, Medal,
  RadioTower, RotateCcw, Truck, Wind, Wrench, X, type LucideIcon,
} from 'lucide-react';
import type { QuizCategory, QuizQuestion, QuizStatsMember } from '../../../shared/types';
import { api, getCached } from '../../lib/api';
import { useApiError, useAuth } from '../../auth';

/** Lernplattform des Kärntner Landesfeuerwehrverbands (Moodle): Kurse der Feuerwehrjugend, als Gast zugänglich.
 *  Einbetten verbietet die Seite (X-Frame-Options) – deshalb öffnen die Knöpfe den Kurs direkt. */
const LFV_LERNEN = 'https://lernen.feuerwehr-ktn.at';
const JUGEND_KURSE = [
  { stufe: 'Bronze', id: 10, color: '#A86B32' },
  { stufe: 'Silber', id: 13, color: '#8A9099' },
  { stufe: 'Gold', id: 19, color: '#C9A227' },
];

function JugendCard() {
  return (
    <div className="card stack" style={{ gap: 10 }}>
      <h3><Medal /> Feuerwehrjugend – Wissenstest</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Vorbereitung auf das Wissenstestabzeichen auf der Lernplattform des Kärntner Landesfeuerwehrverbands.
        Ohne eigenes Konto: auf der Anmeldeseite <b>„Als Gast anmelden“</b> antippen.
      </p>
      <div className="link-buttons">
        {JUGEND_KURSE.map(k => (
          <a key={k.id} className="btn secondary" href={`${LFV_LERNEN}/course/view.php?id=${k.id}`} target="_blank" rel="noopener noreferrer">
            <Medal style={{ color: k.color }} aria-hidden="true" /> {k.stufe}
          </a>
        ))}
      </div>
      <a className="link small" href={`${LFV_LERNEN}/course/index.php?categoryid=7`} target="_blank" rel="noopener noreferrer">
        <ExternalLink /> Alle Kurse der Feuerwehrjugend
      </a>
    </div>
  );
}

/** Passendes Symbol je Kategorie (nach Stichwort), sonst ein Buch */
const CATEGORY_ICONS: [RegExp, LucideIcon][] = [
  [/brandlehre|brand(?!schutz)/i, Flame], [/löschmittel/i, Droplets], [/atemschutz/i, Wind], [/fahrzeug/i, Truck],
  [/gerät/i, Wrench], [/technische|rettung/i, LifeBuoy], [/führung/i, Flag], [/abc|gefahr/i, Biohazard],
  [/erste hilfe|sanität/i, HeartPulse], [/funk/i, RadioTower], [/wasser/i, Droplet], [/brandschutz/i, FireExtinguisher],
];
const categoryIcon = (name: string) => CATEGORY_ICONS.find(([re]) => re.test(name))?.[1] ?? BookOpen;

type View = { kind: 'home' } | { kind: 'quiz'; category: string; run: number } | { kind: 'stats' };

export function AusbildungPage() {
  const { me } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });

  if (view.kind === 'quiz') {
    return (
      <Quiz key={view.run} category={view.category} onBack={() => setView({ kind: 'home' })}
        onRestart={() => setView({ ...view, run: view.run + 1 })} />
    );
  }
  if (view.kind === 'stats') return <Stats onBack={() => setView({ kind: 'home' })} />;
  return <Categories isAdmin={me?.role === 'admin'} onStart={c => setView({ kind: 'quiz', category: c, run: 0 })} onStats={() => setView({ kind: 'stats' })} />;
}

function Categories({ isAdmin, onStart, onStats }: { isAdmin: boolean; onStart: (c: string) => void; onStats: () => void }) {
  const toError = useApiError();
  const [cats, setCats] = useState<QuizCategory[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getCached<QuizCategory[]>('/quiz/categories').then(r => setCats(r.data)).catch(err => setError(toError(err)));
  }, [toError]);

  return (
    <div className="stack">
      <h2 className="page-title">Ausbildung</h2>
      <div className="card">
        <h3><BookOpen /> Wissenstest</h3>
        <p className="small muted" style={{ margin: 0 }}>Kategorie wählen – die Fragen und Antworten kommen in zufälliger Reihenfolge.</p>
      </div>
      {error && <div className="banner red">{error}</div>}
      {!cats && !error && <div className="empty">Kategorien werden geladen …</div>}
      {cats && !cats.length && <div className="empty">Für dich sind noch keine Kategorien freigegeben.</div>}
      {cats && cats.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <h3 className="section-head">Kategorien <span className="count">{cats.length}</span></h3>
          <div className="list">
            {cats.map(c => {
              const Icon = categoryIcon(c.name);
              return (
                <button key={c.name} className="list-item" onClick={() => onStart(c.name)}>
                  <Icon aria-hidden="true" />
                  <span className="grow" style={{ flex: 1, minWidth: 0 }}>
                    <div className="title">{c.name}</div>
                    <div className="sub num">{c.count} {c.count === 1 ? 'Frage' : 'Fragen'}</div>
                  </span>
                  <ChevronRight className="chev" />
                </button>
              );
            })}
          </div>
        </div>
      )}
      <JugendCard />
      {isAdmin && <button className="btn secondary" onClick={onStats}><BarChart3 /> Auswertung Kameraden</button>}
    </div>
  );
}

function shuffle<T>(list: T[]): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Antworten mischen, damit die richtige nicht immer an derselben Stelle steht */
function shuffleAnswers(q: QuizQuestion): QuizQuestion {
  const order = shuffle(q.answers.map((_, i) => i));
  return { ...q, answers: order.map(i => q.answers[i]), correct: order.indexOf(q.correct) };
}

function Quiz({ category, onBack, onRestart }: { category: string; onBack: () => void; onRestart: () => void }) {
  const toError = useApiError();
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    getCached<QuizQuestion[]>(`/quiz/questions?category=${encodeURIComponent(category)}`)
      .then(r => setQuestions(shuffle(r.data).map(shuffleAnswers)))
      .catch(err => setError(toError(err)));
  }, [category, toError]);

  const leave = () => {
    if (!done && index > 0 && !confirm('Quiz abbrechen? Der Fortschritt geht verloren.')) return;
    onBack();
  };

  const answer = (i: number) => {
    if (picked !== null || !questions) return;
    setPicked(i);
    if (i === questions[index].correct) setScore(s => s + 1);
  };

  const next = async () => {
    if (!questions) return;
    if (index + 1 < questions.length) {
      setIndex(index + 1);
      setPicked(null);
      return;
    }
    setDone(true);
    try {
      await api.post('/quiz/results', { category, score, total: questions.length });
    } catch (err) {
      setError('Ergebnis konnte nicht gespeichert werden: ' + toError(err));
    }
  };

  const header = (
    <div className="row">
      <button className="btn ghost small" onClick={leave}><ChevronLeft /> Zurück</button>
      <span className="grow" />
      {questions && !done && <span className="quiz-step num">Frage <b>{index + 1}</b> / {questions.length}</span>}
    </div>
  );

  if (error && !questions) return <div className="stack">{header}<div className="banner red">{error}</div></div>;
  if (!questions) return <div className="stack">{header}<div className="empty">Lade Fragen …</div></div>;

  if (done) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="stack">
        <h2 className="page-title">Ergebnis</h2>
        <div className="card quiz-result">
          <div className="overline">{category}</div>
          <div className="quiz-pct num">{pct}&nbsp;%</div>
          <div className="progress"><div style={{ width: `${pct}%` }} /></div>
          <div className="quiz-score"><b className="num">{score}</b> von <b className="num">{questions.length}</b> richtig</div>
          <div className="muted small">{pct >= 80 ? 'Sehr gut!' : pct >= 50 ? 'Gut – dranbleiben.' : 'Da geht noch was – gleich nochmal?'}</div>
        </div>
        {error && <div className="banner orange">{error}</div>}
        <div className="btn-row">
          <button className="btn secondary" onClick={onRestart}><RotateCcw /> Nochmal</button>
          <button className="btn" onClick={onBack}>Zur Übersicht</button>
        </div>
      </div>
    );
  }

  const q = questions[index];
  return (
    <div className="stack">
      {header}
      <div className="progress" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={index + (picked !== null ? 1 : 0)}>
        <div style={{ width: `${((index + (picked !== null ? 1 : 0)) / questions.length) * 100}%` }} />
      </div>
      <div className="card stack">
        <div className="overline">{category}</div>
        <div className="quiz-q">{q.question}</div>
        {q.answers.map((a, i) => {
          const cls = picked === null ? '' : i === q.correct ? 'correct' : i === picked ? 'wrong' : 'other';
          return (
            <button key={i} className={`answer ${cls}`} disabled={picked !== null} onClick={() => answer(i)}>
              <span className="answer-key" aria-hidden="true">{cls === 'correct' ? <Check /> : cls === 'wrong' ? <X /> : String.fromCharCode(65 + i)}</span>
              <span className="grow">{a}</span>
            </button>
          );
        })}
        {picked !== null && (
          <div className={`msg ${picked === q.correct ? 'ok' : 'error'}`} role="status">
            {picked === q.correct ? 'Richtig!' : 'Leider falsch – die richtige Antwort ist grün markiert.'}
          </div>
        )}
        {picked !== null && (
          <>
            {q.explanation && <div className="explain">{q.explanation}</div>}
            <button className="btn" onClick={() => void next()}>{index + 1 < questions.length ? 'Weiter' : 'Auswertung anzeigen'}</button>
          </>
        )}
      </div>
    </div>
  );
}

function Stats({ onBack }: { onBack: () => void }) {
  const toError = useApiError();
  const [stats, setStats] = useState<QuizStatsMember[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get<QuizStatsMember[]>('/quiz/stats').then(setStats).catch(err => setError(toError(err)));
  }, [toError]);

  return (
    <div className="stack">
      <button className="btn ghost small" onClick={onBack} style={{ alignSelf: 'flex-start' }}><ChevronLeft /> Zurück</button>
      <h2 className="page-title">Auswertung</h2>
      {!stats && !error && <div className="empty">Wird geladen …</div>}
      {error && <div className="banner red">{error}</div>}
      {stats && !stats.length && <div className="empty">Noch keine Ergebnisse.</div>}
      {stats?.map(m => (
        <div key={m.memberId} className="card stack">
          <div className="row">
            <span className="grow">
              <div className="subhead">{m.name}</div>
              <div className="small muted num">{m.quizCount} {m.quizCount === 1 ? 'Durchgang' : 'Durchgänge'}</div>
            </span>
            <span className="badge num">Ø {m.average} %</span>
          </div>
          {m.categories.map(c => (
            <div key={c.category} className="bar">
              <span className="small">{c.category}</span>
              <div className="track"><div className="fill" style={{ width: `${c.average}%` }} /></div>
              <span className="small num" style={{ fontWeight: 700 }}>{c.average} %</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
