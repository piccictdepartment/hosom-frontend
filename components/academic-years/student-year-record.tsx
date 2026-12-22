'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Banner, EmptyState, LoadingState, StatusPill, useLoader } from '@/components/learning/shared';
import { MaterialThumb } from '@/components/learning/material-thumb';
import { MATERIAL_TYPE_LABELS, formatDate, formatDateTime, fullName } from '@/lib/learning-api';
import { portalHref } from '@/lib/demo-data';
import { formatDuration } from '@/lib/thumbnails';
import {
  getMyYearRecord,
  plural,
  type CourseOutcome,
  type RecordCourse,
  type RecordSummary,
  type RecordWorkState,
  type StudentYearRecord,
} from '@/lib/academic-years-api';

const COURSE_KEY = 'hosom:student-course';

const WORK_STATE: Record<RecordWorkState, [string, string]> = {
  GRADED: ['COMPLETED', 'Graded'],
  AWAITING_RESULT: ['PENDING', 'Awaiting result'],
  MISSED: ['FAILED', 'Missed'],
  OPEN: ['LIVE', 'Open now'],
  LATE_OPEN: ['LATE', 'Late submission open'],
  UPCOMING: ['UPCOMING', 'Upcoming'],
};

const OUTCOME: Record<CourseOutcome, [string, string]> = {
  PASS: ['COMPLETED', 'Passed'],
  FAIL: ['FAILED', 'Not passed'],
  PROVISIONAL: ['PENDING', 'Provisional'],
  IN_PROGRESS: ['SCHEDULED', 'In progress'],
  NO_MARKS: ['', 'No marks'],
};

/** Letter grades are only shown once a result is final; until then the percentage speaks for itself. */
const finalGrade = (result: RecordCourse['result']) => (result.outcome === 'PASS' || result.outcome === 'FAIL' ? result.grade : null);

const pct = (value: number | null | undefined) => (value === null || value === undefined ? '—' : `${Math.round(value * 10) / 10}%`);

function tone(percent: number | null | undefined) {
  if (percent === null || percent === undefined) return 'none';
  if (percent >= 75) return 'top';
  if (percent >= 50) return 'good';
  if (percent >= 40) return 'edge';
  return 'low';
}

function openInLearningSpace(courseId: string) {
  window.sessionStorage.setItem(COURSE_KEY, courseId);
}

