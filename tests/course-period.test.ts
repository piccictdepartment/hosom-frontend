import { describe, expect, it } from 'vitest';
import { courseInPeriod, coursePeriodLabel, coursePeriods, type CourseOffering } from '@/lib/learning-api';

const semester1 = { id: 'sem-1', name: '2026/2027 · Semester 1', academicYear: '2026/2027', semester: 'Semester 1' };
const semester2 = { id: 'sem-2', name: '2026/2027 · Semester 2', academicYear: '2026/2027', semester: 'Semester 2', isCurrent: true };

function course(partial: Partial<CourseOffering> = {}): CourseOffering {
  return {
    id: 'course-1',
    code: 'DT101',
    title: 'Old Testament Survey',
    description: null,
    credits: 3,
    status: 'ACTIVE',
    programId: null,
    academicPeriodId: null,
    program: null,
    academicPeriod: null,
    lecturers: [],
    _count: { enrollments: 0, materials: 0, assignments: 0 },
    ...partial,
  };
}

describe('course semester membership', () => {
  it('shows a placed course under its semester even when the course period is empty', () => {
    const placed = course({
      yearClasses: [{ termId: 'sem-1', term: semester1 }],
      periods: [semester1],
    });
    expect(courseInPeriod(placed, 'sem-1')).toBe(true);
    expect(courseInPeriod(placed, 'sem-2')).toBe(false);
    expect(coursePeriodLabel(placed)).toBe('2026/2027 · Semester 1');
  });

  it('keeps a course visible in every semester it is placed in', () => {
    const placed = course({
      academicPeriodId: 'sem-2',
      academicPeriod: semester2,
      periods: [semester1, semester2],
    });
    expect(coursePeriods(placed).map((period) => period.id)).toEqual(['sem-1', 'sem-2']);
    expect(courseInPeriod(placed, 'sem-1')).toBe(true);
    expect(courseInPeriod(placed, 'sem-2')).toBe(true);
  });

  it('falls back to the stamped period for a legacy course with no placement', () => {
    const legacy = course({ academicPeriodId: 'sem-2', academicPeriod: semester2 });
    expect(courseInPeriod(legacy, 'sem-2')).toBe(true);
    expect(courseInPeriod(legacy, 'sem-1')).toBe(false);
  });
});
