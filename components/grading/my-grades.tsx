'use client';

import { useState } from 'react';
import { LecturerHero, LecturerNote, LecturerStats } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, useLoader } from '@/components/learning/shared';
import { COMPONENT_LABELS, COMPONENT_SINGULAR, GRADE_COMPONENTS, getMyGrades, type MyCourseGrade } from '@/lib/grading-api';
import { FinalMark, GradeChip, itemText } from './gradebook';
import { WeightBar } from './grading-settings';
import './grading.css';

/** Student "Results": their mark in every course, and exactly where it came from. */
export function MyGrades() {
  const grades = useLoader(getMyGrades);
  const [period, setPeriod] = useState('');
  const data = grades.data;

  if (!data) {
    return (
      <div className="lp-page gr-page">
        <h1>Results</h1>
        {grades.error ? <Banner error={grades.error} /> : <LoadingState label="Working out your marks…" />}
      </div>
    );
  }

  const periods = [...new Map(data.courses.filter((row) => row.period).map((row) => [row.period!.id, row.period!])).values()];
  const shown = data.courses.filter((row) => !period || row.period?.id === period);
  const marked = shown.filter((row) => row.mark !== null);
  const average = marked.length ? Math.round((marked.reduce((sum, row) => sum + (row.mark ?? 0), 0) / marked.length) * 10) / 10 : null;

  return (
    <div className="lp-page gr-page">
      <h1>Results</h1>
      <LecturerHero
        eyebrow="MY MARKS"
        title="Your marks, course by course."
        copy="Each course mark combines your assignments, quizzes and exams using that course's split. Marks marked provisional can still change until results are released."
      />
      <LecturerStats
        items={[
          ['Courses', shown.length],
          ['Average mark', average === null ? '—' : `${average}%`],
          ['Passing', `${shown.filter((row) => row.passed).length} / ${marked.length}`],
          ['Fully assessed', `${shown.filter((row) => row.complete).length} / ${shown.length}`],
        ]}
      />
      {periods.length > 1 && (
        <div className="lp-filters">
          <select aria-label="Academic period" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="">All periods</option>
            {periods.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </div>
      )}
      {shown.length ? (
        <div className="gr-my-list">
          {shown.map((row) => (
            <CourseCard key={row.course.id} row={row} />
          ))}
        </div>
      ) : (
        <EmptyState title="No courses yet">Your courses and marks appear here once you are enrolled.</EmptyState>
      )}
      {data.bands.length > 0 && (
        <LecturerNote title="Grade scale">
          {data.bands.map((band) => `${band.grade} ${band.min}%+ (${band.label})`).join(' · ')}
        </LecturerNote>
      )}
    </div>
  );
}

function CourseCard({ row }: { row: MyCourseGrade }) {
  const [open, setOpen] = useState(false);
  return (
    <article className={`gr-my-card${row.passed === false ? ' fail' : ''}`}>
      <header>
        <div>
          <strong>{row.course.code}</strong>
          <h3>{row.course.title}</h3>
          <small>
            {row.period?.name ?? ''}
            {row.enrolment === 'COMPLETED' ? ' · Completed' : ''}
          </small>
        </div>
        <div className="gr-my-mark">
          <FinalMark row={row} />
          <GradeChip row={row} />
        </div>
      </header>
      <WeightBar weights={row.scheme} />
      {GRADE_COMPONENTS.some((component) => row.components[component].weight > 0 && !row.components[component].items.length) && (
        <p className="gr-warn">
          Some parts of this course&apos;s scheme have no work yet. Your mark is a running mark until every part has been assessed.
        </p>
      )}
      <div className="gr-my-parts">
        {GRADE_COMPONENTS.map((component) => {
          const part = row.components[component];
          if (!part.weight) return null;
          const fill = part.average ?? 0;
          return (
            <div key={component} className={`gr-my-part ${component.toLowerCase()}`}>
              <div>
                <span>{COMPONENT_LABELS[component]}</span>
                <b>{part.average === null ? 'No marks yet' : `${part.average}%`}</b>
              </div>
              <i>
                <em style={{ width: `${fill}%` }} />
              </i>
              <small>
                {part.contribution === null ? `Worth ${part.weight}%` : `${part.contribution} of ${part.weight} marks`}
                {part.counted > 0 && ` · ${part.counted} ${COMPONENT_SINGULAR[component]}${part.counted === 1 ? '' : component === 'QUIZZES' ? 'zes' : 's'} counted`}
                {part.pending > 0 && ` · ${part.pending} being marked`}
              </small>
            </div>
          );
        })}
      </div>
      <button type="button" className="lp-link" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide breakdown' : 'Show every assignment, quiz and exam'}
      </button>
      {open && (
        <div className="gr-my-items">
          {GRADE_COMPONENTS.map((component) =>
            row.components[component].items.length ? (
              <div key={component}>
                <h4>{COMPONENT_LABELS[component]}</h4>
                <ul>
                  {row.components[component].items.map((item) => (
                    <li key={item.id} className={item.state.toLowerCase()}>
                      <span>{item.title}</span>
                      <b>{itemText(item)}</b>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null,
          )}
        </div>
      )}
    </article>
  );
}
