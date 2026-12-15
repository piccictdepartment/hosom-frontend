'use client';

import { useState } from 'react';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import { Banner, LoadingState, useAction, useLoader } from '@/components/learning/shared';
import { formatDateTime, fullName } from '@/lib/learning-api';
import { getScript, markScript, marksLabel, type Script } from '@/lib/assessments-api';
import { LETTERS } from './question-editor';

type Entry = { marks: string; feedback: string };

function initialEntries(script: Script) {
  return Object.fromEntries(
    script.questions
      .filter((question) => question.type === 'STRUCTURED')
      .map((question) => [question.id, { marks: question.answer?.markedAt ? String(question.answer.marksAwarded) : '', feedback: question.answer?.feedback ?? '' }]),
  ) as Record<string, Entry>;
}

function ScriptForm({ script, assessmentId, onSaved, hasNext, onNext }: { script: Script; assessmentId: string; onSaved: (script: Script) => void; hasNext: boolean; onNext: () => void }) {
  const [entries, setEntries] = useState(() => initialEntries(script));
  const action = useAction();
  const written = script.questions.filter((question) => question.type === 'STRUCTURED');
  const mcq = script.questions.filter((question) => question.type === 'MCQ');
  const mcqScore = mcq.reduce((sum, question) => sum + (question.answer?.marksAwarded ?? 0), 0);
  const mcqMax = mcq.reduce((sum, question) => sum + question.marks, 0);
  const writtenScore = written.reduce((sum, question) => sum + (Number(entries[question.id]?.marks) || 0), 0);
  const writtenMax = written.reduce((sum, question) => sum + question.marks, 0);
  const total = mcqScore + writtenScore;
  const unmarked = written.filter((question) => entries[question.id]?.marks === '').length;
  const sectionTitle = (id: string | null) => {
    const index = script.sections.findIndex((section) => section.id === id);
    return index >= 0 ? `Section ${LETTERS[index]}: ${script.sections[index]!.title}` : null;
  };

  async function save(next: boolean) {
    const problems = written.flatMap((question) => {
      const value = entries[question.id]?.marks ?? '';
      if (value === '') return [];
      const number = Number(value);
      return Number.isNaN(number) || number < 0 || number > question.marks ? [`Question ${question.order}: give 0 to ${question.marks} marks.`] : [];
    });
    if (problems.length) {
      action.setError(problems[0]!);
      return;
    }
    const marks = written
      .filter((question) => entries[question.id]?.marks !== '')
      .map((question) => ({ questionId: question.id, marksAwarded: Number(entries[question.id]!.marks), feedback: entries[question.id]!.feedback.trim() || null }));
    if (!marks.length) {
      action.setError('Enter marks for at least one answer.');
      return;
    }
    let saved: Script | null = null;
    const ok = await action.run(async () => {
      saved = await markScript(assessmentId, script.attempt.id, marks);
    }, unmarked ? `Saved. ${unmarked} answer${unmarked === 1 ? '' : 's'} still to mark.` : 'Script marked.');
    if (ok && saved) {
      onSaved(saved);
      if (next) onNext();
    }
  }

  return (
    <>
      <div className="ms-head">
        <div>
          <h2>{fullName(script.student.user)}</h2>
          <p className="lp-muted">
            {script.student.studentNumber ?? script.student.user.email} · handed in {formatDateTime(script.attempt.submittedAt)}
            {script.attempt.autoSubmitted ? ' (time ran out)' : ''}
          </p>
        </div>
        <div className="ms-total">
          <span>Total</span>
          <strong>
            {Math.round(total * 10) / 10} / {script.attempt.maxScore}
          </strong>
          <small>
            Multiple choice {mcqScore}/{mcqMax} (auto) · Written {Math.round(writtenScore * 10) / 10}/{writtenMax}
          </small>
        </div>
      </div>
      <ol className="ms-questions">
        {written.map((question) => {
          const entry = entries[question.id] ?? { marks: '', feedback: '' };
          const set = (change: Partial<Entry>) => setEntries((current) => ({ ...current, [question.id]: { ...entry, ...change } }));
          return (
            <li key={question.id} className={entry.marks === '' ? 'todo' : ''}>
              {sectionTitle(question.sectionId) && <small className="ms-section">{sectionTitle(question.sectionId)}</small>}
              <div className="aq-paper-head">
                <strong>
                  Q{question.order}. {question.text}
                </strong>
                <span>{marksLabel(question.marks)}</span>
              </div>
              {question.answerGuide && (
                <details className="ms-guide">
                  <summary>Marking guide</summary>
                  <p>{question.answerGuide}</p>
                </details>
              )}
              <div className={`ms-answer${question.answer?.text ? '' : ' blank'}`}>{question.answer?.text || 'No answer written.'}</div>
              <div className="ms-mark-row">
                <label>
                  Marks
                  <input
                    type="number"
                    min={0}
                    max={question.marks}
                    step={0.5}
                    value={entry.marks}
                    placeholder={`0–${question.marks}`}
                    aria-label={`Marks for question ${question.order}`}
                    onChange={(event) => set({ marks: event.target.value })}
                  />
                  <span>/ {question.marks}</span>
                </label>
                <div className="ms-quick" aria-label="Quick marks">
                  {[0, question.marks / 2, question.marks].map((value) => (
                    <button key={value} type="button" className={Number(entry.marks) === value && entry.marks !== '' ? 'active' : ''} onClick={() => set({ marks: String(Math.round(value * 2) / 2) })}>
                      {Math.round(value * 2) / 2}
                    </button>
                  ))}
                </div>
                <input className="ms-feedback" value={entry.feedback} maxLength={3000} placeholder="Comment for the student (optional)" onChange={(event) => set({ feedback: event.target.value })} />
              </div>
            </li>
          );
        })}
      </ol>
      {mcq.length > 0 && (
        <details className="ms-mcq">
          <summary>
            Multiple-choice answers ({mcq.filter((question) => question.answer?.isCorrect).length} of {mcq.length} correct, marked automatically)
          </summary>
          <ul>
            {mcq.map((question) => {
              const picked = question.choices.findIndex((choice) => choice.id === question.answer?.choiceId);
              return (
                <li key={question.id} className={question.answer?.isCorrect ? 'right' : 'wrong'}>
                  Q{question.order}: {picked >= 0 ? `${LETTERS[picked]}. ${question.choices[picked]!.text}` : 'Not answered'} {question.answer?.isCorrect ? '✓' : '✗'}
                </li>
              );
            })}
          </ul>
        </details>
      )}
      <Banner notice={action.notice} error={action.error} />
      <div className="lp-actions">
        {hasNext && (
          <button type="button" className="lp-primary" disabled={action.busy} onClick={() => save(true)}>
            {action.busy ? 'Saving…' : 'Save & next script'}
          </button>
        )}
        <button type="button" className={hasNext ? 'lp-outline' : 'lp-primary'} disabled={action.busy} onClick={() => save(false)}>
          Save marks
        </button>
        {unmarked > 0 && <small className="lp-muted">{unmarked} written answer{unmarked === 1 ? '' : 's'} not marked yet. The student sees their score once all are marked.</small>}
      </div>
    </>
  );
}

