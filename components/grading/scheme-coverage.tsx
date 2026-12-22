'use client';

import Link from 'next/link';
import { Banner, LoadingState, useLoader } from '@/components/learning/shared';
import { portalHref } from '@/lib/demo-data';
import {
  COMPONENT_LABELS,
  COMPONENT_SINGULAR,
  GRADE_COMPONENTS,
  getCourseCoverage,
  type CourseCoverage,
  type GradeComponent,
} from '@/lib/grading-api';
import { WeightBar } from './grading-settings';
import './grading.css';

function hrefFor(component: GradeComponent, courseId: string) {
  if (component === 'ASSIGNMENTS') return `${portalHref('lecturer', 'My Courses')}/${encodeURIComponent(courseId)}?tab=assignments`;
  return `${portalHref('lecturer', 'My Courses')}/${encodeURIComponent(courseId)}?tab=quizzes`;
}

/** Shows the course's grading scheme and what the lecturer still needs to add. */
export function SchemeCoverage({ courseId, compact = false }: { courseId: string; compact?: boolean }) {
  const coverage = useLoader(() => getCourseCoverage(courseId), [courseId]);
  if (!coverage.data) return coverage.error ? <Banner error={coverage.error} /> : compact ? null : <LoadingState label="Loading the grading scheme…" />;
  return <SchemeCoverageView coverage={coverage.data} compact={compact} />;
}

export function SchemeCoverageView({ coverage, compact = false }: { coverage: CourseCoverage; compact?: boolean }) {
  const { scheme, parts, placement } = coverage;
  const missing = parts.filter((part) => part.weight > 0 && !part.satisfied);
  return (
    <section className={`gr-coverage${coverage.satisfied ? ' ready' : ''}${compact ? ' compact' : ''}`} aria-label="Grading scheme for this course">
      <header>
        <div>
          <strong>
            {placement.academicYearName ?? 'Grading scheme'}
            {placement.semester ? ` · ${placement.semester}` : ''}
          </strong>
          <small>
            {scheme.yearSchemeSaved === false
              ? 'The Head of Programs has not saved this year’s scheme yet. Fallback weights are shown until they do.'
              : 'Each series of work shares the weight of its part. Add what is still missing before the semester ends.'}
          </small>
        </div>
        <WeightBar weights={scheme} compact={compact} />
      </header>
      <ul>
        {GRADE_COMPONENTS.map((component) => {
          const part = parts.find((row) => row.component === component)!;
          if (!part.weight) return null;
          return (
            <li key={component} className={`${component.toLowerCase()}${part.satisfied ? ' ok' : ' todo'}`}>
              <span>
                {COMPONENT_LABELS[component]} · {part.weight}%
              </span>
              <b>{part.published ? `${part.published} published` : part.drafts ? `${part.drafts} in progress` : `No ${COMPONENT_SINGULAR[component]} yet`}</b>
              {!compact && <small>{part.message}</small>}
              {!part.satisfied && (
                <Link className="lp-link" href={hrefFor(component, coverage.courseId)}>
                  Add {COMPONENT_SINGULAR[component]} →
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {missing.length > 0 && (
        <p className="gr-warn">
          {missing.map((part) => COMPONENT_LABELS[part.component]).join(' and ')} still {missing.length === 1 ? 'needs' : 'need'} at least one published{' '}
          {missing.length === 1 ? COMPONENT_SINGULAR[missing[0]!.component] : 'item'} so the final mark can use the full scheme.
        </p>
      )}
    </section>
  );
}
