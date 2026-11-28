import { useEffect, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight } from 'lucide-react';
import type { QuizCategory, QuizQuestion, QuizStatsMember } from '../../../shared/types';
import { api, getCached } from '../../lib/api';
import { useApiError, useAuth } from '../../auth';

type View = { kind: 'home' } | { kind: 'quiz'; category: string } | { kind: 'stats' };

export function AusbildungPage() {
  const { me } = useAuth();
  const [view, setView] = useState<View>({ kind: 'home' });

  if (view.kind === 'quiz') return <Quiz category={view.category} onBack={() => setView({ kind: 'home' })} />;
  if (view.kind === 'stats') return <Stats onBack={() => setView({ kind: 'home' })} />;
  return <Categories isAdmin={me?.role === 'admin'} onStart={c => setView({ kind: 'quiz', category: c })} onStats={() => setView({ kind: 'stats' })} />;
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
        <h3>Wissenstest</h3>
        <p className="small muted" style={{ margin: 0 }}>Kategorie wählen – die Fragen kommen in zufälliger Reihenfolge.</p>
      </div>
      {error && <div className="banner red">{error}</div>}
      {cats && !cats.length && <div className="empty">Für dich sind noch keine Kategorien freigegeben.</div>}
      {cats && cats.length > 0 && (
        <div className="list">
          {cats.map(c => (
            <button key={c.name} className="list-item" onClick={() => onStart(c.name)}>
              <span className="grow" style={{ flex: 1 }}>
                <div className="title">{c.name}</div>
                <div className="sub">{c.count} Fragen</div>
              </span>
              <ChevronRight className="chev" />
            </button>
          ))}
        </div>
      )}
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

function Quiz({ category, onBack }: { category: string; onBack: () => void }) {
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
    <button className="btn ghost small" onClick={leave} style={{ alignSelf: 'flex-start' }}><ChevronLeft /> Zurück</button>
  );

  if (error && !questions) return <div className="stack">{header}<div className="banner red">{error}</div></div>;
  if (!questions) return <div className="stack">{header}<div className="empty">Lade Fragen …</div></div>;

  if (done) {
    const pct = Math.round((score / questions.length) * 100);
    return (
      <div className="stack">
        <div className="card center stack" style={{ padding: 24 }}>
          <div className="display" style={{ fontSize: 56, color: 'var(--red-ink)', lineHeight: 1 }}>{pct} %</div>
          <div>{score} von {questions.length} richtig · {category}</div>
          <div className="muted small">{pct >= 80 ? 'Sehr gut!' : pct >= 50 ? 'Gut – dranbleiben.' : 'Da geht noch was – gleich nochmal?'}</div>
        </div>
        {error && <div className="banner orange">{error}</div>}
        <button className="btn" onClick={onBack}>Zur Übersicht</button>
      </div>
    );
  }

  const q = questions[index];
  return (
    <div className="stack">
      {header}
      <div className="progress"><div style={{ width: `${(index / questions.length) * 100}%` }} /></div>
      <div className="card stack">
        <div className="small muted" style={{ fontWeight: 600 }}>Frage {index + 1} / {questions.length} · {category}</div>
        <div className="quiz-q">{q.question}</div>
        {q.answers.map((a, i) => {
          const cls = picked === null ? '' : i === q.correct ? 'correct' : i === picked ? 'wrong' : '';
          return <button key={i} className={`answer ${cls}`} disabled={picked !== null} onClick={() => answer(i)}>{a}</button>;
        })}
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
      <h2 className="page-title">Auswertung Kameraden</h2>
      {error && <div className="banner red">{error}</div>}
      {stats && !stats.length && <div className="empty">Noch keine Ergebnisse.</div>}
      {stats?.map(m => (
        <div key={m.memberId} className="card stack">
          <div className="row">
            <h3 className="grow" style={{ margin: 0 }}>{m.name}</h3>
            <span className="badge">Ø {m.average} %</span>
          </div>
          <div className="small muted">{m.quizCount} Durchgänge</div>
          {m.categories.map(c => (
            <div key={c.category} className="bar">
              <span className="small">{c.category}</span>
              <div className="track"><div className="fill" style={{ width: `${c.average}%` }} /></div>
              <span className="small" style={{ fontWeight: 700 }}>{c.average} %</span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