/** Marks students' written answers one script after another. */
export function MarkScriptsDialog({ assessmentId, attemptIds, startAt = 0, onClose, onChanged }: { assessmentId: string; attemptIds: string[]; startAt?: number; onClose: () => void; onChanged: () => void }) {
  const [index, setIndex] = useState(startAt);
  const attemptId = attemptIds[index]!;
  const script = useLoader(() => getScript(assessmentId, attemptId), [assessmentId, attemptId]);

  return (
    <LecturerDialog label="Mark written answers" onClose={onClose} wide>
      <div className="ms-nav">
        <button type="button" className="lp-outline" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          ← Previous
        </button>
        <span>
          Script {index + 1} of {attemptIds.length}
        </span>
        <button type="button" className="lp-outline" disabled={index >= attemptIds.length - 1} onClick={() => setIndex(index + 1)}>
          Next →
        </button>
      </div>
      {script.loading || !script.data ? (
        script.error ? <Banner error={script.error} /> : <LoadingState label="Opening the script…" />
      ) : (
        <ScriptForm
          key={attemptId}
          script={script.data}
          assessmentId={assessmentId}
          hasNext={index < attemptIds.length - 1}
          onNext={() => setIndex(index + 1)}
          onSaved={(saved) => {
            script.setData(saved);
            onChanged();
          }}
        />
      )}
    </LecturerDialog>
  );
}
