'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useAction, useLoader, useNow } from '@/components/learning/shared';
import { errorMessage, formatDateTime } from '@/lib/learning-api';
import {
  KIND_LABELS,
  formatClock,
  getAttempt,
  getMyAssessment,
  listMyAssessments,
  marksLabel,
  reviewHref,
  saveAttemptAnswers,
  beginSitHref,
  sitHref,
  startAttempt,
  submitAttempt,
  type AssessmentKind,
  type AnswerInput,
  type AttemptQuestion,
  type AttemptView,
  type StudentAssessment,
} from '@/lib/assessments-api';
import { KindBadge } from './staff-assessments';
import './assessments.css';

const LETTERS = 'ABCDEFGH';

function span(ms: number) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
}

/** A score ring drawn with a conic gradient. */
function ScoreRing({ percent, passed, size = 'md' }: { percent: number; passed: boolean | null; size?: 'sm' | 'md' | 'lg' }) {
  const tone = passed === false ? 'bad' : percent >= 70 ? 'good' : percent >= 50 ? 'ok' : 'bad';
  return (
    <span className={`aq-ring ${tone} ${size}`} style={{ '--p': `${percent}` } as React.CSSProperties} role="img" aria-label={`${percent} percent`}>
      <b>{Math.round(percent)}%</b>
    </span>
  );
}

// ------------------------------------------------------
// Student page
// ------------------------------------------------------

