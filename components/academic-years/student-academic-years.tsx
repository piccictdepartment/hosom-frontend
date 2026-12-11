'use client';

import { useState } from 'react';
import { LecturerHero, LecturerNote, LecturerStats } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useLoader } from '@/components/learning/shared';
import { fullName } from '@/lib/learning-api';
import { formatYearDate, listMyAcademicYears, plural, type StudentYear, type StudentYearCourse } from '@/lib/academic-years-api';
import './academic-years.css';

const YEAR_STATUS: Record<StudentYear['status'], [string, string]> = {
  CURRENT: ['LIVE', 'Current year'],
  COMPLETED: ['COMPLETED', 'Completed'],
  UPCOMING: ['UPCOMING', 'Upcoming'],
};
const COURSE_STATUS: Record<StudentYearCourse['status'], [string, string]> = {
  ACTIVE: ['ACTIVE', 'In progress'],
  COMPLETED: ['COMPLETED', 'Completed'],
  DROPPED: ['DROPPED', 'Dropped'],
  INACTIVE: ['INACTIVE', 'Inactive'],
};

function percent(value: number | null) {
  return value === null ? '—' : `${Math.round(value)}%`;
}

function CourseCard({ row }: { row: StudentYearCourse }) {
  const lecturer = [...row.course.lecturers].sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))[0];
  const [tone, label] = COURSE_STATUS[row.status];
  return (
    <article className={`ay-course${row.status === 'DROPPED' ? ' dropped' : ''}`}>
      <div className="ay-course-head">
        <div>
          <strong>{row.course.code}</strong>
          <small>{row.course.title}</small>
        </div>
        <StatusPill status={tone} label={label} />
      </div>
      <p>
        {lecturer ? fullName(lecturer.lecturer) : 'Lecturer to be confirmed'}
        {row.program ? ` · ${row.program.code}` : ''}
        {row.completedAt ? ` · completed ${formatYearDate(row.completedAt)}` : ''}
      </p>
      <dl>
        <div>
          <dt>Credits</dt>
          <dd>{row.course.credits}</dd>
        </div>
        <div>
          <dt>Average mark</dt>
          <dd title={row.publishedMarks ? `${plural(row.publishedMarks, 'published mark')}` : 'No published marks yet'}>{percent(row.averageMark)}</dd>
        </div>
        <div>
          <dt>Attendance</dt>
          <dd title={row.attendance ? `${row.attendance.attended} of ${plural(row.attendance.sessions, 'live class')}` : 'No attendance recorded yet'}>
            {row.attendance ? `${row.attendance.rate}%` : '—'}
          </dd>
        </div>
      </dl>
    </article>
  );
}

/** A student's academic years: the current one and every previous year, with courses term by term. */
export function StudentAcademicYears() {
  const years = useLoader(listMyAcademicYears);
  const [picked, setPicked] = useState<string | null>(null);

  const list = years.data ?? [];
  const chronological = [...list].reverse();
  const selected = list.find((year) => year.key === picked) ?? list.find((year) => year.status === 'CURRENT') ?? list[0] ?? null;
  const marked = chronological.filter((year) => year.summary.averageMark !== null);
  const previous = list.filter((year) => year.status === 'COMPLETED').length;

  return (
    <div className="lp-page sa-page">
      <h1>Academic Years</h1>
      <LecturerHero
        eyebrow="MY ACADEMIC YEARS"
        title="Every year of your studies, in one place."
        copy="Follow your current academic year and look back at previous ones: the courses you took each term, your published marks and your attendance."
      />
      <Banner error={years.error} />

      {years.loading && !years.data ? (
        <LoadingState label="Loading your academic years…" />
      ) : !list.length ? (
        <EmptyState title="No academic years yet">
          Once you are enrolled in the classes of an academic year it appears here, and it stays here as a record after the year ends.
        </EmptyState>
      ) : (
        <>
          <nav className="ay-journey" aria-label="Your academic years">
            {chronological.map((year) => {
              const [tone, label] = YEAR_STATUS[year.status];
              return (
                <button key={year.key} type="button" className={selected?.key === year.key ? 'selected' : ''} aria-pressed={selected?.key === year.key} onClick={() => setPicked(year.key)}>
                  <strong>{year.name}</strong>
                  <small>
                    {year.startDate ? `${formatYearDate(year.startDate)} – ${formatYearDate(year.endDate)}` : 'Dates not set'}
                  </small>
                  <small>{plural(year.summary.courses, 'course')}</small>
                  <StatusPill status={tone} label={label} />
                </button>
              );
            })}
          </nav>

          {selected && (
            <>
              <LecturerStats
                items={[
                  ['Courses', selected.summary.courses],
                  ['Credits completed', `${selected.summary.creditsCompleted} / ${selected.summary.credits}`],
                  ['Average mark', percent(selected.summary.averageMark)],
                  ['Attendance', percent(selected.summary.attendanceRate)],
                ]}
              />

              {selected.terms.map((term) => (
                <section key={term.id ?? term.name} className="lp-panel">
                  <div className="ay-term-block">
                    <h3>
                      {term.label} {term.isCurrent && <StatusPill status="LIVE" label="Current term" />}
                      <small>
                        {term.startDate ? `${formatYearDate(term.startDate)} – ${formatYearDate(term.endDate)}` : ''} · {plural(term.courses.length, 'course')}
                      </small>
                    </h3>
                    <div className="ay-course-grid">
                      {term.courses.map((row) => (
                        <CourseCard key={row.enrollmentId} row={row} />
                      ))}
                    </div>
                  </div>
                </section>
              ))}

              {marked.length > 1 && (
                <section className="lp-panel">
                  <div className="lp-panel-heading">
                    <div>
                      <h2>Your marks over the years</h2>
                      <p>Average of your published marks in each academic year.</p>
                    </div>
                  </div>
                  <div className="ay-trend">
                    {marked.map((year) => (
                      <div key={year.key} className="ay-trend-row">
                        <span>{year.name}</span>
                        <div className="ay-trend-bar" aria-hidden="true">
                          <span style={{ width: `${Math.min(100, year.summary.averageMark ?? 0)}%` }} />
                        </div>
                        <strong>{percent(year.summary.averageMark)}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}

          <LecturerNote title={previous ? `${plural(previous, 'previous year')} on record` : 'How this page works'}>
            Each academic year starts on its start date and you are enrolled in your programme&apos;s classes automatically. When the year ends its
            courses are marked completed and it moves to your previous years. Marks appear once your lecturers publish them.
          </LecturerNote>
        </>
      )}
    </div>
  );
}
