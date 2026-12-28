'use client';

import { Fragment, useState } from 'react';
import Link from 'next/link';
import { LecturerHero, LecturerNote, LecturerStats } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useLoader } from '@/components/learning/shared';
import { listCourseOfferings } from '@/lib/learning-api';
import {
  COMPONENT_LABELS,
  COMPONENT_SINGULAR,
  GRADE_COMPONENTS,
  getGradebook,
  schemeSourceLabel,
  weightOf,
  type ComponentResult,
  type Gradebook as GradebookData,
  type GradebookRow,
  type GradeItem,
} from '@/lib/grading-api';
import { WeightBar } from './grading-settings';
import { SchemeCoverageView } from './scheme-coverage';
import './grading.css';

const pct = (value: number | null) => (value === null ? '—' : `${value}%`);
const countLabel = (count: number, component: keyof typeof COMPONENT_SINGULAR) =>
  `${count} ${count === 1 ? COMPONENT_SINGULAR[component] : COMPONENT_LABELS[component].toLowerCase()}`;

export const ITEM_STATE_LABELS: Record<GradeItem['state'], string> = {
  MARKED: 'Marked',
  MISSING: 'Not handed in (0)',
  PENDING: 'Waiting for marking',
  UPCOMING: 'Not due yet',
};

export function itemText(item: GradeItem) {
  if (item.state === 'MARKED') return `${item.percent}%${item.score !== null ? ` (${item.score}/${item.max})` : ''}${item.final ? '' : ' · provisional'}`;
  return ITEM_STATE_LABELS[item.state];
}

/** "Average 72% → 21.6 of 30" for one part of the mark. */
export function ComponentCell({ part }: { part: ComponentResult }) {
  if (!part.weight) return <span className="lp-muted">Not counted</span>;
  return (
    <div className="gr-cell">
      <strong>{pct(part.average)}</strong>
      <small>
        {part.contribution === null ? `of ${part.weight}` : `${part.contribution} of ${part.weight}`}
        {part.pending > 0 && ` · ${part.pending} to mark`}
      </small>
    </div>
  );
}

