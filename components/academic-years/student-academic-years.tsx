'use client';

import { useState } from 'react';
import { LecturerHero, LecturerNote } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useLoader } from '@/components/learning/shared';
import { formatYearDate, listMyAcademicYears, plural, type StudentYear } from '@/lib/academic-years-api';
import { StudentYearRecordView } from './student-year-record';
import './academic-years.css';

const YEAR_STATUS: Record<StudentYear['status'], [string, string]> = {
  CURRENT: ['LIVE', 'Current year'],
  COMPLETED: ['COMPLETED', 'Completed'],
  UPCOMING: ['UPCOMING', 'Upcoming'],
};
function percent(value: number | null) {
  return value === null ? '—' : `${Math.round(value)}%`;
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
        copy="Pick a year to see its full record: your results, every assignment, quiz and exam, the materials you studied and the live classes you attended, term by term."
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
              <StudentYearRecordView key={selected.key} yearKey={selected.key} yearName={selected.name} />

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