/** A circular gauge for a percentage, with the grade in the middle. */
function ScoreRing({ percent, grade, size = 'md', caption }: { percent: number | null; grade?: string | null; size?: 'sm' | 'md' | 'lg'; caption?: string }) {
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const filled = percent === null ? 0 : Math.max(0, Math.min(100, percent)) / 100;
  return (
    <div className={`yr-ring ${size} ${tone(percent)}`} role="img" aria-label={percent === null ? 'No marks yet' : `${pct(percent)}${grade ? `, grade ${grade}` : ''}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="track" cx="50" cy="50" r={radius} />
        <circle className="value" cx="50" cy="50" r={radius} strokeDasharray={`${circumference * filled} ${circumference}`} />
      </svg>
      <span>
        <strong>{grade ?? (percent === null ? '—' : Math.round(percent))}</strong>
        <small>{percent === null ? 'no marks' : grade ? pct(percent) : caption ?? '%'}</small>
      </span>
    </div>
  );
}

function Meter({ label, value, total, note, warn }: { label: string; value: number; total: number; note?: string; warn?: boolean }) {
  const share = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="yr-meter">
      <div>
        <span>{label}</span>
        <strong>{total ? `${value} / ${total}` : '—'}</strong>
      </div>
      <div className="yr-meter-bar" aria-hidden="true">
        <span style={{ width: `${share}%` }} />
      </div>
      {note && <small className={warn ? 'warn' : ''}>{note}</small>}
    </div>
  );
}

function SummaryMeters({ summary }: { summary: RecordSummary }) {
  return (
    <div className="yr-meters">
      <Meter label="Credits earned" value={summary.creditsEarned} total={summary.credits} note={plural(summary.courses, 'course')} />
      <Meter
        label="Assignments handed in"
        value={summary.assignments.submitted}
        total={summary.assignments.total}
        note={summary.assignments.missed ? `${summary.assignments.missed} missed` : undefined}
        warn
      />
      <Meter
        label="Quizzes & exams sat"
        value={summary.assessments.taken}
        total={summary.assessments.total}
        note={summary.assessments.missed ? `${summary.assessments.missed} missed` : undefined}
        warn
      />
      <Meter label="Materials completed" value={summary.materials.completed} total={summary.materials.total} />
      <Meter label="Live classes attended" value={summary.attendance.attended} total={summary.attendance.held} />
    </div>
  );
}

function Highlights({ record }: { record: StudentYearRecord }) {
  const courses = record.terms.flatMap((term) => term.courses);
  const ranked = courses.filter((row) => row.result.percent !== null).sort((a, b) => (b.result.percent ?? 0) - (a.result.percent ?? 0));
  const best = ranked.length > 1 ? ranked[0] : null;
  const weakest = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  const missed = record.summary.assignments.missed + record.summary.assessments.missed;
  const waiting = courses.reduce((sum, row) => sum + row.result.pendingItems, 0);
  const todo = courses.reduce((sum, row) => sum + row.result.outstandingItems, 0);
  const items: [string, string, ReactNode][] = [];
  if (best) items.push(['best', '★', <>Best result: <strong>{best.course.code}</strong> at {pct(best.result.percent)}</>]);
  if (weakest && (weakest.result.percent ?? 0) < 50) items.push(['focus', '↗', <>Needs attention: <strong>{weakest.course.code}</strong> at {pct(weakest.result.percent)}</>]);
  if (todo) items.push(['todo', '◷', <><strong>{todo}</strong> {todo === 1 ? 'piece of work is' : 'pieces of work are'} still open</>]);
  if (waiting) items.push(['wait', '…', <><strong>{waiting}</strong> awaiting marks from your lecturers</>]);
  if (missed) items.push(['missed', '!', <><strong>{missed}</strong> missed {missed === 1 ? 'deadline counts' : 'deadlines count'} as zero</>]);
  if (!items.length) return null;
  return (
    <ul className="yr-highlights">
      {items.map(([key, icon, text]) => (
        <li key={key} className={key}>
          <span aria-hidden="true">{icon}</span>
          <p>{text}</p>
        </li>
      ))}
    </ul>
  );
}

// ------------------------------------------------------------------ course record tabs

type CourseTab = 'results' | 'assignments' | 'assessments' | 'materials' | 'classes';

function ResultsTab({ row, record }: { row: RecordCourse; record: StudentYearRecord }) {
  const graded = [
    ...row.assignments.filter((item) => item.state === 'GRADED' || item.state === 'MISSED').map((item) => ({
      id: item.id,
      kind: 'Assignment',
      title: item.title,
      date: item.deadline,
      percent: item.state === 'MISSED' ? 0 : item.percent,
      missed: item.state === 'MISSED',
      detail: item.state === 'MISSED' ? 'Not handed in' : `${item.mark} / ${item.totalMarks}`,
    })),
    ...row.assessments.filter((item) => item.state === 'GRADED' || item.state === 'MISSED').map((item) => ({
      id: item.id,
      kind: item.kind === 'EXAM' ? 'Exam' : 'Quiz',
      title: item.title,
      date: item.closesAt,
      percent: item.state === 'MISSED' ? 0 : item.percent,
      missed: item.state === 'MISSED',
      detail: item.state === 'MISSED' ? 'Not attempted' : `${item.score} / ${item.totalMarks}`,
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const { result } = row;

  return (
    <div className="yr-results">
      <div className="yr-breakdown">
        <div className="yr-breakdown-ring">
          <ScoreRing percent={result.percent} grade={finalGrade(result)} size="lg" />
          <div>
            <StatusPill status={OUTCOME[result.outcome][0]} label={OUTCOME[result.outcome][1]} />
            <p>
              {result.percent === null
                ? 'No marked work yet. Your result appears as soon as a lecturer publishes a mark or a quiz result is released.'
                : `${finalGrade(result) ? `${result.gradeLabel} · ` : ''}Based on ${plural(result.gradedItems, 'marked item')}${
                    result.outcome === 'PROVISIONAL' ? '. This can still change while work is open or awaiting marks.' : '.'
                  }`}
            </p>
          </div>
        </div>
        <div className="yr-components">
          {[
            ['Assignments', result.assignments, result.scheme?.assignmentsWeight],
            ['Quizzes', result.quizzes ?? null, result.scheme?.quizzesWeight],
            ['Exams', result.exams ?? null, result.scheme?.examsWeight],
          ].map(([label, part, weight]) => {
            const value = part as RecordCourse['result']['assignments'];
            if (weight === 0) return null;
            return (
              <div key={label as string} className={`yr-component ${tone(value?.percent)}`}>
                <span>
                  {label as string}
                  {typeof weight === 'number' ? ` · ${weight}%` : ''}
                </span>
                <strong>{value ? pct(value.percent) : '—'}</strong>
                <div className="yr-meter-bar" aria-hidden="true">
                  <span style={{ width: `${value?.percent ?? 0}%` }} />
                </div>
                <small>{value ? plural(value.count, 'item') : 'Nothing marked yet'}</small>
              </div>
            );
          })}
          <div className={`yr-component ${tone(result.attendance?.rate)}`}>
            <span>Attendance</span>
            <strong>{result.attendance ? `${result.attendance.rate}%` : '—'}</strong>
            <div className="yr-meter-bar" aria-hidden="true">
              <span style={{ width: `${result.attendance?.rate ?? 0}%` }} />
            </div>
            <small>{result.attendance ? `${result.attendance.attended} of ${plural(result.attendance.held, 'class')}` : 'No classes held'}</small>
          </div>
        </div>
      </div>

      {graded.length > 0 && (
        <ol className="yr-graded">
          {graded.map((item) => (
            <li key={`${item.kind}-${item.id}`} className={item.missed ? 'missed' : tone(item.percent)}>
              <span className="yr-graded-kind">{item.kind}</span>
              <div>
                <strong>{item.title}</strong>
                <small>
                  {formatDate(item.date)} · {item.detail}
                </small>
              </div>
              <div className="yr-meter-bar" aria-hidden="true">
                <span style={{ width: `${item.percent ?? 0}%` }} />
              </div>
              <b>{pct(item.percent)}</b>
            </li>
          ))}
        </ol>
      )}
      {(result.pendingItems > 0 || result.outstandingItems > 0) && (
        <p className="yr-footnote">
          {result.pendingItems > 0 && `${plural(result.pendingItems, 'item')} awaiting marks. `}
          {result.outstandingItems > 0 && `${plural(result.outstandingItems, 'item')} still open. `}
          The overall mark follows this course&apos;s grading scheme: assignments, quizzes and exams are averaged in their own parts, then weighted. Missed deadlines count as zero.
        </p>
      )}
      <p className="yr-footnote">
        Grades: {record.gradeBands.map((band) => `${band.grade} ${band.min}%+`).join(' · ')}. Pass mark {record.passMark}%.
      </p>
    </div>
  );
}

function AssignmentsTab({ row }: { row: RecordCourse }) {
  if (!row.assignments.length) return <p className="yr-none">No assignments were set for you in this course this term.</p>;
  return (
    <ul className="yr-work">
      {row.assignments.map((item) => {
        const [status, label] = WORK_STATE[item.state];
        return (
          <li key={item.id} className={`state-${item.state.toLowerCase()}`}>
            <div className="yr-work-main">
              <strong>{item.title}</strong>
              <small>
                Due {formatDateTime(item.deadline)} · {item.totalMarks} marks
                {item.submittedAt ? ` · handed in ${formatDateTime(item.submittedAt)}${item.isLate ? ' (late)' : ''}` : ''}
              </small>
              {item.feedback && <blockquote>“{item.feedback}”</blockquote>}
            </div>
            <div className="yr-work-side">
              <StatusPill status={status} label={label} />
              {item.mark !== null && (
                <span className={`yr-score ${tone(item.percent)}`}>
                  {item.mark}/{item.totalMarks} <em>{pct(item.percent)}</em>
                </span>
              )}
              {(item.state === 'OPEN' || item.state === 'LATE_OPEN') && (
                <Link href={portalHref('student', 'Learning Space')} onClick={() => openInLearningSpace(row.course.id)} className="yr-link">
                  Hand it in →
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function AssessmentsTab({ row }: { row: RecordCourse }) {
  if (!row.assessments.length) return <p className="yr-none">No quizzes or exams were set for this course this term.</p>;
  return (
    <ul className="yr-work">
      {row.assessments.map((item) => {
        const [status, label] = WORK_STATE[item.state];
        return (
          <li key={item.id} className={`state-${item.state.toLowerCase()}`}>
            <span className={`yr-kind ${item.kind.toLowerCase()}`}>{item.kind === 'EXAM' ? 'Exam' : 'Quiz'}</span>
            <div className="yr-work-main">
              <strong>{item.title}</strong>
              <small>
                {formatDateTime(item.opensAt)} – {formatDateTime(item.closesAt)} · {item.totalMarks} marks
                {item.attempts ? ` · ${plural(item.attempts, 'attempt')} of ${item.maxAttempts}` : ''}
                {item.passMark !== null ? ` · pass ${item.passMark}%` : ''}
              </small>
            </div>
            <div className="yr-work-side">
              <StatusPill status={status} label={label} />
              {item.percent !== null && (
                <span className={`yr-score ${tone(item.percent)}`}>
                  {item.score}/{item.totalMarks} <em>{pct(item.percent)}</em>
                  {item.passed !== null && <i className={item.passed ? 'pass' : 'fail'}>{item.passed ? 'Passed' : 'Below pass mark'}</i>}
                </span>
              )}
              {item.bestAttemptId && (
                <Link href={`/portal/student/quizzes-and-exams/review/${item.bestAttemptId}`} className="yr-link">
                  Review answers →
                </Link>
              )}
              {(item.state === 'OPEN' || item.state === 'UPCOMING') && (
                <Link href={portalHref('student', 'Quizzes & Exams')} className="yr-link">
                  {item.state === 'OPEN' ? 'Sit it now →' : 'See details →'}
                </Link>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function MaterialsTab({ row }: { row: RecordCourse }) {
  if (!row.materials.length) return <p className="yr-none">No learning materials were shared in this course this term.</p>;
  return (
    <>
      <div className="yr-materials">
        {row.materials.map((item) => (
          <article key={item.id} className={`yr-material${item.completedAt ? ' done' : ''}${item.available ? '' : ' gone'}`}>
            <MaterialThumb material={{ ...item, url: null, mimeType: null }} done={Boolean(item.completedAt)} size="large" />
            <div>
              <strong title={item.title}>{item.title}</strong>
              <small>
                {MATERIAL_TYPE_LABELS[item.type] ?? item.type}
                {item.durationSeconds ? ` · ${formatDuration(item.durationSeconds)}` : ''}
                {item.pageCount ? ` · ${plural(item.pageCount, 'page')}` : ''}
              </small>
              <small>
                {item.completedAt ? `✓ Completed ${formatDate(item.completedAt)}` : item.available ? 'Not completed yet' : 'No longer available'}
              </small>
            </div>
          </article>
        ))}
      </div>
      {row.materials.some((item) => item.available) && (
        <Link href={portalHref('student', 'Learning Space')} onClick={() => openInLearningSpace(row.course.id)} className="yr-link block">
          Open {row.course.code} in your Learning Space →
        </Link>
      )}
    </>
  );
}

function ClassesTab({ row }: { row: RecordCourse }) {
  if (!row.liveClasses.length) return <p className="yr-none">No live classes were held for this course this term.</p>;
  return (
    <ul className="yr-classes">
      {row.liveClasses.map((item) => {
        const date = new Date(item.startsAt);
        return (
          <li key={item.id}>
            <span className="yr-date" aria-hidden="true">
              <b>{date.getDate()}</b>
              <small>{date.toLocaleString(undefined, { month: 'short' })}</small>
            </span>
            <div className="yr-work-main">
              <strong>{item.title}</strong>
              <small>
                {formatDateTime(item.startsAt)} · {item.durationMinutes} min{item.hasRecording ? ' · recording available' : ''}
              </small>
            </div>
            {item.status === 'CANCELLED' ? (
              <StatusPill status="CANCELLED" label="Cancelled" />
            ) : item.attendance ? (
              <StatusPill status={item.attendance} label={item.recorded ? item.attendance.toLowerCase() : 'not attended'} />
            ) : (
              <StatusPill status="SCHEDULED" label="Scheduled" />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function CourseRecordCard({ row, record, defaultOpen }: { row: RecordCourse; record: StudentYearRecord; defaultOpen: boolean }) {
  const [tab, setTab] = useState<CourseTab>('results');
  const { result } = row;
  const tabs: [CourseTab, string, number | null][] = [
    ['results', 'Results', null],
    ['assignments', 'Assignments', row.assignments.length],
    ['assessments', 'Quizzes & exams', row.assessments.length],
    ['materials', 'Materials', row.materials.length],
    ['classes', 'Live classes', row.liveClasses.length],
  ];
  return (
    <details className={`yr-course${row.status === 'DROPPED' ? ' dropped' : ''}`} open={defaultOpen}>
      <summary>
        <ScoreRing percent={result.percent} grade={finalGrade(result)} size="sm" />
        <div className="yr-course-title">
          <strong>
            {row.course.code} · {row.course.title}
          </strong>
          <small>
            {row.lecturer ? fullName(row.lecturer) : 'Lecturer to be confirmed'} · {plural(row.course.credits, 'credit')}
            {row.program ? ` · ${row.program.code}` : ''}
            {row.status === 'DROPPED' ? ' · dropped' : ''}
          </small>
          <div className="yr-course-chips">
            <span>
              {row.assignments.length} assignments
            </span>
            <span>{row.assessments.length} quizzes &amp; exams</span>
            <span>
              {result.materials.completed}/{result.materials.total} materials
            </span>
            {result.attendance && <span>{result.attendance.rate}% attendance</span>}
          </div>
        </div>
        <div className="yr-course-outcome">
          <StatusPill status={OUTCOME[result.outcome][0]} label={OUTCOME[result.outcome][1]} />
          <b>{pct(result.percent)}</b>
        </div>
        <span className="yr-chevron" aria-hidden="true">
          ⌄
        </span>
      </summary>
      <div className="yr-course-body">
        <div className="yr-tabs" role="tablist" aria-label={`${row.course.code} record`}>
          {tabs.map(([id, label, count]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>
              {label}
              {count !== null && <em>{count}</em>}
            </button>
          ))}
        </div>
        <div role="tabpanel">
          {tab === 'results' && <ResultsTab row={row} record={record} />}
          {tab === 'assignments' && <AssignmentsTab row={row} />}
          {tab === 'assessments' && <AssessmentsTab row={row} />}
          {tab === 'materials' && <MaterialsTab row={row} />}
          {tab === 'classes' && <ClassesTab row={row} />}
        </div>
      </div>
    </details>
  );
}

/** A plain statement of results, shown only when printing (or saving as PDF). */
function PrintableStatement({ record }: { record: StudentYearRecord }) {
  return (
    <div className="yr-print" aria-hidden="true">
      <h1>Statement of results · {record.name}</h1>
      <p>
        Student number {record.student.studentNumber} · produced {formatDateTime(record.generatedAt)} · overall {pct(record.summary.average)}
        {record.summary.grade ? ` (${record.summary.grade})` : ''} · credits earned {record.summary.creditsEarned} of {record.summary.credits}
      </p>
      {record.terms.map((term) => (
        <table key={term.id ?? term.name}>
          <caption>
            {term.label} · {term.name}
          </caption>
          <thead>
            <tr>
              <th>Course</th>
              <th>Credits</th>
              <th>Assignments</th>
              <th>Quizzes &amp; exams</th>
              <th>Attendance</th>
              <th>Overall</th>
              <th>Grade</th>
              <th>Outcome</th>
            </tr>
          </thead>
          <tbody>
            {term.courses.map((row) => (
              <tr key={row.enrollmentId}>
                <td>
                  {row.course.code} {row.course.title}
                </td>
                <td>{row.course.credits}</td>
                <td>{row.result.assignments ? pct(row.result.assignments.percent) : '—'}</td>
                <td>{row.result.assessments ? pct(row.result.assessments.percent) : '—'}</td>
                <td>{row.result.attendance ? `${row.result.attendance.rate}%` : '—'}</td>
                <td>{pct(row.result.percent)}</td>
                <td>{row.result.grade ?? '—'}</td>
                <td>{OUTCOME[row.result.outcome][1]}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ))}
      <p>
        Grades follow the year&apos;s scheme ({record.gradeBands.map((band) => `${band.grade} ${band.min}%+`).join(', ')}). Pass mark {record.passMark}%.
      </p>
    </div>
  );
}

/** The full record of one academic year: results, coursework, materials and classes, term by term. */
export function StudentYearRecordView({ yearKey, yearName }: { yearKey: string; yearName: string }) {
  const record = useLoader(() => getMyYearRecord(yearKey), [yearKey]);
  const [termFilter, setTermFilter] = useState('all');
  const data = record.data && record.data.key === yearKey ? record.data : null;

  if (record.loading && !data) return <LoadingState label={`Loading your ${yearName} record…`} />;
  if (!data) return <Banner error={record.error || 'This academic year could not be loaded.'} />;

  const terms = data.terms.filter((term) => termFilter === 'all' || (term.id ?? term.name) === termFilter);
  const activeTerm = data.terms.find((term) => (term.id ?? term.name) === termFilter);
  const summary = activeTerm ? activeTerm.summary : data.summary;
  const scopeCourses = (activeTerm ? [activeTerm] : data.terms).flatMap((term) => term.courses);
  const provisional = scopeCourses.some((row) => row.result.outcome === 'PROVISIONAL' || row.result.outcome === 'IN_PROGRESS');
  const onlyCourse = data.terms.reduce((sum, term) => sum + term.courses.length, 0) === 1;

  return (
    <div className="yr">
      <section className="yr-card">
        <div className="yr-card-score">
          <ScoreRing percent={summary.average} grade={provisional ? null : summary.grade} size="lg" />
          <div>
            <span className="yr-eyebrow">{activeTerm ? `${activeTerm.label} · ${data.name}` : `${data.name} · whole year`}</span>
            <h2>
              {summary.average === null
                ? 'No marks yet'
                : provisional
                  ? `${pct(summary.average)} so far`
                  : `${summary.gradeLabel} · ${pct(summary.average)}`}
            </h2>
            <p>
              {provisional && summary.average !== null ? 'Provisional: work is still open or awaiting marks, so this can change. ' : ''}
              {summary.passed ? `${plural(summary.passed, 'course')} passed. ` : ''}
              {summary.failed ? `${plural(summary.failed, 'course')} not passed. ` : ''}
              Average weighted by course credits{summary.average === null ? ' appears once your work is marked' : ''}.
            </p>
            <button type="button" className="yr-print-button" onClick={() => window.print()}>
              Print or save as PDF
            </button>
          </div>
        </div>
        <SummaryMeters summary={summary} />
      </section>

      <Highlights record={data} />

      {data.terms.length > 1 && (
        <div className="yr-term-filter" role="tablist" aria-label="Choose a term">
          <button type="button" role="tab" aria-selected={termFilter === 'all'} className={termFilter === 'all' ? 'active' : ''} onClick={() => setTermFilter('all')}>
            Whole year
          </button>
          {data.terms.map((term) => {
            const id = term.id ?? term.name;
            return (
              <button key={id} type="button" role="tab" aria-selected={termFilter === id} className={termFilter === id ? 'active' : ''} onClick={() => setTermFilter(id)}>
                {term.label}
                <small>{term.summary.average === null ? plural(term.courses.length, 'course') : pct(term.summary.average)}</small>
              </button>
            );
          })}
        </div>
      )}

      {terms.map((term) => (
        <section key={term.id ?? term.name} className="yr-term">
          <header>
            <div>
              <h3>
                {term.label} {term.isCurrent && <StatusPill status="LIVE" label="Current term" />}
              </h3>
              <small>
                {term.startDate ? `${formatDate(term.startDate)} – ${formatDate(term.endDate)} · ` : ''}
                {plural(term.courses.length, 'course')} · {term.summary.credits} credits
              </small>
            </div>
            <div className="yr-term-figures">
              <span>
                Average <b>{pct(term.summary.average)}</b>
              </span>
              <span>
                Work handed in{' '}
                <b>
                  {term.summary.assignments.submitted + term.summary.assessments.taken}/{term.summary.assignments.total + term.summary.assessments.total}
                </b>
              </span>
            </div>
          </header>
          {term.courses.length ? (
            term.courses.map((row) => <CourseRecordCard key={row.enrollmentId} row={row} record={data} defaultOpen={onlyCourse} />)
          ) : (
            <EmptyState title="No courses">There are no courses in this term.</EmptyState>
          )}
        </section>
      ))}

      <PrintableStatement record={data} />
    </div>
  );
}
