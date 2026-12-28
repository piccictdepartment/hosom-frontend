'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  LecturerDialog,
  LecturerHero,
  LecturerNote,
  LecturerStats,
  LecturerTable,
} from '@/components/lecturer/lecturer-pages';
import { useConfirm } from '@/components/system-admin/admin-shared';
import {
  Banner,
  EmptyState,
  LoadingState,
  StatusPill,
  useAction,
  useLoader,
  useNow,
} from '@/components/learning/shared';
import {
  formatDateTime,
  fromLocalInput,
  fullName,
  listCourseOfferings,
  toLocalInput,
} from '@/lib/learning-api';
import {
  KIND_LABELS,
  RELEASE_LABELS,
  approveAssessment,
  archiveAssessment,
  assessmentLabel,
  assessmentTone,
  createAssessment,
  deleteAssessment,
  duplicateAssessment,
  extendAssessment,
  getAssessment,
  getAssessmentResults,
  listAssessments,
  marksLabel,
  releaseAssessmentResults,
  requestAssessmentChanges,
  submitAssessment,
  updateAnswerKey,
  updateAssessment,
  withdrawAssessment,
  type Assessment,
  type AssessmentDetail,
  type AssessmentInput,
  type AssessmentKind,
  type ResultsRelease,
  type SecurityMode,
  invigilateHref,
  type BankItem,
  type QuestionType,
  markBankItemsUsed,
  saveBankItems,
} from '@/lib/assessments-api';
import './assessments.css';
import { SchemeCoverage } from '@/components/grading/scheme-coverage';
import { printPaper } from './paper-print';
import { BankPicker, QuestionBankWorkspace } from './question-bank';
import { MarkScriptsDialog } from './mark-scripts';
import {
  LETTERS,
  QuestionEditor,
  bankInputOf,
  blankQuestion,
  defaultAnswerLines,
  draftOfBankItem,
  newKey,
  questionProblems,
  type ChoiceDraft,
  type QuestionDraft,
} from './question-editor';

// ------------------------------------------------------
// Shared pieces (lecturer + Head of Programs)
// ------------------------------------------------------

export function KindBadge({ kind }: { kind: AssessmentKind }) {
  return <span className={`aq-kind ${kind === 'EXAM' ? 'exam' : 'quiz'}`}>{KIND_LABELS[kind]}</span>;
}

export function AssessmentPill({ item }: { item: Pick<Assessment, 'status' | 'phase'> }) {
  return <StatusPill status={assessmentTone(item.status, item.phase)} label={assessmentLabel(item.status, item.phase)} />;
}

/** "45s" or "12 min" for the time available per question. */
function perQuestion(seconds: number) {
  return seconds < 120 ? `${Math.round(seconds)}s` : `${Math.round(seconds / 60)} min`;
}

function minutesLabel(value: number | null) {
  if (!value) return 'No time limit';
  if (value < 60) return `${value} min`;
  return `${Math.floor(value / 60)}h${value % 60 ? ` ${value % 60}m` : ''}`;
}