export function LiveStudentQuizzes() {
  const papers = useLoader(() => listMyAssessments());
  const action = useAction();
  const now = useNow(30_000);
  const [kind, setKind] = useState<AssessmentKind | ''>('');
  const [about, setAbout] = useState<StudentAssessment | null>(null);
  const [sitting, setSitting] = useState<{ view: AttemptView; offset: number } | null>(null);
  const router = useRouter();
  const locked = (_row: StudentAssessment) => true;

  const rows = (papers.data ?? []).filter((row) => !kind || row.kind === kind);
  const open = rows.filter((row) => row.phase === 'OPEN' && (row.inProgressAttemptId || row.attemptsLeft > 0));
  const upcoming = rows.filter((row) => row.phase === 'UPCOMING');
  const done = rows.filter((row) => !open.includes(row) && !upcoming.includes(row)).reverse();
  const scored = (papers.data ?? []).filter((row) => row.best);
  const average = scored.length ? Math.round(scored.reduce((sum, row) => sum + row.best!.percent, 0) / scored.length) : null;

  async function begin(row: StudentAssessment) {
    const ok = await action.run(async () => {
      if (locked(row)) {
        router.push(row.inProgressAttemptId ? sitHref(row.inProgressAttemptId) : beginSitHref(row.id));
        return;
      }
      const view = await startAttempt(row.id);
      if (view.assessment.requireCamera) {
        router.push(sitHref(view.attempt.id));
        return;
      }
      setSitting({ view, offset: new Date(view.attempt.serverNow).getTime() - Date.now() });
    });
    if (ok) setAbout(null);
  }

  function finished(view: AttemptView) {
    router.push(reviewHref(view.attempt.id));
  }

  if (sitting) return <ExamRoom view={sitting.view} offset={sitting.offset} onFinished={finished} />;

  return (
    <div className="lp-page aq-student">
      <h1>Quizzes &amp; Exams</h1>
      <section className="aq-student-hero">
        <div>
          <span>ONLINE ASSESSMENT</span>
          <h2>Show what you know.</h2>
          <p>Multiple-choice quizzes and exams from your lecturers. Your answers save as you go, and marking is instant.</p>
        </div>
        <dl>
          <div>
            <dt>Open now</dt>
            <dd>{open.length}</dd>
          </div>
          <div>
            <dt>Coming up</dt>
            <dd>{upcoming.length}</dd>
          </div>
          <div>
            <dt>Your average</dt>
            <dd>{average === null ? '—' : `${average}%`}</dd>
          </div>
        </dl>
      </section>
      <Banner notice={action.notice} error={action.error || papers.error} onClear={() => action.setError('')} />
      <div className="aq-segment" role="radiogroup" aria-label="Show">
        {(
          [
            ['', 'Everything'],
            ['QUIZ', 'Quizzes'],
            ['EXAM', 'Exams'],
          ] as const
        ).map(([value, label]) => (
          <button key={label} role="radio" aria-checked={kind === value} className={kind === value ? 'active' : ''} onClick={() => setKind(value)}>
            {label}
          </button>
        ))}
      </div>

      {papers.loading && !papers.data ? (
        <LoadingState label="Loading your quizzes and exams…" />
      ) : !rows.length ? (
        <EmptyState title="Nothing set yet">When a lecturer publishes a quiz or exam for one of your courses, it appears here.</EmptyState>
      ) : (
        <>
          {open.length > 0 && (
            <StudentSection title="Open now" hint="Ready to sit">
              {open.map((row) => (
                <StudentCard key={row.id} row={row} now={now} onStart={() => setAbout(row)} />
              ))}
            </StudentSection>
          )}
          {upcoming.length > 0 && (
            <StudentSection title="Coming up" hint="Opens soon">
              {upcoming.map((row) => (
                <StudentCard key={row.id} row={row} now={now} onStart={() => setAbout(row)} />
              ))}
            </StudentSection>
          )}
          {done.length > 0 && (
            <StudentSection title="Completed and closed" hint="Your results">
              {done.map((row) => (
                <StudentCard key={row.id} row={row} now={now} onStart={() => setAbout(row)} />
              ))}
            </StudentSection>
          )}
        </>
      )}

      {about && (
        <LecturerDialog label={`Before you start`} onClose={() => setAbout(null)}>
          <div className="aq-before">
            <KindBadge kind={about.kind} />
            <h2>{about.title}</h2>
            <p className="lp-muted">
              {about.course.code} · {about.course.title}
            </p>
            {about.instructions && <p className="aq-instructions">{about.instructions}</p>}
            <ul className="aq-rules">
              <li>
                <span>❓</span> {about.questionCount} multiple-choice questions, {marksLabel(about.totalMarks)} in total
              </li>
              <li>
                <span>⏱</span>
                {about.durationMinutes ? ` ${about.durationMinutes} minutes once you start. You may submit early after answering every question; otherwise the paper submits itself when time runs out.` : ' You may submit early after answering every question; otherwise the paper submits itself when the finish time arrives.'}
              </li>
              <li>
                <span>🔁</span>
                {about.maxAttempts === 1 ? ' One attempt only.' : ` ${about.attemptsLeft} of ${about.maxAttempts} attempts left. Your best score counts.`}
              </li>
              {locked(about) && (
                <li>
                  <span>📷</span> Camera required. Stay in fullscreen until you submit or time runs out. No shortcuts. Answer only the questions on this paper.
                </li>
              )}
              <li>
                <span>💾</span> Every answer saves automatically. If you lose connection, come back and press Resume.
              </li>
              {about.passMark !== null && (
                <li>
                  <span>🎯</span> Pass mark: {about.passMark}%
                </li>
              )}
              <li>
                <span>🗓</span> Closes {formatDateTime(about.closesAt)}
              </li>
            </ul>
            <Banner error={action.error} />
            <div className="lp-actions">
              <button className="lp-primary" disabled={action.busy} onClick={() => begin(about)}>
                {action.busy ? 'Opening…' : about.inProgressAttemptId ? 'Resume' : 'Start now'}
              </button>
              <button className="lp-outline" onClick={() => setAbout(null)}>
                Not yet
              </button>
            </div>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}

function StudentSection({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <section className="aq-section">
      <header>
        <h2>{title}</h2>
        <span>{hint}</span>
      </header>
      <div className="aq-grid">{children}</div>
    </section>
  );
}

function StudentCard({
  row,
  now,
  onStart,
}: {
  row: StudentAssessment;
  now: number;
  onStart: () => void;
}) {
  const opens = new Date(row.opensAt).getTime();
  const closes = new Date(row.closesAt).getTime();
  const urgent = row.phase === 'OPEN' && now && closes - now < 86_400_000;
  let when = '';
  if (now) when = row.phase === 'UPCOMING' ? `Opens in ${span(opens - now)}` : row.phase === 'OPEN' ? `Closes in ${span(closes - now)}` : `Closed ${formatDateTime(row.closesAt)}`;

  return (
    <article className={`aq-card student ${row.kind === 'EXAM' ? 'exam' : 'quiz'}${row.inProgressAttemptId ? ' in-progress' : ''}`}>
      <div className="aq-card-top">
        <KindBadge kind={row.kind} />
        <span className={`aq-when${urgent ? ' urgent' : ''}`}>{when || formatDateTime(row.closesAt)}</span>
      </div>
      <div className="aq-card-main">
        <div>
          <h3>{row.title}</h3>
          <p className="aq-card-course">
            {row.course.code} · {row.course.title}
          </p>
          <ul className="aq-card-meta">
            <li>
              <strong>{row.questionCount}</strong> questions
            </li>
            <li>
              <strong>{row.totalMarks}</strong> marks
            </li>
            <li>{row.durationMinutes ? `${row.durationMinutes} min` : 'Untimed'}</li>
          </ul>
        </div>
        {row.best && <ScoreRing percent={row.best.percent} passed={row.best.passed} size="sm" />}
      </div>
      {row.inProgressAttemptId && <p className="aq-callout">You have an attempt in progress. Resume before the timer runs out.</p>}
      {row.resultsMessage && !row.best && <p className="aq-callout">Submitted ✓ {row.resultsMessage}</p>}
      {row.best?.voided && <p className="aq-callout">Disqualified</p>}
      {row.best?.passed === true && <p className="aq-pass">🎉 Passed</p>}
      <div className="aq-card-actions">
        {row.phase === 'OPEN' && row.inProgressAttemptId ? (
          <button className="lp-primary" onClick={onStart}>
            Resume →
          </button>
        ) : row.phase === 'OPEN' && row.attemptsLeft > 0 ? (
          <button className="lp-primary" onClick={onStart}>
            {row.attemptsUsed ? `Try again (${row.attemptsLeft} left)` : `Start ${KIND_LABELS[row.kind].toLowerCase()} →`}
          </button>
        ) : row.phase === 'UPCOMING' ? (
          <button className="lp-outline" disabled>
            Opens {formatDateTime(row.opensAt)}
          </button>
        ) : null}
        {row.lastAttemptId && (
          <Link className="lp-outline" href={reviewHref(row.best?.attemptId ?? row.lastAttemptId!)}>
            {row.best ? 'Review answers →' : 'View submission →'}
          </Link>
        )}
        {row.phase === 'CLOSED' && !row.attemptsUsed && <span className="lp-muted">Missed</span>}
      </div>
    </article>
  );
}

// ------------------------------------------------------
// The exam room
// ------------------------------------------------------

type SaveState = 'idle' | 'saving' | 'saved' | 'retry';

function ExamRoom({ view, offset, onFinished }: { view: AttemptView; offset: number; onFinished: (view: AttemptView) => void }) {
  const [answers, setAnswers] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(view.questions.map((question) => [question.id, question.selectedChoiceId])),
  );
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(view.questions.filter((question) => question.type === 'STRUCTURED').map((question) => [question.id, question.textAnswer ?? ''])),
  );
  const textsRef = useRef(texts);
  const textTimers = useRef<Record<string, number>>({});
  const [index, setIndex] = useState(0);
  const [flagged, setFlagged] = useState<Set<string>>(new Set());
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [confirming, setConfirming] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const answersRef = useRef(answers);
  const doneRef = useRef(false);
  const tick = useNow(1000);

  const attemptId = view.attempt.id;
  const due = new Date(view.attempt.dueAt).getTime();
  const remaining = tick ? due - (tick + offset) : null;
  const total = view.questions.length;
  const question = view.questions[index]!;
  const isAnswered = (item: AttemptQuestion) => (item.type === 'STRUCTURED' ? Boolean(texts[item.id]?.trim()) : Boolean(answers[item.id]));
  const answered = view.questions.filter(isAnswered).length;
  const sectionIndex = view.assessment.sections.findIndex((section) => section.id === question.sectionId);
  const section = sectionIndex >= 0 ? view.assessment.sections[sectionIndex] : null;
  const firstInSection = section && view.questions.findIndex((item) => item.sectionId === section.id) === index;
  const timed = Boolean(view.assessment.durationMinutes) || due - Date.parse(view.attempt.startedAt) < 6 * 3_600_000;

  const finish = useCallback(async () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setSubmitting(true);
    try {
      Object.values(textTimers.current).forEach((timer) => window.clearTimeout(timer));
      await queue.current.catch(() => undefined);
      const payload: AnswerInput[] = [
        ...Object.entries(answersRef.current).map(([questionId, choiceId]) => ({ questionId, choiceId })),
        ...Object.entries(textsRef.current).map(([questionId, text]) => ({ questionId, text })),
      ];
      onFinished(await submitAttempt(attemptId, payload));
    } catch (err) {
      try {
        onFinished(await getAttempt(attemptId));
      } catch {
        doneRef.current = false;
        setSubmitting(false);
        setError(errorMessage(err));
      }
    }
  }, [attemptId, onFinished]);

  // Time's up: hand the paper in.
  const timeUp = remaining !== null && remaining <= 0;
  useEffect(() => {
    if (!timeUp) return;
    const timer = window.setTimeout(() => void finish(), 0);
    return () => window.clearTimeout(timer);
  }, [timeUp, finish]);

  // Warn before leaving mid-paper.
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (!doneRef.current) event.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);

  const choose = useCallback(
    (questionId: string, choiceId: string | null) => {
      if (doneRef.current) return;
      const next = { ...answersRef.current, [questionId]: choiceId };
      answersRef.current = next;
      setAnswers(next);
      setSaveState('saving');
      queue.current = queue.current
        .catch(() => undefined)
        .then(() => saveAttemptAnswers(attemptId, [{ questionId, choiceId }]))
        .then(() => setSaveState('saved'))
        .catch(async (err) => {
          if (/time is up/i.test(errorMessage(err))) {
            doneRef.current = true;
            onFinished(await getAttempt(attemptId));
            return;
          }
          setSaveState('retry');
        });
    },
    [attemptId, onFinished],
  );

  /** Written answers save a moment after the student stops typing. */
  const write = useCallback(
    (questionId: string, text: string) => {
      if (doneRef.current) return;
      const next = { ...textsRef.current, [questionId]: text };
      textsRef.current = next;
      setTexts(next);
      setSaveState('saving');
      window.clearTimeout(textTimers.current[questionId]);
      textTimers.current[questionId] = window.setTimeout(() => {
        queue.current = queue.current
          .catch(() => undefined)
          .then(() => saveAttemptAnswers(attemptId, [{ questionId, text: textsRef.current[questionId] ?? '' }]))
          .then(() => setSaveState('saved'))
          .catch(async (err) => {
            if (/time is up/i.test(errorMessage(err))) {
              doneRef.current = true;
              onFinished(await getAttempt(attemptId));
              return;
            }
            setSaveState('retry');
          });
      }, 1200);
    },
    [attemptId, onFinished],
  );

  // Sitting uses on-screen controls only.

  const low = remaining !== null && remaining < 60_000;
  const warn = remaining !== null && remaining < 5 * 60_000;

  return (
    <div className="aq-room" role="dialog" aria-modal="true" aria-label={view.assessment.title}>
      <header className="aq-room-bar">
        <div className="aq-room-title">
          <KindBadge kind={view.assessment.kind} />
          <div>
            <strong>{view.assessment.title}</strong>
            <small>
              {view.assessment.course.code} · Attempt {view.attempt.number}
            </small>
          </div>
        </div>
        <div className={`aq-save ${saveState}`} aria-live="polite">
          {saveState === 'saving' ? 'Saving…' : saveState === 'saved' ? 'All answers saved ✓' : saveState === 'retry' ? 'Not saved. Check your connection' : 'Answers save automatically'}
        </div>
        {timed && (
          <div className={`aq-timer${warn ? ' warn' : ''}${low ? ' low' : ''}`} role="timer" aria-live={low ? 'assertive' : 'off'}>
            <span aria-hidden="true">⏱</span>
            {remaining === null ? '--:--' : formatClock(remaining)}
          </div>
        )}
        <button className="lp-primary" disabled={submitting} onClick={() => setConfirming(true)}>
          {submitting ? 'Submitting…' : 'Finish'}
        </button>
      </header>
      <div className="aq-room-progress" aria-hidden="true">
        <i style={{ width: `${(answered / total) * 100}%` }} />
      </div>

      <div className="aq-room-body">
        <main className="aq-room-question">
          {index === 0 && view.assessment.instructions && <p className="aq-instructions">{view.assessment.instructions}</p>}
          {section && (
            <div className="aq-room-section">
              <strong>
                Section {LETTERS[sectionIndex]}: {section.title}
              </strong>
              {firstInSection && section.instructions && <p>{section.instructions}</p>}
            </div>
          )}
          <div className="aq-q-label">
            <span>
              Question {index + 1} <small>of {total}</small>
            </span>
            <span>{marksLabel(question.marks)}</span>
          </div>
          <h2>{question.text}</h2>
          {question.type === 'STRUCTURED' ? (
            <div className="aq-written">
              <textarea
                key={question.id}
                rows={question.answerLines && question.answerLines >= 2 ? question.answerLines : 12}
                style={{ minHeight: `${(question.answerLines && question.answerLines >= 2 ? question.answerLines : 12) * 24}px` }}
                value={texts[question.id] ?? ''}
                maxLength={20000}
                aria-label={`Your answer to question ${index + 1}`}
                placeholder="Type your answer here. It saves automatically as you write."
                onChange={(event) => write(question.id, event.target.value)}
              />
              <small>
                {(texts[question.id] ?? '').trim() ? `${(texts[question.id] ?? '').trim().split(/\s+/).length} words` : 'Not answered yet'} · Your lecturer marks this answer.
              </small>
            </div>
          ) : (
          <div className="aq-options" role="radiogroup" aria-label={`Question ${index + 1} answers`}>
            {question.choices.map((choice, choiceIndex) => {
              const selected = answers[question.id] === choice.id;
              return (
                <button
                  key={choice.id}
                  role="radio"
                  aria-checked={selected}
                  className={selected ? 'selected' : ''}
                  onClick={() => choose(question.id, selected ? null : choice.id)}
                >
                  <b>{LETTERS[choiceIndex]}</b>
                  <span>{choice.text}</span>
                </button>
              );
            })}
          </div>
          )}
          <div className="aq-room-nav">
            <button className="lp-outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>
              ← Previous
            </button>
            <button
              className={`lp-outline aq-flag${flagged.has(question.id) ? ' on' : ''}`}
              onClick={() =>
                setFlagged((current) => {
                  const next = new Set(current);
                  if (next.has(question.id)) next.delete(question.id);
                  else next.add(question.id);
                  return next;
                })
              }
            >
              ⚑ {flagged.has(question.id) ? 'Flagged' : 'Flag for review'}
            </button>
            {index < total - 1 ? (
              <button className="lp-primary" onClick={() => setIndex(index + 1)}>
                Next →
              </button>
            ) : (
              <button className="lp-primary" onClick={() => setConfirming(true)}>
                Review and finish
              </button>
            )}
          </div>
          {question.type !== 'STRUCTURED' && <p className="aq-keys">Choose an answer on screen. Keyboard shortcuts are off.</p>}
          {error && <Banner error={error} />}
        </main>

        <aside className="aq-room-map" aria-label="Question map">
          <strong>
            {answered} of {total} answered
          </strong>
          <div className="aq-map-grid">
            {view.questions.map((item, itemIndex) => (
              <button
                key={item.id}
                className={[isAnswered(item) ? 'done' : '', flagged.has(item.id) ? 'flag' : '', itemIndex === index ? 'current' : ''].join(' ')}
                aria-label={`Question ${itemIndex + 1}${isAnswered(item) ? ', answered' : ''}${flagged.has(item.id) ? ', flagged' : ''}`}
                onClick={() => setIndex(itemIndex)}
              >
                {itemIndex + 1}
              </button>
            ))}
          </div>
          <ul className="aq-map-key">
            <li>
              <i className="done" /> Answered
            </li>
            <li>
              <i className="flag" /> Flagged
            </li>
            <li>
              <i /> Not answered
            </li>
          </ul>
        </aside>
      </div>

      {confirming && (
        <LecturerDialog label="Finish" onClose={() => setConfirming(false)}>
          <h2>Hand in your paper?</h2>
          <div className="aq-handin">
            <div>
              <strong>{answered}</strong>
              <span>answered</span>
            </div>
            <div className={total - answered ? 'warn' : ''}>
              <strong>{total - answered}</strong>
              <span>unanswered</span>
            </div>
            <div className={flagged.size ? 'warn' : ''}>
              <strong>{flagged.size}</strong>
              <span>flagged</span>
            </div>
          </div>
          {total - answered > 0 && <p className="aq-callout warn">Unanswered questions score zero. You can go back and answer them first.</p>}
          <div className="lp-actions">
            <button
              className="lp-primary"
              disabled={submitting}
              onClick={() => {
                setConfirming(false);
                void finish();
              }}
            >
              Submit answers
            </button>
            <button
              className="lp-outline"
              onClick={() => {
                setConfirming(false);
                const firstOpen = view.questions.findIndex((item) => (!answersRef.current[item.id] && !textsRef.current[item.id]?.trim()) || flagged.has(item.id));
                if (firstOpen >= 0) setIndex(firstOpen);
              }}
            >
              Keep working
            </button>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}

// ------------------------------------------------------
// Review page
// ------------------------------------------------------

const STUDENT_BASE = '/portal/student/quizzes-and-exams';

type Outcome = 'right' | 'wrong' | 'blank';
type ReviewFilter = 'all' | Outcome;

const OUTCOME_LABELS: Record<Outcome, string> = { right: 'Correct', wrong: 'Wrong', blank: 'Left blank' };

function outcomeOf(question: AttemptQuestion): Outcome {
  if (question.type === 'STRUCTURED') {
    if (!question.textAnswer?.trim()) return 'blank';
    return (question.marksAwarded ?? 0) >= question.marks / 2 ? 'right' : 'wrong';
  }
  if (!question.selectedChoiceId) return 'blank';
  return question.isCorrect ? 'right' : 'wrong';
}

/** "12m 04s", "1h 05m". */
function duration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  return m ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

/** One handed-in attempt, reviewed on its own page: score, where the marks came from, and every question. */
export function LiveAttemptReview({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const action = useAction();
  const attempt = useLoader(() => getAttempt(attemptId), [attemptId]);
  const view = attempt.data;
  const assessmentId = view?.assessment.id ?? '';
  const paper = useLoader(() => (assessmentId ? getMyAssessment(assessmentId) : Promise.resolve(null)), [assessmentId]);
  const [filter, setFilter] = useState<ReviewFilter>('all');
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [sitting, setSitting] = useState<{ view: AttemptView; offset: number } | null>(null);

  const counts = useMemo(() => {
    const tally: Record<Outcome, number> = { right: 0, wrong: 0, blank: 0 };
    for (const question of view?.questions ?? []) tally[outcomeOf(question)] += 1;
    return tally;
  }, [view]);

  if (sitting) {
    return <ExamRoom view={sitting.view} offset={sitting.offset} onFinished={(next) => router.push(reviewHref(next.attempt.id))} />;
  }

  if (attempt.loading && !view) return <LoadingState label="Opening your attempt…" />;

  if (!view) {
    return (
      <div className="lp-page aq-rv">
        <Banner error={attempt.error || 'This attempt could not be found.'} />
        <Link className="lp-outline" href={STUDENT_BASE}>
          ← All quizzes &amp; exams
        </Link>
      </div>
    );
  }

  if (view.attempt.status === 'VOIDED') {
    return (
      <div className="lp-page aq-rv">
        <EmptyState title="This sitting was disqualified">
          {view.resultsMessage ?? 'This attempt scored zero and cannot be resumed.'}
        </EmptyState>
        <Link className="lp-outline" href={STUDENT_BASE}>
          ← All quizzes &amp; exams
        </Link>
      </div>
    );
  }

  if (view.attempt.status === 'IN_PROGRESS') {
    return (
      <div className="lp-page aq-rv">
        <EmptyState
          title="This attempt is still running"
          action={
            <Link className="lp-primary" href={sitHref(view.attempt.id)}>
              Return to the sitting →
            </Link>
          }
        >
          Answer every question to submit and leave early, or remain here until the paper submits itself at time-up. Your review appears once the submission is complete.
        </EmptyState>
      </div>
    );
  }

  const { assessment, result, questions } = view;
  const summary = paper.data;
  const attempts = summary?.attempts ?? [];
  const bestId = summary?.best?.attemptId;
  const revealed = questions.some((question) => question.choices.some((choice) => choice.isCorrect !== undefined));
  const shown = result && filter !== 'all' ? questions.filter((question) => outcomeOf(question) === filter) : questions;
  const tone = !result ? 'pending' : result.passed === false ? 'fail' : 'pass';
  const taken = view.attempt.submittedAt ? new Date(view.attempt.submittedAt).getTime() - new Date(view.attempt.startedAt).getTime() : null;
  const canSit = summary?.phase === 'OPEN' && Boolean(summary.inProgressAttemptId || summary.attemptsLeft > 0);

  let verdict = `Your answers are in. ${view.resultsMessage ?? ''}`;
  if (result?.passed === true) verdict = `🎉 You passed with ${result.percent}%.`;
  else if (result?.passed === false) verdict = `You scored ${result.percent}%, ${Math.round((assessment.passMark! - result.percent) * 10) / 10}% below the ${assessment.passMark}% pass mark.`;
  else if (result) verdict = `You scored ${result.percent}%.`;

  async function sitAgain() {
    await action.run(async () => {
      router.push(beginSitHref(assessment.id));
    });
    setConfirmRetry(false);
  }

  return (
    <div className="lp-page aq-rv">
      <nav className="aq-rv-crumbs" aria-label="Breadcrumb">
        <Link href={STUDENT_BASE}>Quizzes &amp; Exams</Link>
        <span aria-hidden="true">/</span>
        <span>{assessment.course.code}</span>
        <span aria-hidden="true">/</span>
        <strong>{assessment.title}</strong>
      </nav>

      <section className={`aq-rv-hero ${tone}`}>
        <div className="aq-rv-ring">
          {result ? (
            <ScoreRing percent={result.percent} passed={result.passed} size="lg" />
          ) : (
            <span className="aq-ring pending lg" aria-hidden="true">
              <b>✓</b>
            </span>
          )}
        </div>
        <div className="aq-rv-intro">
          <div className="aq-rv-tags">
            <KindBadge kind={assessment.kind} />
            <span className="aq-rv-tag">
              Attempt {view.attempt.number}
              {summary ? ` of ${summary.maxAttempts}` : ''}
            </span>
            {bestId === view.attempt.id && attempts.length > 1 && <span className="aq-rv-tag best">★ Your best</span>}
          </div>
          <h1>{assessment.title}</h1>
          <p className="aq-rv-course">
            {assessment.course.code} · {assessment.course.title}
          </p>
          <p className="aq-rv-verdict">{verdict}</p>
          <ul className="aq-rv-facts">
            <li>🗓 Submitted {formatDateTime(view.attempt.submittedAt)}</li>
            {taken !== null && (
              <li>
                ⏱ {duration(taken)}
                {view.attempt.autoSubmitted ? ' · handed in when time ran out' : ''}
              </li>
            )}
            {assessment.passMark !== null && <li>🎯 Pass mark {assessment.passMark}%</li>}
          </ul>
        </div>
        {result && (
          <dl className="aq-rv-tiles">
            <div>
              <dt>Marks</dt>
              <dd>
                {result.score}
                <small> / {result.maxScore}</small>
              </dd>
            </div>
            <div className="right">
              <dt>Correct</dt>
              <dd>{counts.right}</dd>
            </div>
            <div className="wrong">
              <dt>Wrong</dt>
              <dd>{counts.wrong}</dd>
            </div>
            <div className="blank">
              <dt>Blank</dt>
              <dd>{counts.blank}</dd>
            </div>
          </dl>
        )}
      </section>

      <Banner error={action.error} onClear={() => action.setError('')} />

      {attempts.length > 1 && (
        <nav className="aq-rv-attempts" aria-label="Your attempts">
          <span>Your attempts</span>
          {attempts.map((item) => (
            <Link
              key={item.id}
              href={reviewHref(item.id)}
              className={item.id === view.attempt.id ? 'active' : ''}
              aria-current={item.id === view.attempt.id ? 'page' : undefined}
            >
              Attempt {item.number}
              <b>{item.percent === null ? '—' : `${item.percent}%`}</b>
              {item.id === bestId && <i title="Your best attempt">★</i>}
            </Link>
          ))}
        </nav>
      )}

      {result && (
        <section className="aq-rv-strip" aria-label="Where your marks came from">
          <header>
            <h2>Where your marks came from</h2>
            <span>One block per question, sized by its marks. Click one to jump to it.</span>
          </header>
          <div className="aq-rv-bar">
            {questions.map((question) => {
              const outcome = outcomeOf(question);
              return (
                <a
                  key={question.id}
                  href={`#q-${question.number}`}
                  className={outcome}
                  style={{ flexGrow: question.marks }}
                  title={`Question ${question.number}: ${OUTCOME_LABELS[outcome]} · ${question.marksAwarded ?? 0} of ${marksLabel(question.marks)}`}
                >
                  {question.number}
                </a>
              );
            })}
          </div>
        </section>
      )}

      <div className="aq-rv-body">
        <aside className="aq-rv-side">
          <div className="aq-rv-panel">
            <h3>Question map</h3>
            <div className="aq-rv-map">
              {questions.map((question) => (
                <a
                  key={question.id}
                  href={`#q-${question.number}`}
                  className={result ? outcomeOf(question) : question.selectedChoiceId || question.textAnswer?.trim() ? 'answered' : 'blank'}
                  aria-label={`Question ${question.number}${result ? `, ${OUTCOME_LABELS[outcomeOf(question)].toLowerCase()}` : ''}`}
                >
                  {question.number}
                </a>
              ))}
            </div>
            {result && (
              <ul className="aq-rv-legend">
                <li className="right">Correct</li>
                <li className="wrong">Wrong</li>
                <li className="blank">Blank</li>
              </ul>
            )}
          </div>
          {result && (
            <div className="aq-rv-panel">
              <h3>Show</h3>
              <div className="aq-rv-filter" role="radiogroup" aria-label="Show questions">
                {(
                  [
                    ['all', 'All questions', questions.length],
                    ['wrong', 'Wrong', counts.wrong],
                    ['blank', 'Left blank', counts.blank],
                    ['right', 'Correct', counts.right],
                  ] as const
                ).map(([value, label, count]) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={filter === value}
                    className={`${value}${filter === value ? ' active' : ''}`}
                    disabled={!count}
                    onClick={() => setFilter(value)}
                  >
                    <span>{label}</span>
                    <b>{count}</b>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="aq-rv-panel aq-rv-actions">
            {canSit && (
              <button className="lp-primary" onClick={() => setConfirmRetry(true)}>
                {summary?.inProgressAttemptId ? 'Resume your attempt →' : `Try again (${summary?.attemptsLeft} left)`}
              </button>
            )}
            <button className="lp-outline" onClick={() => window.print()}>
              🖨 Print or save as PDF
            </button>
            <Link className="lp-outline" href={STUDENT_BASE}>
              ← All quizzes &amp; exams
            </Link>
          </div>
        </aside>

        <main className="aq-rv-main">
          {result && !revealed && (
            <p className="aq-callout">Your lecturer chose not to show the correct answers for this paper. You can still see which questions you got right.</p>
          )}
          {!result && <p className="aq-callout">These are the answers you handed in. {view.resultsMessage ?? 'Marks and corrections appear here once they are released.'}</p>}
          {shown.length ? (
            <ol className="aq-rv-list">
              {shown.map((question) => (
                <ReviewQuestion key={question.id} question={question} marked={Boolean(result)} />
              ))}
            </ol>
          ) : (
            <EmptyState title="Nothing to show">No questions match this filter.</EmptyState>
          )}
        </main>
      </div>

      {confirmRetry && summary && (
        <LecturerDialog label={summary.inProgressAttemptId ? 'Resume' : 'Try again'} onClose={() => setConfirmRetry(false)}>
          <div className="aq-before">
            <KindBadge kind={summary.kind} />
            <h2>{summary.inProgressAttemptId ? 'Resume your attempt?' : `Start attempt ${summary.attemptsUsed + 1}?`}</h2>
            <p className="lp-muted">
              {summary.durationMinutes ? `You will have ${summary.durationMinutes} minutes. ` : ''}
              Your answers save as you go and your best attempt is the one that counts.
            </p>
            <div className="lp-actions">
              <button className="lp-primary" disabled={action.busy} onClick={sitAgain}>
                {action.busy ? 'Opening…' : summary.inProgressAttemptId ? 'Resume →' : 'Start →'}
              </button>
              <button className="lp-outline" onClick={() => setConfirmRetry(false)}>
                Not now
              </button>
            </div>
          </div>
        </LecturerDialog>
      )}
    </div>
  );
}

function ReviewQuestion({ question, marked }: { question: AttemptQuestion; marked: boolean }) {
  const outcome = marked ? outcomeOf(question) : null;
  const correctIndex = question.choices.findIndex((choice) => choice.isCorrect);
  return (
    <li id={`q-${question.number}`} className={`aq-rv-q ${outcome ?? 'pending'}`}>
      <header>
        <span className="aq-rv-num">{question.number}</span>
        {outcome && (
          <span className={`aq-rv-badge ${outcome}`}>
            {question.type === 'STRUCTURED' ? (outcome === 'blank' ? '— Left blank' : '✎ Written answer') : outcome === 'right' ? '✓ Correct' : outcome === 'wrong' ? '✗ Wrong' : '— Left blank'}
          </span>
        )}
        <span className="aq-rv-marks">{marked ? `${question.marksAwarded ?? 0} of ${marksLabel(question.marks)}` : marksLabel(question.marks)}</span>
      </header>
      <p className="aq-rv-text">{question.text}</p>
      {question.type === 'STRUCTURED' ? (
        <>
          <div className="aq-rv-written">
            <b>Your answer</b>
            {question.textAnswer?.trim() ? <p>{question.textAnswer}</p> : <p className="lp-muted">You did not answer this question.</p>}
          </div>
          {marked && question.feedback && (
            <div className="aq-rv-feedback">
              <b>Lecturer&apos;s comment</b>
              <p>{question.feedback}</p>
            </div>
          )}
        </>
      ) : (
        <>
      <p className="aq-rv-text">{question.text}</p>
          <ul className="aq-rv-choices">
            {question.choices.map((choice, index) => {
              const mine = question.selectedChoiceId === choice.id;
              const classes = [mine ? 'mine' : '', choice.isCorrect ? 'correct' : '', mine && outcome === 'wrong' ? 'wrong' : ''].filter(Boolean).join(' ');
              return (
                <li key={choice.id} className={classes}>
                  <b>{LETTERS[index]}</b>
                  <span>{choice.text}</span>
                  {mine && <em>{outcome === 'right' ? 'Your answer ✓' : outcome === 'wrong' ? 'Your answer ✗' : 'Your answer'}</em>}
                  {choice.isCorrect && !mine && <em>Correct answer</em>}
                </li>
              );
            })}
          </ul>
          {outcome && outcome !== 'right' && correctIndex >= 0 && (
            <p className="aq-rv-fix">
              The right answer was <b>{LETTERS[correctIndex]}</b>: {question.choices[correctIndex]!.text}
            </p>
          )}
        </>
      )}
      {question.explanation && <p className="aq-explain">💡 {question.explanation}</p>}
    </li>
  );
}