function exportCsv(book: GradebookData) {
  const head = ['Student number', 'Surname', 'First name', ...GRADE_COMPONENTS.flatMap((component) => [`${COMPONENT_LABELS[component]} average %`, `${COMPONENT_LABELS[component]} (of ${weightOf(book.scheme, component)})`]), 'Final mark', 'Grade', 'Status'];
  const lines = book.rows.map((row) => [
    row.student.studentNumber ?? '',
    row.student.user.surname,
    row.student.user.firstName,
    ...GRADE_COMPONENTS.flatMap((component) => [row.components[component].average ?? '', row.components[component].contribution ?? '']),
    row.mark ?? '',
    row.grade ?? '',
    row.complete ? 'Complete' : 'In progress',
  ]);
  const csv = [head, ...lines].map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${book.course.code}-gradebook.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Every student's mark in one course, built from the course's grading split. */
export function GradebookView({ courseId }: { courseId: string }) {
  const book = useLoader(() => getGradebook(courseId), [courseId]);
  const [open, setOpen] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const data = book.data;
  if (!data) return book.error ? <Banner error={book.error} /> : <LoadingState label="Working out the marks…" />;

  const { scheme, summary } = data;
  const rows = data.rows.filter((row) => `${row.student.user.firstName} ${row.student.user.surname} ${row.student.studentNumber ?? ''}`.toLowerCase().includes(query.toLowerCase()));
  const itemCount = GRADE_COMPONENTS.reduce((sum, component) => sum + data.columns[component].length, 0);
  const missing = GRADE_COMPONENTS.filter((component) => weightOf(scheme, component) > 0 && !data.columns[component].length);

  return (
    <div className="gr-book">
      <div className="gr-book-scheme">
        <div>
          <strong>
            {data.course.code} · {data.course.title}
          </strong>
          <small>
            {schemeSourceLabel(scheme)} · pass mark {scheme.passMark}% ·{' '}
            {GRADE_COMPONENTS.map((component) => countLabel(data.columns[component].length, component)).join(', ')}
          </small>
        </div>
        <WeightBar weights={scheme} />
      </div>

      {data.coverage && <SchemeCoverageView coverage={data.coverage} />}
      {missing.length > 0 && !data.coverage && (
        <p className="gr-warn">
          {missing.map((component) => COMPONENT_LABELS[component]).join(' and ')} count{missing.length === 1 ? 's' : ''} towards the mark, but none ha
          {missing.length === 1 ? 's' : 've'} been set for {data.course.code} yet. Until {missing.length === 1 ? 'one is' : 'they are'} set, marks are running marks based on the
          other parts. If this course is not assessed that way, ask the Head of Programs to change its split.
        </p>
      )}
      <LecturerStats
        items={[
          ['Students', summary.students],
          ['Class average', pct(summary.average)],
          ['Pass rate', pct(summary.passRate)],
          ['All parts assessed', `${summary.complete} / ${summary.students}`],
        ]}
      />

      {summary.distribution.some((band) => band.count) && (
        <div className="gr-dist" aria-label="Grade distribution">
          {summary.distribution.map((band) => (
            <div key={band.grade} title={`${band.label}: ${band.count}`}>
              <b>{band.count}</b>
              <span className="gr-dist-bar" style={{ height: `${(band.count / Math.max(1, ...summary.distribution.map((item) => item.count))) * 100}%` }} />
              <small>{band.grade}</small>
            </div>
          ))}
        </div>
      )}

      <div className="gr-book-tools">
        <input type="search" placeholder="Search students" aria-label="Search students" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="button" className="lp-outline" disabled={!data.rows.length} onClick={() => exportCsv(data)}>
          ⇩ Export CSV
        </button>
      </div>

      {!data.rows.length ? (
        <EmptyState title="No students enrolled">Students enrolled in {data.course.code} appear here with their marks.</EmptyState>
      ) : !itemCount ? (
        <EmptyState title="Nothing assessed yet">Marks appear once assignments, quizzes or exams for {data.course.code} are published.</EmptyState>
      ) : (
        <div className="lp-table-scroll">
          <table className="gr-table">
            <thead>
              <tr>
                <th>Student</th>
                {GRADE_COMPONENTS.map((component) => (
                  <th key={component}>
                    {COMPONENT_LABELS[component]} <small>{weightOf(scheme, component)}%</small>
                  </th>
                ))}
                <th>Final mark</th>
                <th>Grade</th>
                <th aria-label="Details" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Fragment key={row.student.id}>
                  <tr className={open === row.student.id ? 'open' : ''}>
                    <td>
                      <strong>
                        {row.student.user.firstName} {row.student.user.surname}
                      </strong>
                      <small>{row.student.studentNumber ?? row.student.user.email}</small>
                    </td>
                    {GRADE_COMPONENTS.map((component) => (
                      <td key={component}>
                        <ComponentCell part={row.components[component]} />
                      </td>
                    ))}
                    <td>
                      <FinalMark row={row} />
                    </td>
                    <td>
                      <GradeChip row={row} />
                    </td>
                    <td>
                      <button type="button" className="lp-link" aria-expanded={open === row.student.id} onClick={() => setOpen(open === row.student.id ? null : row.student.id)}>
                        {open === row.student.id ? 'Hide' : 'Details'}
                      </button>
                    </td>
                  </tr>
                  {open === row.student.id && (
                    <tr className="gr-detail-row">
                      <td colSpan={7}>
                        <ItemBreakdown row={row} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function FinalMark({ row }: { row: Pick<GradebookRow, 'mark' | 'complete' | 'earned'> }) {
  if (row.mark === null) return <span className="lp-muted">—</span>;
  return (
    <div className="gr-cell">
      <strong className="gr-final">{row.mark}%</strong>
      <small>{row.complete ? 'All parts assessed' : `Running mark · ${row.earned} earned so far`}</small>
    </div>
  );
}

export function GradeChip({ row }: { row: Pick<GradebookRow, 'grade' | 'gradeLabel' | 'passed' | 'complete'> }) {
  if (!row.grade) return <span className="lp-muted">—</span>;
  return (
    <span className={`gr-grade ${row.passed ? 'pass' : 'fail'}${row.complete ? '' : ' running'}`} title={row.gradeLabel ?? undefined}>
      {row.grade}
      {row.gradeLabel && <small>{row.gradeLabel}</small>}
    </span>
  );
}

export function ItemBreakdown({ row }: { row: Pick<GradebookRow, 'components'> }) {
  return (
    <div className="gr-breakdown">
      {GRADE_COMPONENTS.map((component) => {
        const part = row.components[component];
        return (
          <div key={component} className={`gr-part ${component.toLowerCase()}`}>
            <header>
              <strong>{COMPONENT_LABELS[component]}</strong>
              <span>{part.weight}% of the mark</span>
            </header>
            {part.items.length ? (
              <ul>
                {part.items.map((item) => (
                  <li key={item.id} className={item.state.toLowerCase()}>
                    <span>{item.title}</span>
                    <b>{itemText(item)}</b>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="lp-muted">{part.weight ? 'None set yet.' : 'Not counted in this course.'}</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Lecturer "Marks" page: pick a course, see its gradebook. */
export function LecturerGradebook() {
  const courses = useLoader(() => listCourseOfferings({ mine: true }));
  const [choice, setChoice] = useState('');
  const list = courses.data ?? [];
  const courseId = choice || list[0]?.id || '';

  return (
    <div className="lp-page gr-page">
      <h1>Marks</h1>
      <LecturerHero
        eyebrow="GRADEBOOK"
        title="Final marks, worked out for you."
        copy="Each course mark combines assignments, quizzes and exams using the split set by the Head of Programs. Marks update as you mark work, and you can export the gradebook."
        action={
          <Link className="lp-outline" href="/portal/lecturer/submissions">
            Mark submissions →
          </Link>
        }
      />
      <Banner error={courses.error} />
      {courses.loading && !courses.data ? (
        <LoadingState label="Loading your courses…" />
      ) : !list.length ? (
        <EmptyState title="No courses assigned yet">Once you are assigned a course its gradebook appears here.</EmptyState>
      ) : (
        <>
          <div className="gr-course-tabs" role="tablist" aria-label="Course">
            {list.map((course) => (
              <button key={course.id} role="tab" aria-selected={course.id === courseId} className={course.id === courseId ? 'active' : ''} onClick={() => setChoice(course.id)}>
                <strong>{course.code}</strong>
                <small>{course.title}</small>
              </button>
            ))}
          </div>
          {courseId && <GradebookView key={courseId} courseId={courseId} />}
        </>
      )}
      <LecturerNote title="How the final mark is worked out">
        Each part is the average percentage of the work in it, then weighted. A missed assignment counts as 0 after its deadline. Work still to be marked, and papers not yet
        closed, are left out until they are ready, so the mark shown is a running mark until everything is assessed.
      </LecturerNote>
    </div>
  );
}