export function PaperFacts({ item }: { item: Assessment }) {
  return (
    <dl className="aq-facts">
      {[
        ['Course', `${item.course.code} · ${item.course.title}`],
        ['Questions', `${item._count.questions} · ${marksLabel(item.totalMarks)}`],
        ['Time limit', minutesLabel(item.durationMinutes)],
        ['Window', `${formatDateTime(item.opensAt)} → ${formatDateTime(item.closesAt)}`],
        ['Attempts', item.maxAttempts === 1 ? 'One sitting' : `Up to ${item.maxAttempts}`],
        ['Pass mark', item.passMark === null ? '—' : `${item.passMark}%`],
        ['Marks released', RELEASE_LABELS[item.resultsRelease]],
        ['Order', [item.shuffleQuestions && 'questions shuffled', item.shuffleChoices && 'choices shuffled'].filter(Boolean).join(', ') || 'As written'],
        ['Written by', fullName(item.createdBy)],
      ].map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The paper as written, with the correct answers highlighted (staff only). */
function PreviewQuestion({ question }: { question: AssessmentDetail['questions'][number] }) {
  return (
    <li>
      <div className="aq-paper-head">
        <strong>
          Question {question.order}
          {question.type === 'STRUCTURED' && <em className="aq-type-tag">Structured</em>}
        </strong>
        <span>{marksLabel(question.marks)}</span>
      </div>
      <p className="aq-question-text">{question.text}</p>
      {question.type === 'STRUCTURED' ? (
        <>
          <p className="lp-muted">Students write their answer in {question.answerLines ?? defaultAnswerLines(question.marks)} lines.</p>
          {question.answerGuide ? (
            <div className="aq-guide">
              <b>Marking guide</b>
              <p>{question.answerGuide}</p>
            </div>
          ) : (
            <p className="lp-muted">No marking guide given.</p>
          )}
        </>
      ) : (
        <ul>
          {question.choices.map((choice, index) => (
            <li key={choice.id} className={choice.isCorrect ? 'correct' : ''}>
              <b>{LETTERS[index]}</b>
              <span>{choice.text}</span>
              {choice.isCorrect && <em>Correct answer</em>}
            </li>
          ))}
        </ul>
      )}
      {question.explanation && <p className="aq-explain">💡 {question.explanation}</p>}
    </li>
  );
}

export function PaperPreview({ paper }: { paper: AssessmentDetail }) {
  if (!paper.questions.length) return <p className="lp-muted">This paper has no questions yet.</p>;
  const sections = paper.sections ?? [];
  if (!sections.length) {
    return (
      <ol className="aq-paper">
        {paper.questions.map((question) => (
          <PreviewQuestion key={question.id} question={question} />
        ))}
      </ol>
    );
  }
  const loose = paper.questions.filter((question) => !sections.some((section) => section.id === question.sectionId));
  return (
    <div className="aq-paper-sections">
      {sections.map((section, index) => {
        const list = paper.questions.filter((question) => question.sectionId === section.id);
        const marks = list.reduce((sum, question) => sum + question.marks, 0);
        return (
          <section key={section.id} className="aq-paper-section">
            <header>
              <strong>
                Section {LETTERS[index]}: {section.title}
              </strong>
              <span>
                {list.length} question{list.length === 1 ? '' : 's'} · {marksLabel(marks)}
              </span>
            </header>
            {section.instructions && <p className="aq-section-instructions">{section.instructions}</p>}
            <ol className="aq-paper">
              {list.map((question) => (
                <PreviewQuestion key={question.id} question={question} />
              ))}
            </ol>
          </section>
        );
      })}
      {loose.length > 0 && (
        <ol className="aq-paper">
          {loose.map((question) => (
            <PreviewQuestion key={question.id} question={question} />
          ))}
        </ol>
      )}
    </div>
  );
}

/** Print buttons for a question paper and its marking scheme. */
export function PrintButtons({ paper }: { paper: AssessmentDetail }) {
  return (
    <div className="aq-print-row">
      <button type="button" className="lp-outline" onClick={() => printPaper(paper)}>
        ⎙ Question paper (PDF)
      </button>
      <button type="button" className="lp-outline" onClick={() => printPaper(paper, { scheme: true })}>
        ⎙ Marking scheme (PDF)
      </button>
    </div>
  );
}

function Meter({ value, tone }: { value: number; tone?: 'good' | 'warn' | 'bad' }) {
  return (
    <span className={`aq-meter ${tone ?? ''}`} aria-hidden="true">
      <i style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </span>
  );
}

const rateTone = (value: number | null) => (value === null ? undefined : value >= 70 ? 'good' : value >= 40 ? 'warn' : 'bad');

/** Results and item analysis for one paper. */
export function ResultsDialog({ assessmentId, onClose, onRelease }: { assessmentId: string; onClose: () => void; onRelease?: () => void }) {
  const results = useLoader(() => getAssessmentResults(assessmentId), [assessmentId]);
  const action = useAction();
  const [view, setView] = useState<'students' | 'questions'>('students');
  const [marking, setMarking] = useState<{ ids: string[]; at: number } | null>(null);
  const data = results.data;
  const toMark = data?.toMark ?? [];
  const hasWritten = data?.assessment.questions.some((question) => question.type === 'STRUCTURED') ?? false;
  const paper = data?.assessment;
  const submitted = data?.roster.filter((row) => row.best).length ?? 0;
  const maxBand = Math.max(1, ...(data?.distribution.map((band) => band.count) ?? [1]));

  return (
    <LecturerDialog label="Results" onClose={onClose} wide>
      {!data || !paper ? (
        results.error ? <Banner error={results.error} /> : <LoadingState label="Marking up the results…" />
      ) : (
        <div className="aq-results">
          <div className="aq-results-head">
            <div>
              <KindBadge kind={paper.kind} /> <AssessmentPill item={paper} />
              <h2>{paper.title}</h2>
              <p className="lp-muted">
                {paper.course.code} · {marksLabel(paper.totalMarks)} · {paper.questions.length} questions
              </p>
            </div>
            {onRelease && paper.status === 'APPROVED' && !paper.resultsVisible && (
              <button
                className="lp-primary"
                disabled={action.busy}
                onClick={async () => {
                  if (await action.run(() => releaseAssessmentResults(paper.id), 'Marks released. Students can now see their scores.')) {
                    void results.reload();
                    onRelease();
                  }
                }}
              >
                Release marks to students
              </button>
            )}
          </div>
          <Banner notice={action.notice} error={action.error} />
          {toMark.length > 0 && (
            <div className="aq-to-mark">
              <div>
                <strong>
                  {toMark.length} script{toMark.length === 1 ? '' : 's'} waiting for marking
                </strong>
                <small>Multiple-choice answers are marked already. Mark the structured answers to finish each student&apos;s score.</small>
              </div>
              <button type="button" className="lp-primary" onClick={() => setMarking({ ids: toMark.map((row) => row.attemptId), at: 0 })}>
                Mark scripts
              </button>
            </div>
          )}
          {!paper.resultsVisible && paper.status === 'APPROVED' && (
            <p className="aq-callout">Students can&apos;t see their marks yet ({RELEASE_LABELS[paper.resultsRelease].toLowerCase()}).</p>
          )}
          <div className="aq-kpis">
            <div>
              <span>Sat the paper</span>
              <strong>
                {submitted}
                <small> / {data.roster.length}</small>
              </strong>
              <Meter value={data.roster.length ? (submitted / data.roster.length) * 100 : 0} />
            </div>
            <div>
              <span>Average</span>
              <strong>{paper.stats.averagePercent === null ? '—' : `${paper.stats.averagePercent}%`}</strong>
              <Meter value={paper.stats.averagePercent ?? 0} tone={rateTone(paper.stats.averagePercent)} />
            </div>
            <div>
              <span>Pass rate</span>
              <strong>{paper.stats.passRate === null ? '—' : `${paper.stats.passRate}%`}</strong>
              <small>{paper.passMark === null ? 'No pass mark set' : `Pass mark ${paper.passMark}%`}</small>
            </div>
            <div>
              <span>High · median · low</span>
              <strong className="aq-hml">
                {[data.summary.highest, data.summary.median, data.summary.lowest].map((value) => (value === null ? '—' : `${value}%`)).join(' · ')}
              </strong>
            </div>
          </div>

          {submitted > 0 && (
            <div className="aq-distribution" aria-label="Score distribution">
              {data.distribution.map((band) => (
                <div key={band.label}>
                  <span className="aq-bar" style={{ height: `${(band.count / maxBand) * 100}%` }} title={`${band.count} student(s)`}>
                    {band.count > 0 && <b>{band.count}</b>}
                  </span>
                  <small>{band.label}</small>
                </div>
              ))}
            </div>
          )}

          <div className="ll-tabs" role="tablist">
            <button className={view === 'students' ? 'active' : ''} onClick={() => setView('students')}>
              Students
            </button>
            <button className={view === 'questions' ? 'active' : ''} onClick={() => setView('questions')}>
              Question analysis
            </button>
          </div>

          {view === 'students' ? (
            data.roster.length ? (
              <LecturerTable headings={['Student', 'Attempts', 'Best score', 'Result', 'Submitted', 'Time taken', ...(hasWritten ? ['Script'] : [])]}>
                {data.roster.map((row) => (
                  <tr key={row.student.id}>
                    <td>
                      <strong>{fullName(row.student.user)}</strong>
                      <small>{row.student.studentNumber ?? row.student.user.email}</small>
                    </td>
                    <td>
                      {row.attempts}
                      {row.inProgress && <small className="aq-live-dot">sitting now</small>}
                    </td>
                    <td>
                      {row.best ? (
                        <div className="aq-score-cell">
                          <strong>{row.best.percent}%</strong>
                          <Meter value={row.best.percent} tone={rateTone(row.best.percent)} />
                          <small>
                            {row.best.score} / {row.best.maxScore}
                          </small>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td>
                      {row.disqualified || row.best?.voided ? (
                        <StatusPill status="FAILED" label="Disqualified" />
                      ) : row.best?.needsMarking ? (
                        <StatusPill status="PENDING" label="Awaiting marking" />
                      ) : row.best?.passed === true ? (
                        <StatusPill status="APPROVED" label="Passed" />
                      ) : row.best?.passed === false ? (
                        <StatusPill status="FAILED" label="Below pass mark" />
                      ) : row.best ? (
                        'Marked'
                      ) : (
                        <span className="lp-muted">Not sat</span>
                      )}
                    </td>
                    <td>
                      {row.best?.submittedAt ? formatDateTime(row.best.submittedAt) : '—'}
                      {row.best?.autoSubmitted && <small>Time ran out</small>}
                    </td>
                    <td>{row.best?.durationSeconds ? `${Math.max(1, Math.round(row.best.durationSeconds / 60))} min` : '—'}</td>
                    {hasWritten && (
                      <td>
                        {row.best && (
                          <button type="button" className={row.best.needsMarking ? 'lp-primary aq-small-btn' : 'lp-outline aq-small-btn'} onClick={() => setMarking({ ids: [row.best!.attemptId], at: 0 })}>
                            {row.best.needsMarking ? 'Mark' : 'View / re-mark'}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </LecturerTable>
            ) : (
              <EmptyState title="No students yet">Students enrolled in {paper.course.code} will appear here.</EmptyState>
            )
          ) : (
            <ol className="aq-analysis">
              {data.questions.map((question) => {
                const total = Math.max(1, question.answered + question.skipped);
                return (
                  <li key={question.id}>
                    <div className="aq-paper-head">
                      <strong>
                        Q{question.order}. {question.text}
                      </strong>
                      {question.type === 'STRUCTURED' ? (
                        <span className={`aq-rate ${question.averageMarks === null ? '' : rateTone((question.averageMarks / Math.max(0.5, question.marks)) * 100) ?? ''}`}>
                          {question.averageMarks === null ? 'Not marked yet' : `Average ${question.averageMarks} / ${question.marks}`}
                        </span>
                      ) : (
                        <span className={`aq-rate ${rateTone(question.correctRate) ?? ''}`}>
                          {question.correctRate === null ? 'No answers yet' : `${question.correctRate}% correct`}
                        </span>
                      )}
                    </div>
                    {question.type === 'STRUCTURED' && (
                      <small className="lp-muted">
                        Structured question · {question.answered} answered
                      </small>
                    )}
                    <ul>
                      {question.choices.map((choice, index) => (
                        <li key={choice.id} className={choice.isCorrect ? 'correct' : ''}>
                          <b>{LETTERS[index]}</b>
                          <span>{choice.text}</span>
                          <Meter value={(choice.picked / total) * 100} tone={choice.isCorrect ? 'good' : undefined} />
                          <small>{choice.picked}</small>
                        </li>
                      ))}
                    </ul>
                    {question.skipped > 0 && <small className="lp-muted">{question.skipped} left it blank</small>}
                    {question.correctRate !== null && question.correctRate < 40 && (
                      <p className="aq-callout warn">Most students got this wrong. Worth revisiting in class, or checking the wording.</p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      )}
      {marking && (
        <MarkScriptsDialog
          assessmentId={assessmentId}
          attemptIds={marking.ids}
          startAt={marking.at}
          onClose={() => setMarking(null)}
          onChanged={() => void results.reload()}
        />
      )}
    </LecturerDialog>
  );
}

// ------------------------------------------------------
// Paper builder
// ------------------------------------------------------

type SectionDraft = { key: string; title: string; instructions: string };
type PaperDraft = {
  id: string | null;
  courseId: string;
  kind: AssessmentKind;
  title: string;
  instructions: string;
  opensAt: string;
  closesAt: string;
  durationMinutes: string;
  maxAttempts: string;
  passMark: string;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  resultsRelease: ResultsRelease;
  showAnswers: boolean;
  securityMode: SecurityMode;
  poolSize: string;
  sections: SectionDraft[];
  questions: QuestionDraft[];
  reviewNote: string | null;
};

const blankSection = (title: string, instructions = ''): SectionDraft => ({ key: newKey(), title, instructions });

/** Questions in the order the paper shows them: section by section. */
function orderedQuestions(draft: Pick<PaperDraft, 'sections' | 'questions'>) {
  if (!draft.sections.length) return draft.questions;
  const known = new Set(draft.sections.map((section) => section.key));
  return [
    ...draft.sections.flatMap((section) => draft.questions.filter((question) => question.sectionKey === section.key)),
    ...draft.questions.filter((question) => !question.sectionKey || !known.has(question.sectionKey)),
  ];
}

function freshDraft(kind: AssessmentKind, courseId: string): PaperDraft {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + (kind === 'EXAM' ? 3 : 7) * 86_400_000);
  return {
    id: null,
    courseId,
    kind,
    title: '',
    instructions:
      kind === 'EXAM'
        ? 'Answer all questions. The timer starts when you begin and the paper submits itself when time runs out.'
        : 'Choose the best answer for each question.',
    opensAt: toLocalInput(start.toISOString()),
    closesAt: toLocalInput(end.toISOString()),
    durationMinutes: kind === 'EXAM' ? '60' : '20',
    maxAttempts: kind === 'EXAM' ? '1' : '2',
    passMark: '50',
    shuffleQuestions: kind === 'EXAM',
    shuffleChoices: kind === 'EXAM',
    resultsRelease: kind === 'EXAM' ? 'MANUAL' : 'IMMEDIATE',
    showAnswers: kind === 'QUIZ',
    securityMode: kind === 'EXAM' ? 'EXTREME' : 'STANDARD',
    poolSize: '',
    ...(kind === 'EXAM'
      ? (() => {
          const a = blankSection('Multiple choice', 'Choose the one best answer for each question.');
          const b = blankSection('Structured questions', 'Answer all questions in this section in full sentences.');
          return { sections: [a, b], questions: [blankQuestion('MCQ', a.key), blankQuestion('STRUCTURED', b.key)] };
        })()
      : { sections: [], questions: [blankQuestion()] }),
    reviewNote: null,
  };
}

function draftFrom(paper: AssessmentDetail): PaperDraft {
  return {
    id: paper.id,
    courseId: paper.courseId,
    kind: paper.kind,
    title: paper.title,
    instructions: paper.instructions ?? '',
    opensAt: toLocalInput(paper.opensAt),
    closesAt: toLocalInput(paper.closesAt),
    durationMinutes: paper.durationMinutes ? String(paper.durationMinutes) : '',
    maxAttempts: String(paper.maxAttempts),
    passMark: paper.passMark === null ? '' : String(paper.passMark),
    shuffleQuestions: paper.shuffleQuestions,
    shuffleChoices: paper.shuffleChoices,
    resultsRelease: paper.resultsRelease,
    showAnswers: paper.showAnswers,
    securityMode: paper.kind === 'EXAM' ? 'EXTREME' : (paper.securityMode ?? 'STANDARD'),
    poolSize: paper.poolSize ? String(paper.poolSize) : '',
    reviewNote: paper.status === 'CHANGES_REQUESTED' ? paper.reviewNote : null,
    sections: (paper.sections ?? []).map((section) => ({ key: section.id, title: section.title, instructions: section.instructions ?? '' })),
    questions: paper.questions.map((question) => ({
      key: question.id,
      type: question.type ?? 'MCQ',
      sectionKey: question.sectionId ?? null,
      text: question.text,
      marks: String(question.marks),
      explanation: question.explanation ?? '',
      answerGuide: question.answerGuide ?? '',
      answerLines: question.type === 'STRUCTURED' ? String(question.answerLines ?? defaultAnswerLines(question.marks)) : '',
      choices: question.choices.map((choice) => ({ key: choice.id, text: choice.text, isCorrect: choice.isCorrect })),
    })),
  };
}

function problemsOf(draft: PaperDraft) {
  const problems: string[] = [];
  if (draft.title.trim().length < 2) problems.push('Give the paper a title.');
  if (!draft.courseId) problems.push('Choose a course.');
  if (!draft.opensAt || !draft.closesAt) problems.push('Set when the paper opens and closes.');
  else if (new Date(draft.closesAt) <= new Date(draft.opensAt)) problems.push('The closing time must be after the opening time.');
  if (draft.kind === 'EXAM' && !Number(draft.durationMinutes)) problems.push('Exams need a time limit.');
  if (!draft.questions.length) problems.push('Add at least one question.');
  draft.sections.forEach((section, index) => {
    if (!section.title.trim()) problems.push(`Give section ${LETTERS[index]} a title.`);
  });
  orderedQuestions(draft).forEach((question, index) => problems.push(...questionProblems(question, `Question ${index + 1}`)));
  return problems;
}

function toInput(draft: PaperDraft): AssessmentInput {
  return {
    courseId: draft.courseId,
    kind: draft.kind,
    title: draft.title.trim(),
    instructions: draft.instructions.trim() || null,
    durationMinutes: Number(draft.durationMinutes) || null,
    opensAt: fromLocalInput(draft.opensAt),
    closesAt: fromLocalInput(draft.closesAt),
    maxAttempts: draft.kind === 'EXAM' ? 1 : Math.max(1, Number(draft.maxAttempts) || 1),
    passMark: draft.passMark === '' ? null : Math.min(100, Math.max(0, Number(draft.passMark))),
    shuffleQuestions: draft.shuffleQuestions,
    shuffleChoices: draft.shuffleChoices,
    resultsRelease: draft.resultsRelease,
    showAnswers: draft.showAnswers,
    securityMode: draft.kind === 'EXAM' ? 'EXTREME' : draft.securityMode,
    requireCamera: true,
    requireFullscreen: true,
    bindSession: draft.kind === 'EXAM' || draft.securityMode === 'EXTREME',
    bindIp: draft.kind === 'EXAM' || draft.securityMode === 'EXTREME',
    poolSize: Number(draft.poolSize) || null,
    sequentialQuestions: draft.kind === 'EXAM' || draft.securityMode === 'EXTREME',
    sections: draft.sections.map((section) => ({ title: section.title.trim(), instructions: section.instructions.trim() || null })),
    questions: orderedQuestions(draft).map((question) => {
      const sectionIndex = draft.sections.findIndex((section) => section.key === question.sectionKey);
      return {
        type: question.type,
        section: draft.sections.length ? Math.max(0, sectionIndex) : null,
        text: question.text.trim(),
        marks: Math.round(Number(question.marks) * 2) / 2,
        explanation: question.explanation.trim() || null,
        answerGuide: question.type === 'STRUCTURED' ? question.answerGuide.trim() || null : null,
        answerLines: question.type === 'STRUCTURED' ? Number(question.answerLines) || null : null,
        choices: question.type === 'MCQ' ? question.choices.map((choice) => ({ text: choice.text.trim(), isCorrect: choice.isCorrect })) : [],
      };
    }),
  };
}

/**
 * Turns pasted text into questions. One question per block, separated by a blank line:
 *   1. What is grace? [2]
 *   A) Earned favour
 *   *B) Unearned favour
 *   Explanation: optional
 * Mark the correct choice with * (or add a line "Answer: B").
 */
export function parseQuestions(text: string) {
  const questions: QuestionDraft[] = [];
  const problems: string[] = [];
  text
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((block) => block.split('\n').map((line) => line.trim()).filter(Boolean))
    .filter((lines) => lines.length)
    .forEach((lines, index) => {
      let head = lines[0]!;
      let marks = '1';
      const marksMatch = head.match(/[[(]\s*(\d+(?:\.\d+)?)\s*(?:marks?)?\s*[\])]\s*$/i);
      if (marksMatch) {
        marks = marksMatch[1]!;
        head = head.slice(0, marksMatch.index).trim();
      }
      head = head.replace(/^(?:q(?:uestion)?\s*)?\d+\s*[.):-]\s*/i, '');
      let explanation = '';
      let answerLetter = '';
      const choices: ChoiceDraft[] = [];
      for (const line of lines.slice(1)) {
        const explain = line.match(/^(?:explanation|why|reason)\s*:\s*(.*)$/i);
        if (explain) {
          explanation = explain[1]!;
          continue;
        }
        const answer = line.match(/^(?:answer|correct)\s*:\s*([a-h])\b/i);
        if (answer) {
          answerLetter = answer[1]!.toUpperCase();
          continue;
        }
        let body = line;
        let correct = false;
        if (body.startsWith('*')) {
          correct = true;
          body = body.slice(1).trim();
        }
        if (/\s\*$|\(correct\)$/i.test(body)) {
          correct = true;
          body = body.replace(/\s*(\*|\(correct\))$/i, '');
        }
        body = body.replace(/^[a-h]\s*[.)]\s*/i, '').replace(/^[-•]\s*/, '');
        choices.push({ key: newKey(), text: body, isCorrect: correct });
      }
      if (answerLetter) choices.forEach((choice, i) => (choice.isCorrect = LETTERS[i] === answerLetter));
      if (choices.length < 2) {
        problems.push(`Block ${index + 1} ("${head.slice(0, 40)}") needs at least two choices.`);
        return;
      }
      if (choices.filter((choice) => choice.isCorrect).length !== 1) {
        problems.push(`Question "${head.slice(0, 40)}" needs exactly one correct answer. Pick it after importing.`);
      }
      questions.push({ key: newKey(), type: 'MCQ', sectionKey: null, text: head, marks, explanation, answerGuide: '', answerLines: '', choices: choices.slice(0, 8) });
    });
  return { questions, problems };
}

const SAMPLE = `1. Which book opens the New Testament? [1]
A) Acts
*B) Matthew
C) Romans
D) Revelation

2. "Grace" is best described as… [2]
A) Favour that is earned
B) A reward for good works
C) Unearned favour from God
Answer: C
Explanation: Ephesians 2:8–9.`;

function PaperBuilder({
  initial,
  courses,
  lockedCourse,
  onClose,
  onSaved,
}: {
  initial: PaperDraft;
  courses: { id: string; code: string; title: string }[];
  lockedCourse?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [showErrors, setShowErrors] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pasted, setPasted] = useState('');
  const [importNote, setImportNote] = useState<string[]>([]);
  const [picking, setPicking] = useState<string | null | undefined>(undefined);
  const [bankNote, setBankNote] = useState('');
  const action = useAction();
  const problems = problemsOf(draft);
  const total = draft.questions.reduce((sum, question) => sum + (Number(question.marks) || 0), 0);
  const exam = draft.kind === 'EXAM';
  const numbers = new Map(orderedQuestions(draft).map((question, index) => [question.key, index + 1]));
  const writtenCount = draft.questions.filter((question) => question.type === 'STRUCTURED').length;
  const courseLabel = courses.find((course) => course.id === draft.courseId)?.code ?? 'course';

  const set = <K extends keyof PaperDraft>(key: K, value: PaperDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const setQuestion = (key: string, change: (question: QuestionDraft) => QuestionDraft) =>
    setDraft((current) => ({ ...current, questions: current.questions.map((question) => (question.key === key ? change(question) : question)) }));
  const setSection = (key: string, change: Partial<SectionDraft>) =>
    setDraft((current) => ({ ...current, sections: current.sections.map((section) => (section.key === key ? { ...section, ...change } : section)) }));
  /** Swaps a question with its neighbour inside the same section. */
  const moveQuestion = (key: string, by: number) =>
    setDraft((current) => {
      const all = [...current.questions];
      const at = all.findIndex((question) => question.key === key);
      const sectionKey = all[at]!.sectionKey;
      const peers = all.map((question, index) => ({ question, index })).filter((row) => !current.sections.length || row.question.sectionKey === sectionKey);
      const target = peers[peers.findIndex((row) => row.index === at) + by];
      if (!target) return current;
      [all[at], all[target.index]] = [all[target.index]!, all[at]!];
      return { ...current, questions: all };
    });
  const addQuestion = (type: QuestionType, sectionKey: string | null) => setDraft((current) => ({ ...current, questions: [...current.questions, blankQuestion(type, sectionKey)] }));

  function toggleSections(on: boolean) {
    setDraft((current) => {
      if (!on) return { ...current, sections: [], questions: orderedQuestions(current).map((question) => ({ ...question, sectionKey: null })) };
      const hasMcq = current.questions.some((question) => question.type === 'MCQ');
      const hasWritten = current.questions.some((question) => question.type === 'STRUCTURED');
      if (hasMcq && hasWritten) {
        const a = blankSection('Multiple choice', 'Choose the one best answer for each question.');
        const b = blankSection('Structured questions', 'Answer all questions in this section in full sentences.');
        return { ...current, sections: [a, b], questions: current.questions.map((question) => ({ ...question, sectionKey: question.type === 'MCQ' ? a.key : b.key })) };
      }
      const a = blankSection(hasWritten ? 'Structured questions' : 'Multiple choice');
      return { ...current, sections: [a], questions: current.questions.map((question) => ({ ...question, sectionKey: a.key })) };
    });
  }

  function removeSection(key: string) {
    setDraft((current) => {
      const index = current.sections.findIndex((section) => section.key === key);
      const target = current.sections[index + 1] ?? current.sections[index - 1];
      return {
        ...current,
        sections: current.sections.filter((section) => section.key !== key),
        questions: current.questions.map((question) => (question.sectionKey === key ? { ...question, sectionKey: target?.key ?? null } : question)),
      };
    });
  }

  async function saveToBank(question: QuestionDraft) {
    const issues = questionProblems(question, `Question ${numbers.get(question.key)}`);
    if (issues.length) {
      setBankNote(`Finish the question before saving it to the bank: ${issues[0]}`);
      return;
    }
    await action.run(async () => {
      const result = await saveBankItems([bankInputOf(question, draft.courseId)]);
      setQuestion(question.key, (q) => ({ ...q, bankId: q.bankId ?? 'saved' }));
      setBankNote(result.saved ? `Question ${numbers.get(question.key)} saved to the ${courseLabel} question bank.` : `Question ${numbers.get(question.key)} is already in the ${courseLabel} bank.`);
    });
  }

  async function saveAllToBank() {
    const ready = orderedQuestions(draft).filter((question) => !questionProblems(question, 'q').length);
    if (!ready.length) {
      setBankNote('Finish at least one question before saving to the bank.');
      return;
    }
    await action.run(async () => {
      const result = await saveBankItems(ready.map((question) => bankInputOf(question, draft.courseId)));
      const saved = new Set(ready.map((question) => question.key));
      setDraft((current) => ({ ...current, questions: current.questions.map((question) => (saved.has(question.key) ? { ...question, bankId: question.bankId ?? 'saved' } : question)) }));
      setBankNote(`${result.saved} question${result.saved === 1 ? '' : 's'} saved to the ${courseLabel} bank${result.skipped ? `, ${result.skipped} already there` : ''}.`);
    });
  }

  function addFromBank(items: BankItem[], sectionKey: string | null) {
    setDraft((current) => ({
      ...current,
      questions: [
        ...current.questions.filter((question) => question.text.trim() || question.choices.some((choice) => choice.text.trim()) || question.answerGuide.trim()),
        ...items.map((item) => draftOfBankItem(item, sectionKey)),
      ],
    }));
    void markBankItemsUsed(items.map((item) => item.id)).catch(() => undefined);
    setBankNote(`Added ${items.length} question${items.length === 1 ? '' : 's'} from the bank.`);
    setPicking(undefined);
  }

  function switchKind(kind: AssessmentKind) {
    setDraft((current) => ({
      ...current,
      kind,
      maxAttempts: kind === 'EXAM' ? '1' : current.maxAttempts,
      durationMinutes: kind === 'EXAM' && !current.durationMinutes ? '60' : current.durationMinutes,
      resultsRelease: kind === 'EXAM' ? 'MANUAL' : 'IMMEDIATE',
      shuffleQuestions: kind === 'EXAM' ? true : current.shuffleQuestions,
      shuffleChoices: kind === 'EXAM' ? true : current.shuffleChoices,
      showAnswers: kind === 'QUIZ',
      securityMode: kind === 'EXAM' ? 'EXTREME' : current.securityMode,
    }));
  }

  async function save(submit: boolean) {
    if (problems.length) {
      setShowErrors(true);
      return;
    }
    let message = '';
    const ok = await action.run(async () => {
      const input = toInput(draft);
      const saved = draft.id ? await updateAssessment(draft.id, input) : await createAssessment(input);
      if (submit) {
        await submitAssessment(saved.id);
        message = `"${saved.title}" was sent to the Head of Programs for approval.`;
      } else {
        message = `"${saved.title}" saved as a draft.`;
      }
    });
    if (ok) onSaved(message);
  }

  return (
    <LecturerDialog label={draft.id ? `Edit ${KIND_LABELS[draft.kind].toLowerCase()}` : `New ${KIND_LABELS[draft.kind].toLowerCase()}`} onClose={onClose} wide>
      <div className="aq-builder">
        {draft.reviewNote && (
          <div className="aq-callout warn">
            <strong>Changes requested by the Head of Programs</strong>
            <p>{draft.reviewNote}</p>
          </div>
        )}

        <section className="aq-step">
          <header>
            <span>1</span>
            <h3>What are you setting?</h3>
          </header>
          <div className="aq-kind-toggle" role="radiogroup" aria-label="Paper type">
            {(['QUIZ', 'EXAM'] as const).map((kind) => (
              <button key={kind} type="button" role="radio" aria-checked={draft.kind === kind} className={draft.kind === kind ? 'active' : ''} onClick={() => switchKind(kind)}>
                <strong>{kind === 'QUIZ' ? '✎ Quiz' : '⏱ Exam'}</strong>
                <small>
                  {kind === 'QUIZ'
                    ? 'Practice and checks. Several attempts, instant feedback.'
                    : 'Formal and timed. One sitting, marks released by you.'}
                </small>
              </button>
            ))}
          </div>
          <div className="lp-form-grid">
            <label>
              Course
              <select value={draft.courseId} disabled={Boolean(lockedCourse)} onChange={(event) => set('courseId', event.target.value)}>
                <option value="">Choose a course</option>
                {courses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.code} · {course.title}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Title
              <input value={draft.title} maxLength={200} placeholder={exam ? 'e.g. End of semester examination' : 'e.g. Unit 2 check-in'} onChange={(event) => set('title', event.target.value)} />
            </label>
          </div>
          <label className="aq-wide">
            Instructions for students
            <textarea rows={2} value={draft.instructions} maxLength={10000} onChange={(event) => set('instructions', event.target.value)} />
          </label>
        </section>

        <section className="aq-step">
          <header>
            <span>2</span>
            <h3>When and how</h3>
          </header>
          <div className="lp-form-grid aq-grid-3">
            <label>
              Opens
              <input type="datetime-local" value={draft.opensAt} onChange={(event) => set('opensAt', event.target.value)} />
            </label>
            <label>
              Closes
              <input type="datetime-local" value={draft.closesAt} onChange={(event) => set('closesAt', event.target.value)} />
            </label>
            <label>
              Time limit (minutes)
              <input type="number" min={1} max={600} placeholder="No limit" value={draft.durationMinutes} onChange={(event) => set('durationMinutes', event.target.value)} />
            </label>
            <label>
              Attempts allowed
              <input type="number" min={1} max={10} disabled={exam} value={exam ? '1' : draft.maxAttempts} onChange={(event) => set('maxAttempts', event.target.value)} />
              {exam && <small>Exams are one sitting.</small>}
            </label>
            <label>
              Pass mark (%)
              <input type="number" min={0} max={100} placeholder="None" value={draft.passMark} onChange={(event) => set('passMark', event.target.value)} />
            </label>
            <label>
              Students see their marks
              <select value={draft.resultsRelease} onChange={(event) => set('resultsRelease', event.target.value as ResultsRelease)}>
                {Object.entries(RELEASE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="aq-switches">
            <label>
              <input type="checkbox" checked={draft.shuffleQuestions} onChange={(event) => set('shuffleQuestions', event.target.checked)} /> Shuffle question order for each student
            </label>
            <label>
              <input type="checkbox" checked={draft.shuffleChoices} onChange={(event) => set('shuffleChoices', event.target.checked)} /> Shuffle answer choices
            </label>
            <label>
              <input type="checkbox" checked={draft.showAnswers} onChange={(event) => set('showAnswers', event.target.checked)} /> Show correct answers and explanations with the marks
            </label>
          </div>
          <div className="aq-switches">
            <p className="aq-callout">Quizzes and exams keep the student in fullscreen with camera until they submit every answer or time runs out. No shortcuts; unanswered questions submitted at time-up receive zero.</p>
            <label>
              Question pool size
              <input type="number" min={1} max={200} placeholder="All questions" value={draft.poolSize} onChange={(event) => set('poolSize', event.target.value)} />
            </label>
          </div>
        </section>

        <section className="aq-step">
          <header>
            <span>3</span>
            <h3>Questions</h3>
            <div className="aq-step-tools">
              <button type="button" className="lp-outline aq-import-btn" disabled={!draft.courseId} title={draft.courseId ? undefined : 'Choose a course first'} onClick={() => setPicking(draft.sections[draft.sections.length - 1]?.key ?? null)}>
                ⌕ From question bank
              </button>
              <button type="button" className="lp-outline aq-import-btn" onClick={() => setImporting((value) => !value)}>
                {importing ? 'Close import' : '⇪ Paste questions'}
              </button>
              <button type="button" className="lp-outline aq-import-btn" disabled={!draft.courseId || action.busy} title={draft.courseId ? 'Keep these questions for future papers' : 'Choose a course first'} onClick={() => void saveAllToBank()}>
                ☆ Save all to bank
              </button>
            </div>
          </header>
          <label className="aq-sections-toggle">
            <input type="checkbox" checked={draft.sections.length > 0} onChange={(event) => toggleSections(event.target.checked)} />
            <span>
              <strong>Organise the paper into sections</strong>
              <small>e.g. Section A multiple choice, Section B structured questions</small>
            </span>
          </label>

          {importing && (
            <div className="aq-import">
              <p>
                Paste multiple-choice questions from a document. Leave a blank line between questions, put marks in brackets, and mark the right answer with{' '}
                <code>*</code> or an <code>Answer: B</code> line.
              </p>
              <textarea rows={8} value={pasted} placeholder={SAMPLE} onChange={(event) => setPasted(event.target.value)} />
              <div className="lp-actions">
                <button
                  type="button"
                  className="lp-primary"
                  disabled={!pasted.trim()}
                  onClick={() => {
                    const result = parseQuestions(pasted);
                    const target = draft.sections[0]?.key ?? null;
                    setDraft((current) => ({
                      ...current,
                      questions: [
                        ...current.questions.filter((question) => question.text.trim() || question.choices.some((choice) => choice.text.trim()) || question.answerGuide.trim()),
                        ...result.questions.map((question) => ({ ...question, sectionKey: target })),
                      ],
                    }));
                    setImportNote([`Added ${result.questions.length} question${result.questions.length === 1 ? '' : 's'}${target ? ' to Section A' : ''}.`, ...result.problems]);
                    if (result.questions.length) setPasted('');
                  }}
                >
                  Add these questions
                </button>
                <button type="button" className="lp-outline" onClick={() => setPasted(SAMPLE)}>
                  Show an example
                </button>
              </div>
              {importNote.length > 0 && (
                <ul className="aq-import-note">
                  {importNote.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {bankNote && <p className="aq-bank-note">{bankNote}</p>}

          {(draft.sections.length ? draft.sections : [null]).map((section, sectionIndex) => {
            const list = section ? draft.questions.filter((question) => question.sectionKey === section.key) : draft.questions;
            const sectionMarks = list.reduce((sum, question) => sum + (Number(question.marks) || 0), 0);
            return (
              <div key={section?.key ?? 'all'} className={section ? 'aq-section' : 'aq-section plain'}>
                {section && (
                  <div className="aq-section-head">
                    <span className="aq-section-letter">Section {LETTERS[sectionIndex]}</span>
                    <input
                      className={showErrors && !section.title.trim() ? 'invalid' : ''}
                      value={section.title}
                      maxLength={160}
                      placeholder="Section title, e.g. Multiple choice"
                      aria-label={`Section ${LETTERS[sectionIndex]} title`}
                      onChange={(event) => setSection(section.key, { title: event.target.value })}
                    />
                    <span className="aq-section-marks">
                      {list.length} question{list.length === 1 ? '' : 's'} · {marksLabel(Math.round(sectionMarks * 2) / 2)}
                    </span>
                    <button
                      type="button"
                      className="aq-section-remove"
                      aria-label={`Remove section ${LETTERS[sectionIndex]}`}
                      title="Remove this section (its questions move to the next section)"
                      disabled={draft.sections.length <= 1}
                      onClick={() => removeSection(section.key)}
                    >
                      ✕
                    </button>
                    <input
                      className="aq-section-note"
                      value={section.instructions}
                      maxLength={3000}
                      placeholder="Instructions for this section (optional), e.g. Answer any TWO questions."
                      aria-label={`Section ${LETTERS[sectionIndex]} instructions`}
                      onChange={(event) => setSection(section.key, { instructions: event.target.value })}
                    />
                  </div>
                )}
                {list.length === 0 && <p className="aq-section-empty">No questions in this section yet.</p>}
                <ol className="aq-question-list">
                  {list.map((question, index) => (
                    <QuestionEditor
                      key={question.key}
                      question={question}
                      number={numbers.get(question.key) ?? index + 1}
                      invalid={showErrors && questionProblems(question, 'q').length > 0}
                      onChange={(change) => setQuestion(question.key, change)}
                      canMoveUp={index > 0}
                      canMoveDown={index < list.length - 1}
                      onMove={(by) => moveQuestion(question.key, by)}
                      onDuplicate={() =>
                        setDraft((current) => {
                          const all = [...current.questions];
                          const at = all.findIndex((q) => q.key === question.key);
                          all.splice(at + 1, 0, { ...question, key: newKey(), bankId: undefined, choices: question.choices.map((choice) => ({ ...choice, key: newKey() })) });
                          return { ...current, questions: all };
                        })
                      }
                      onRemove={() => setDraft((current) => ({ ...current, questions: current.questions.filter((q) => q.key !== question.key) }))}
                      onSaveToBank={draft.courseId ? () => void saveToBank(question) : undefined}
                    />
                  ))}
                </ol>
                <div className="aq-add-row">
                  <button type="button" className="aq-add-question" onClick={() => addQuestion('MCQ', section?.key ?? null)}>
                    + Multiple choice
                  </button>
                  <button type="button" className="aq-add-question" onClick={() => addQuestion('STRUCTURED', section?.key ?? null)}>
                    + Structured question
                  </button>
                  <button type="button" className="aq-add-question bank" disabled={!draft.courseId} title={draft.courseId ? undefined : 'Choose a course first'} onClick={() => setPicking(section?.key ?? null)}>
                    + From question bank
                  </button>
                </div>
              </div>
            );
          })}
          {draft.sections.length > 0 && draft.sections.length < LETTERS.length && (
            <button type="button" className="aq-add-section" onClick={() => set('sections', [...draft.sections, blankSection('')])}>
              + Add Section {LETTERS[draft.sections.length]}
            </button>
          )}
        </section>

        <footer className="aq-builder-foot">
          <div className="aq-tally">
            <strong>{draft.questions.length}</strong> question{draft.questions.length === 1 ? '' : 's'}
            {writtenCount > 0 && ` (${draft.questions.length - writtenCount} multiple choice, ${writtenCount} structured)`} · <strong>{marksLabel(Math.round(total * 2) / 2)}</strong>
            {Number(draft.durationMinutes) > 0 && draft.questions.length > 0 && (
              <small> · about {perQuestion((Number(draft.durationMinutes) * 60) / draft.questions.length)} per question</small>
            )}
          </div>
          {showErrors && problems.length > 0 && (
            <ul className="aq-problems">
              {problems.slice(0, 6).map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
              {problems.length > 6 && <li>…and {problems.length - 6} more.</li>}
            </ul>
          )}
          <Banner error={action.error} />
          <div className="lp-actions">
            <button type="button" className="lp-primary" disabled={action.busy} onClick={() => save(true)}>
              {action.busy ? 'Saving…' : 'Save and send for approval'}
            </button>
            <button type="button" className="lp-outline" disabled={action.busy} onClick={() => save(false)}>
              Save draft
            </button>
            <button type="button" className="lp-outline" disabled={action.busy} onClick={onClose}>
              Cancel
            </button>
          </div>
          <small className="lp-muted">
            Students only see the paper after the Head of Programs approves it, and only between the opening and closing times.
            {writtenCount > 0 && ' Multiple-choice answers are marked automatically; you mark the structured answers from Results.'}
          </small>
        </footer>
      </div>
      {picking !== undefined && draft.courseId && (
        <BankPicker courseId={draft.courseId} courseLabel={courseLabel} onClose={() => setPicking(undefined)} onPick={(items) => addFromBank(items, picking)} />
      )}
    </LecturerDialog>
  );
}

// ------------------------------------------------------
// Lecturer page
// ------------------------------------------------------

type Tab = 'ALL' | 'DRAFTS' | 'PENDING_APPROVAL' | 'OPEN' | 'UPCOMING' | 'CLOSED' | 'ARCHIVED';

const TABS: { value: Tab; label: string; match: (row: Assessment) => boolean }[] = [
  { value: 'ALL', label: 'All', match: (row) => row.status !== 'ARCHIVED' },
  { value: 'DRAFTS', label: 'Drafts', match: (row) => row.status === 'DRAFT' || row.status === 'CHANGES_REQUESTED' },
  { value: 'PENDING_APPROVAL', label: 'Awaiting approval', match: (row) => row.status === 'PENDING_APPROVAL' },
  { value: 'OPEN', label: 'Open now', match: (row) => row.status === 'APPROVED' && row.phase === 'OPEN' },
  { value: 'UPCOMING', label: 'Scheduled', match: (row) => row.status === 'APPROVED' && row.phase === 'UPCOMING' },
  { value: 'CLOSED', label: 'Closed', match: (row) => row.status === 'APPROVED' && row.phase === 'CLOSED' },
  { value: 'ARCHIVED', label: 'Archived', match: (row) => row.status === 'ARCHIVED' },
];

function windowText(row: Assessment, now: number) {
  if (!now) return '';
  const opens = new Date(row.opensAt).getTime();
  const closes = new Date(row.closesAt).getTime();
  const span = (ms: number) => {
    const minutes = Math.round(ms / 60_000);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.round(minutes / 60);
    return hours < 48 ? `${hours} h` : `${Math.round(hours / 24)} days`;
  };
  if (now < opens) return `Opens in ${span(opens - now)}`;
  if (now < closes) return `Closes in ${span(closes - now)}`;
  return `Closed ${formatDateTime(row.closesAt)}`;
}

export function LiveLecturerAssessments({ scope }: { scope?: string } = {}) {
  const courses = useLoader(() => listCourseOfferings({ mine: true }));
  const papers = useLoader(() => listAssessments({ courseId: scope }), [scope]);
  const action = useAction();
  const { confirm, dialog } = useConfirm();
  const now = useNow(30_000);
  const [tab, setTab] = useState<Tab>('ALL');
  const [kind, setKind] = useState<AssessmentKind | ''>('');
  const [course, setCourse] = useState('');
  const [query, setQuery] = useState('');
  const [builder, setBuilder] = useState<PaperDraft | null>(null);
  const [preview, setPreview] = useState<AssessmentDetail | null>(null);
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [extending, setExtending] = useState<Assessment | null>(null);
  const [fixingKey, setFixingKey] = useState<AssessmentDetail | null>(null);
  const [view, setView] = useState<'papers' | 'bank'>('papers');

  const myCourses = useMemo(() => courses.data ?? [], [courses.data]);
  const rows = papers.data ?? [];
  const filtered = rows.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      (!course || row.courseId === course) &&
      `${row.title} ${row.course.code} ${row.course.title}`.toLowerCase().includes(query.toLowerCase()),
  );
  const visible = filtered.filter(TABS.find((item) => item.value === tab)!.match);

  const reload = () => void papers.reload();
  const run = async (work: () => Promise<unknown>, message: string) => {
    if (await action.run(work, message)) reload();
  };

  async function openEditor(row: Assessment) {
    await action.run(async () => setBuilder(draftFrom(await getAssessment(row.id))));
  }

  async function openPreview(row: Assessment) {
    await action.run(async () => setPreview(await getAssessment(row.id)));
  }

  async function openAnswerKey(row: Assessment) {
    await action.run(async () => setFixingKey(await getAssessment(row.id)));
  }

  async function print(row: Assessment, scheme: boolean) {
    await action.run(async () => printPaper(await getAssessment(row.id), { scheme }));
  }

  /** Starts a new paper from questions picked in the bank. */
  function paperFromBank(courseId: string, items: BankItem[], paperKind: AssessmentKind) {
    const draft = freshDraft(paperKind, courseId);
    const sectionFor = (type: QuestionType) => draft.sections.find((section) => (type === 'MCQ' ? /multiple/i.test(section.title) : /structured/i.test(section.title)))?.key ?? draft.sections[0]?.key ?? null;
    draft.questions = items.map((item) => draftOfBankItem(item, sectionFor(item.type)));
    if (draft.sections.length) draft.sections = draft.sections.filter((section) => draft.questions.some((question) => question.sectionKey === section.key));
    void markBankItemsUsed(items.map((item) => item.id)).catch(() => undefined);
    setBuilder(draft);
  }

  function startNew(paperKind: AssessmentKind) {
    setBuilder(freshDraft(paperKind, scope ?? (course || myCourses[0]?.id || '')));
  }

  const counts = {
    quizzes: rows.filter((row) => row.kind === 'QUIZ' && row.status !== 'ARCHIVED').length,
    exams: rows.filter((row) => row.kind === 'EXAM' && row.status !== 'ARCHIVED').length,
    pending: rows.filter((row) => row.status === 'PENDING_APPROVAL').length,
    open: rows.filter((row) => row.status === 'APPROVED' && row.phase === 'OPEN').length,
  };

  const newButtons = (
    <div className="aq-new-buttons">
      <button className="lp-primary" onClick={() => startNew('QUIZ')} disabled={!myCourses.length}>
        + New quiz
      </button>
      <button className="lp-outline" onClick={() => startNew('EXAM')} disabled={!myCourses.length}>
        + New exam
      </button>
    </div>
  );

  return (
    <div className={scope ? 'll-tab-body' : 'lp-page'}>
      {scope ? (
        <div className="ll-tab-intro">
          <div>
            <h2>Quizzes &amp; exams</h2>
            <p>Quizzes and exams for this course, with multiple-choice and structured questions. Students see them once they are approved.</p>
          </div>
          <div className="ll-tab-intro-actions">{newButtons}</div>
        </div>
      ) : (
        <>
          <h1>Quizzes &amp; Exams</h1>
          <LecturerHero
            eyebrow="ONLINE ASSESSMENT"
            title="Papers that mark themselves."
            copy="Build quizzes and exams from your question bank or write them fresh. Mix multiple-choice and structured questions in sections, print them for students sitting on paper, and send them for approval. Multiple-choice answers are marked the moment students submit."
            action={newButtons}
          />
        </>
      )}
      {!scope && (
        <div className="ll-tabs aq-view-tabs" role="tablist">
          <button className={view === 'papers' ? 'active' : ''} onClick={() => setView('papers')}>
            Papers
          </button>
          <button className={view === 'bank' ? 'active' : ''} onClick={() => setView('bank')}>
            Question bank
          </button>
        </div>
      )}
      {view === 'bank' && !scope ? (
        <QuestionBankWorkspace
          courses={myCourses}
          onUseInPaper={(courseId, items) => paperFromBank(courseId, items, items.some((item) => item.type === 'STRUCTURED') ? 'EXAM' : 'QUIZ')}
        />
      ) : (
      <>
      <LecturerStats
        items={[
          ['Quizzes', counts.quizzes],
          ['Exams', counts.exams],
          ['Awaiting approval', counts.pending],
          ['Open now', counts.open],
        ]}
      />
      {!scope &&
        (course ? (
          <SchemeCoverage courseId={course} compact />
        ) : (
          <p className="lp-muted">Pick a course to see how quizzes and exams count towards its grading scheme.</p>
        ))}
      <Banner
        notice={action.notice}
        error={action.error || papers.error || courses.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      <div className="lp-list-toolbar aq-toolbar">
        <div className="lp-tabs">
          {TABS.map((item) => {
            const count = filtered.filter(item.match).length;
            return (
              <button key={item.value} className={tab === item.value ? 'active' : ''} onClick={() => setTab(item.value)}>
                {item.label}
                {item.value !== 'ALL' && count > 0 && <em className="aq-tab-count">{count}</em>}
              </button>
            );
          })}
        </div>
        <div className="lp-filters">
          <select aria-label="Type" value={kind} onChange={(event) => setKind(event.target.value as AssessmentKind | '')}>
            <option value="">Quizzes and exams</option>
            <option value="QUIZ">Quizzes</option>
            <option value="EXAM">Exams</option>
          </select>
          {!scope && (
            <select aria-label="Course" value={course} onChange={(event) => setCourse(event.target.value)}>
              <option value="">All my courses</option>
              {myCourses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.code}
                </option>
              ))}
            </select>
          )}
          <input type="search" aria-label="Search papers" placeholder="Search papers" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>

      {papers.loading && !papers.data ? (
        <LoadingState label="Loading your papers…" />
      ) : !courses.loading && !myCourses.length ? (
        <EmptyState title="No courses assigned yet">Once the Head of Programs assigns you a course you can set quizzes and exams for it.</EmptyState>
      ) : visible.length ? (
        <div className="aq-grid">
          {visible.map((row) => (
            <PaperCard
              key={row.id}
              row={row}
              now={now}
              onEdit={() => openEditor(row)}
              onPreview={() => openPreview(row)}
              onResults={() => setResultsFor(row.id)}
              onExtend={() => setExtending(row)}
              onFixKey={() => openAnswerKey(row)}
              onSubmit={() => run(() => submitAssessment(row.id), `"${row.title}" was sent for approval.`)}
              onWithdraw={() => run(() => withdrawAssessment(row.id), `"${row.title}" is back in your drafts.`)}
              onDuplicate={() => run(() => duplicateAssessment(row.id), `A copy of "${row.title}" was added to your drafts.`)}
              onArchive={(archived) => run(() => archiveAssessment(row.id, archived), archived ? `"${row.title}" archived.` : `"${row.title}" restored.`)}
              onPrint={(scheme) => void print(row, scheme)}
              onRelease={() =>
                confirm({
                  title: 'Release marks?',
                  body: <p>Every student who sat “{row.title}” will see their score{row.showAnswers ? ', the correct answers and your explanations' : ''}.</p>,
                  confirmLabel: 'Release marks',
                  onConfirm: () => run(() => releaseAssessmentResults(row.id), 'Marks released to students.'),
                })
              }
              onDelete={() =>
                confirm({
                  title: 'Delete this paper?',
                  body: <p>“{row.title}” and its {row._count.questions} questions will be removed. This can&apos;t be undone.</p>,
                  confirmLabel: 'Delete',
                  danger: true,
                  onConfirm: () => run(() => deleteAssessment(row.id), 'Paper deleted.'),
                })
              }
            />
          ))}
        </div>
      ) : (
        <EmptyState title={rows.length ? 'Nothing here' : 'No quizzes or exams yet'} action={!rows.length ? newButtons : undefined}>
          {rows.length ? 'Try another tab or filter.' : 'Create your first quiz or exam, from scratch or from your question bank.'}
        </EmptyState>
      )}

      {!scope && (
        <LecturerNote title="How approval works">
          Send a paper for approval when it&apos;s ready. The Head of Programs checks it and either approves it or returns it with comments. Approved papers appear to
          enrolled students between the opening and closing times you set.
        </LecturerNote>
      )}
      </>
      )}

      {builder && (
        <PaperBuilder
          initial={builder}
          courses={myCourses}
          lockedCourse={scope}
          onClose={() => setBuilder(null)}
          onSaved={(message) => {
            setBuilder(null);
            action.setNotice(message);
            setTab(message.includes('approval') ? 'PENDING_APPROVAL' : 'DRAFTS');
            reload();
          }}
        />
      )}
      {preview && (
        <LecturerDialog label="Paper preview" onClose={() => setPreview(null)} wide>
          <div className="aq-preview-head">
            <KindBadge kind={preview.kind} /> <AssessmentPill item={preview} />
            <h2>{preview.title}</h2>
            {preview.instructions && <p className="lp-muted">{preview.instructions}</p>}
          </div>
          {preview.reviewNote && (
            <p className={`aq-callout${preview.status === 'CHANGES_REQUESTED' ? ' warn' : ''}`}>
              <strong>Head of Programs:</strong> {preview.reviewNote}
            </p>
          )}
          <PaperFacts item={preview} />
          <PrintButtons paper={preview} />
          <PaperPreview paper={preview} />
        </LecturerDialog>
      )}
      {resultsFor && <ResultsDialog assessmentId={resultsFor} onClose={() => setResultsFor(null)} onRelease={reload} />}
      {extending && (
        <ExtendDialog
          row={extending}
          onClose={() => setExtending(null)}
          onSave={async (closesAt) => {
            if (await action.run(() => extendAssessment(extending.id, closesAt), 'Closing time updated.')) {
              setExtending(null);
              reload();
            }
          }}
        />
      )}
      {fixingKey && (
        <AnswerKeyDialog
          paper={fixingKey}
          onClose={() => setFixingKey(null)}
          onSaved={(message) => {
            setFixingKey(null);
            action.setNotice(message);
            reload();
          }}
        />
      )}
      {dialog}
    </div>
  );
}

/** Lets the author correct the right answers of a paper that can no longer be edited; every handed-in attempt is re-marked. */
function AnswerKeyDialog({ paper, onClose, onSaved }: { paper: AssessmentDetail; onClose: () => void; onSaved: (message: string) => void }) {
  const original = useMemo(
    () => Object.fromEntries(paper.questions.map((question) => [question.id, question.choices.find((choice) => choice.isCorrect)?.id ?? ''])),
    [paper],
  );
  const [key, setKey] = useState<Record<string, string>>(original);
  const action = useAction();
  const changed = paper.questions.filter((question) => key[question.id] !== original[question.id]);
  const attempts = paper._count.attempts;

  async function save() {
    let message = '';
    const ok = await action.run(async () => {
      const result = await updateAnswerKey(
        paper.id,
        changed.map((question) => ({ questionId: question.id, choiceId: key[question.id]! })),
      );
      message =
        `Answer key updated: ${result.changedQuestions} question${result.changedQuestions === 1 ? '' : 's'} changed` +
        (result.remarkedAttempts ? `, ${result.remarkedAttempts} attempt${result.remarkedAttempts === 1 ? '' : 's'} re-marked.` : '.');
    });
    if (ok) onSaved(message);
  }

  return (
    <LecturerDialog label="Check the answer key" onClose={onClose} wide>
      <div className="aq-preview-head">
        <KindBadge kind={paper.kind} />
        <h2>Check the answer key</h2>
        <p className="lp-muted">
          “{paper.title}” is marked against the answers ticked below. If one is wrong, tick the right one and save
          {attempts ? `. The ${attempts} attempt${attempts === 1 ? '' : 's'} already handed in will be re-marked straight away.` : '.'}
        </p>
      </div>
      <Banner error={action.error} />
      <ol className="aq-key-list">
        {paper.questions.map((question, index) => (
          <li key={question.id} className={key[question.id] !== original[question.id] ? 'changed' : ''}>
            <div className="aq-q-label">
              <span>Question {index + 1}</span>
              <span>{marksLabel(question.marks)}</span>
            </div>
            <p>{question.text}</p>
            <ul className="aq-choice-editor">
              {question.choices.map((choice, choiceIndex) => {
                const ticked = key[question.id] === choice.id;
                return (
                  <li key={choice.id} className={ticked ? 'correct' : ''}>
                    <label className="aq-correct aq-key-choice">
                      <input
                        type="radio"
                        name={`key-${question.id}`}
                        checked={ticked}
                        onChange={() => setKey((current) => ({ ...current, [question.id]: choice.id }))}
                      />
                      <b>{LETTERS[choiceIndex]}</b>
                      <span>{choice.text}</span>
                    </label>
                    {ticked && <em>{original[question.id] === choice.id ? 'Correct' : 'New answer'}</em>}
                  </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ol>
      <div className="lp-actions aq-key-footer">
        <span className="lp-muted">
          {changed.length ? `${changed.length} answer${changed.length === 1 ? '' : 's'} changed` : 'No changes yet'}
        </span>
        <button className="lp-primary" disabled={!changed.length || action.busy} onClick={save}>
          {action.busy ? 'Saving…' : attempts ? 'Save and re-mark' : 'Save answer key'}
        </button>
        <button type="button" className="lp-outline" onClick={onClose}>
          Cancel
        </button>
      </div>
    </LecturerDialog>
  );
}

function ExtendDialog({ row, onClose, onSave }: { row: Assessment; onClose: () => void; onSave: (closesAt: string) => void }) {
  const [value, setValue] = useState(toLocalInput(row.closesAt));
  return (
    <LecturerDialog label="Change closing time" onClose={onClose}>
      <h2>Change the closing time</h2>
      <p className="lp-muted">
        “{row.title}” currently closes {formatDateTime(row.closesAt)}. Students already sitting keep their own timer.
      </p>
      <form
        className="lp-form"
        onSubmit={(event) => {
          event.preventDefault();
          onSave(fromLocalInput(value));
        }}
      >
        <label>
          New closing time
          <input type="datetime-local" required value={value} onChange={(event) => setValue(event.target.value)} />
        </label>
        <div className="lp-actions">
          <button className="lp-primary">Save</button>
          <button type="button" className="lp-outline" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}

function PaperCard({
  row,
  now,
  onEdit,
  onPreview,
  onResults,
  onExtend,
  onFixKey,
  onSubmit,
  onWithdraw,
  onDuplicate,
  onArchive,
  onRelease,
  onDelete,
  onPrint,
}: {
  row: Assessment;
  now: number;
  onEdit: () => void;
  onPreview: () => void;
  onResults: () => void;
  onExtend: () => void;
  onFixKey: () => void;
  onSubmit: () => void;
  onWithdraw: () => void;
  onDuplicate: () => void;
  onArchive: (archived: boolean) => void;
  onRelease: () => void;
  onDelete: () => void;
  onPrint: (scheme: boolean) => void;
}) {
  const toMark = row.stats.toMark ?? 0;
  const editable = row.status === 'DRAFT' || row.status === 'CHANGES_REQUESTED';
  const approved = row.status === 'APPROVED';
  const sat = row.stats.studentsSubmitted;
  const eligible = row.stats.eligibleStudents;
  const actions: ReactNode[] = [];
  if (editable) {
    actions.push(
      <button key="edit" className="lp-primary" onClick={onEdit}>
        Edit
      </button>,
      <button key="submit" className="lp-outline" onClick={onSubmit} disabled={!row._count.questions}>
        Send for approval
      </button>,
    );
  }
  if (row.status === 'PENDING_APPROVAL') actions.push(<button key="withdraw" className="lp-outline" onClick={onWithdraw}>Withdraw</button>);
  if (approved || row.status === 'ARCHIVED')
    actions.push(
      <button key="results" className="lp-primary" onClick={onResults}>
        {toMark ? `Mark ${toMark} script${toMark === 1 ? '' : 's'}` : 'Results'}
      </button>,
    );
  if (approved && row.phase !== 'CLOSED') actions.push(<button key="extend" className="lp-outline" onClick={onExtend}>Change closing time</button>);
  if (approved && row.phase !== 'CLOSED')
    actions.push(
      <a key="invigilate" className="lp-outline" href={invigilateHref(row.id)}>
        Invigilate live
      </a>,
    );
  if (approved && row.phase === 'CLOSED') actions.push(<button key="extend" className="lp-outline" onClick={onExtend}>Reopen</button>);
  if (approved && !row.resultsVisible && row._count.attempts > 0) actions.push(<button key="release" className="lp-outline" onClick={onRelease}>Release marks</button>);

  return (
    <article className={`aq-card ${row.kind === 'EXAM' ? 'exam' : 'quiz'}`}>
      <div className="aq-card-top">
        <KindBadge kind={row.kind} />
        <AssessmentPill item={row} />
      </div>
      <h3>{row.title}</h3>
      <p className="aq-card-course">
        {row.course.code} · {row.course.title}
      </p>
      <ul className="aq-card-meta">
        <li>
          <strong>{row._count.questions}</strong> questions
        </li>
        <li>
          <strong>{row.totalMarks}</strong> marks
        </li>
        <li>{minutesLabel(row.durationMinutes)}</li>
        <li>{row.maxAttempts === 1 ? '1 attempt' : `${row.maxAttempts} attempts`}</li>
      </ul>
      <p className="aq-window">
        <span aria-hidden="true">🗓</span> {approved ? windowText(row, now) || formatDateTime(row.opensAt) : `${formatDateTime(row.opensAt)} → ${formatDateTime(row.closesAt)}`}
      </p>
      {row.status === 'CHANGES_REQUESTED' && row.reviewNote && (
        <p className="aq-callout warn">
          <strong>Changes requested:</strong> {row.reviewNote}
        </p>
      )}
      {row.status === 'PENDING_APPROVAL' && <p className="aq-callout">Waiting for the Head of Programs. Sent {formatDateTime(row.submittedAt)}.</p>}
      {(approved || row.status === 'ARCHIVED') && (
        <div className="aq-progress">
          <div>
            <span>
              {sat} of {eligible} sat it
            </span>
            <span>{row.stats.averagePercent === null ? 'No scores yet' : `Average ${row.stats.averagePercent}%`}</span>
          </div>
          <Meter value={eligible ? (sat / eligible) * 100 : 0} />
          {!row.resultsVisible && row._count.attempts > 0 && <small>Marks not yet released to students</small>}
          {toMark > 0 && (
            <small className="aq-to-mark-note">
              ✎ {toMark} script{toMark === 1 ? '' : 's'} with written answers to mark
            </small>
          )}
        </div>
      )}
      <div className="aq-card-actions">
        {actions}
        <details className="aq-more">
          <summary aria-label="More actions">⋯</summary>
          <div>
            <button onClick={onPreview}>Preview paper</button>
            <button onClick={() => onPrint(false)}>Print / PDF question paper</button>
            <button onClick={() => onPrint(true)}>Print / PDF marking scheme</button>
            {!editable && <button onClick={onFixKey}>Check / fix answer key</button>}
            <button onClick={onDuplicate}>Duplicate</button>
            {row.status !== 'ARCHIVED' && row.status !== 'PENDING_APPROVAL' && <button onClick={() => onArchive(true)}>Archive</button>}
            {row.status === 'ARCHIVED' && <button onClick={() => onArchive(false)}>Restore</button>}
            {row._count.attempts === 0 && (
              <button className="danger" onClick={onDelete}>
                Delete
              </button>
            )}
          </div>
        </details>
      </div>
    </article>
  );
}

// ------------------------------------------------------
// Head of Programs: approval queue
// ------------------------------------------------------

type ReviewTab = 'PENDING_APPROVAL' | 'CHANGES_REQUESTED' | 'APPROVED' | 'ALL';

export function LiveAssessmentApprovals() {
  const papers = useLoader(() => listAssessments());
  const action = useAction();
  const [tab, setTab] = useState<ReviewTab>('PENDING_APPROVAL');
  const [kind, setKind] = useState<AssessmentKind | ''>('');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<AssessmentDetail | null>(null);
  const [resultsFor, setResultsFor] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const rows = (papers.data ?? []).filter((row) => row.status !== 'DRAFT');
  const filtered = rows.filter(
    (row) =>
      (!kind || row.kind === kind) &&
      `${row.title} ${row.course.code} ${fullName(row.createdBy)}`.toLowerCase().includes(query.toLowerCase()),
  );
  const visible = filtered
    .filter((row) => tab === 'ALL' || row.status === tab)
    .sort((a, b) => (a.submittedAt ?? a.updatedAt).localeCompare(b.submittedAt ?? b.updatedAt));
  const count = (status: ReviewTab) => rows.filter((row) => status === 'ALL' || row.status === status).length;

  async function review(row: Assessment) {
    setNote('');
    await action.run(async () => setOpen(await getAssessment(row.id)));
  }

  async function decide(approve: boolean) {
    if (!open) return;
    if (!approve && note.trim().length < 3) {
      action.setError('Tell the lecturer what needs to change.');
      return;
    }
    const ok = await action.run(
      () => (approve ? approveAssessment(open.id, note.trim()) : requestAssessmentChanges(open.id, note.trim())),
      approve ? `“${open.title}” approved. Students will see it from ${formatDateTime(open.opensAt)}.` : `“${open.title}” returned to ${fullName(open.createdBy)} with your comments.`,
    );
    if (ok) {
      setOpen(null);
      void papers.reload();
    }
  }

  return (
    <div className="lp-page sa-page">
      <h1>Exam Approval</h1>
      <LecturerHero
        eyebrow="ASSESSMENT QUALITY"
        title="Check every paper before students see it."
        copy="Lecturers send quizzes and exams here. Review the sections, questions, marks, answer key and marking guides, then approve or return them with comments."
      />
      <LecturerStats
        items={[
          ['Awaiting approval', count('PENDING_APPROVAL')],
          ['Returned for changes', count('CHANGES_REQUESTED')],
          ['Approved', count('APPROVED')],
          ['Exams waiting', rows.filter((row) => row.kind === 'EXAM' && row.status === 'PENDING_APPROVAL').length],
        ]}
      />
      <Banner
        notice={action.notice}
        error={(!open && action.error) || papers.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      <div className="lp-list-toolbar aq-toolbar">
        <div className="lp-tabs">
          {(
            [
              ['PENDING_APPROVAL', 'Awaiting approval'],
              ['CHANGES_REQUESTED', 'Returned'],
              ['APPROVED', 'Approved'],
              ['ALL', 'All'],
            ] as const
          ).map(([value, label]) => (
            <button key={value} className={tab === value ? 'active' : ''} onClick={() => setTab(value)}>
              {label}
              {value === 'PENDING_APPROVAL' && count(value) > 0 && <em className="aq-tab-count">{count(value)}</em>}
            </button>
          ))}
        </div>
        <div className="lp-filters">
          <select aria-label="Type" value={kind} onChange={(event) => setKind(event.target.value as AssessmentKind | '')}>
            <option value="">Quizzes and exams</option>
            <option value="QUIZ">Quizzes</option>
            <option value="EXAM">Exams</option>
          </select>
          <input type="search" aria-label="Search papers" placeholder="Search title, course or lecturer" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
      </div>

      {papers.loading && !papers.data ? (
        <LoadingState label="Loading papers…" />
      ) : visible.length ? (
        <section className="lp-panel">
          <LecturerTable headings={['Paper', 'Course', 'Lecturer', 'Questions', 'Window', 'Status', '']}>
            {visible.map((row) => (
              <tr key={row.id}>
                <td>
                  <KindBadge kind={row.kind} /> <strong>{row.title}</strong>
                  <small>Sent {formatDateTime(row.submittedAt ?? row.updatedAt)}</small>
                </td>
                <td>{row.course.code}</td>
                <td>{fullName(row.createdBy)}</td>
                <td>
                  {row._count.questions} · {row.totalMarks} marks
                  <small>{minutesLabel(row.durationMinutes)}</small>
                </td>
                <td>
                  {formatDateTime(row.opensAt)}
                  <small>to {formatDateTime(row.closesAt)}</small>
                </td>
                <td>
                  <AssessmentPill item={row} />
                </td>
                <td>
                  {row.status === 'PENDING_APPROVAL' ? (
                    <button className="lp-primary" onClick={() => review(row)}>
                      Review →
                    </button>
                  ) : row.status === 'APPROVED' || row.status === 'ARCHIVED' ? (
                    <span className="lp-actions">
                      <button className="lp-link" onClick={() => setResultsFor(row.id)}>
                        Results →
                      </button>
                      {row.status === 'APPROVED' && (
                        <a className="lp-outline" href={invigilateHref(row.id, 'head-of-programs')}>
                          Invigilate live
                        </a>
                      )}
                    </span>
                  ) : (
                    <button className="lp-link" onClick={() => review(row)}>
                      View →
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </LecturerTable>
        </section>
      ) : (
        <EmptyState title={tab === 'PENDING_APPROVAL' ? 'Nothing waiting for you' : 'No papers here'}>
          {tab === 'PENDING_APPROVAL' ? 'Papers appear here when a lecturer sends a quiz or exam for approval.' : 'Try another tab.'}
        </EmptyState>
      )}

      {open && (
        <LecturerDialog label={`Review ${KIND_LABELS[open.kind].toLowerCase()}`} onClose={() => setOpen(null)} wide>
          <div className="aq-preview-head">
            <KindBadge kind={open.kind} /> <AssessmentPill item={open} />
            <h2>{open.title}</h2>
            {open.instructions && <p className="lp-muted">{open.instructions}</p>}
          </div>
          <PaperFacts item={open} />
          <PrintButtons paper={open} />
          <ReviewChecks paper={open} />
          <h3 className="aq-section-title">Questions and answer key</h3>
          <PaperPreview paper={open} />
          {open.status === 'PENDING_APPROVAL' ? (
            <div className="aq-decision">
              <label>
                Comments for {fullName(open.createdBy)}
                <textarea rows={3} value={note} maxLength={2000} placeholder="Required when returning the paper; optional when approving." onChange={(event) => setNote(event.target.value)} />
              </label>
              <Banner error={action.error} />
              <div className="lp-actions">
                <button className="lp-primary" disabled={action.busy} onClick={() => decide(true)}>
                  ✓ Approve and publish
                </button>
                <button className="lp-outline" disabled={action.busy} onClick={() => decide(false)}>
                  Return for changes
                </button>
              </div>
            </div>
          ) : (
            open.reviewNote && (
              <p className="aq-callout">
                <strong>Your comments:</strong> {open.reviewNote}
              </p>
            )
          )}
        </LecturerDialog>
      )}
      {resultsFor && <ResultsDialog assessmentId={resultsFor} onClose={() => setResultsFor(null)} />}
    </div>
  );
}

/** Quick quality checks to help the reviewer. */
function ReviewChecks({ paper }: { paper: AssessmentDetail }) {
  const now = useNow(60_000);
  const mcq = paper.questions.filter((question) => question.type !== 'STRUCTURED');
  const written = paper.questions.filter((question) => question.type === 'STRUCTURED');
  const keys = mcq.map((question) => question.choices.findIndex((choice) => choice.isCorrect));
  const letters = keys.map((index) => LETTERS[index] ?? '?');
  const spread = new Set(letters).size;
  const minutes = paper.durationMinutes ?? 0;
  const checks: [boolean, string][] = [
    [
      paper.questions.length > 0,
      `${paper.questions.length} questions worth ${marksLabel(paper.totalMarks)}${written.length ? ` (${mcq.length} multiple choice, ${written.length} structured)` : ''}${paper.sections?.length ? ` in ${paper.sections.length} section${paper.sections.length === 1 ? '' : 's'}` : ''}`,
    ],
    ...(written.length
      ? ([[written.every((question) => question.answerGuide?.trim()), written.every((question) => question.answerGuide?.trim()) ? 'Every structured question has a marking guide' : 'Some structured questions have no marking guide']] as [boolean, string][])
      : []),
  ];
  if (mcq.length)
    checks.push([
      mcq.length < 4 || spread > 1,
      spread > 1 ? `Correct answers are spread over ${spread} letters (${letters.join(' ')})` : `Every correct answer is ${letters[0]}${paper.shuffleChoices ? ' (choices are shuffled for students)' : ''}`,
    ]);
  checks.push(
    [paper.kind !== 'EXAM' || minutes > 0, minutes ? `${minutes} minutes, about ${perQuestion((minutes * 60) / Math.max(1, paper.questions.length))} per question` : 'No time limit'],
    [!now || new Date(paper.closesAt).getTime() > now, now && new Date(paper.closesAt).getTime() <= now ? 'The closing time has already passed' : `Closes ${formatDateTime(paper.closesAt)}`],
    [mcq.every((question) => question.explanation), mcq.every((question) => question.explanation) ? 'Every multiple-choice question has an explanation' : 'Some multiple-choice questions have no explanation'],
  );
  return (
    <ul className="aq-checks">
      {checks.map(([ok, text]) => (
        <li key={text} className={ok ? 'ok' : 'warn'}>
          <span aria-hidden="true">{ok ? '✓' : '!'}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}

