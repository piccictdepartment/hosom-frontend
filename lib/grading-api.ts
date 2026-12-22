/**
 * Grading: how a course's final mark is built from assignments, quizzes and exams.
 * The Head of Programs creates a scheme for each academic year (and may vary it by semester or course).
 */
import { apiRequest } from './api';

export type GradeComponent = 'ASSIGNMENTS' | 'QUIZZES' | 'EXAMS';
export const GRADE_COMPONENTS: GradeComponent[] = ['ASSIGNMENTS', 'QUIZZES', 'EXAMS'];
export const COMPONENT_LABELS: Record<GradeComponent, string> = { ASSIGNMENTS: 'Assignments', QUIZZES: 'Quizzes', EXAMS: 'Exams' };
export const COMPONENT_SINGULAR: Record<GradeComponent, string> = { ASSIGNMENTS: 'assignment', QUIZZES: 'quiz', EXAMS: 'exam' };

export interface GradeBand {
  grade: string;
  min: number;
  label: string;
}

export interface Weights {
  assignmentsWeight: number;
  quizzesWeight: number;
  examsWeight: number;
}

export interface SchoolScheme extends Weights {
  id: string | null;
  passMark: number;
  bands: GradeBand[];
  notes: string | null;
  updatedAt: string | null;
  saved?: boolean;
}

export interface YearScheme extends Weights {
  passMark: number;
  notes: string | null;
  bands: GradeBand[];
  updatedAt: string | null;
}

export interface TermScheme extends Weights {
  passMark: number;
  notes: string | null;
  updatedAt: string;
}

export interface CourseScheme extends Weights {
  source: 'COURSE' | 'TERM' | 'YEAR' | 'SCHOOL';
  official?: boolean;
  academicYearId?: string | null;
  academicYearName?: string | null;
  termId?: string | null;
  termName?: string | null;
  semester?: string | null;
  passMark: number;
  notes: string | null;
  bands: GradeBand[];
  updatedAt: string | null;
  yearSchemeSaved?: boolean;
}

export interface CourseOverride extends Weights {
  passMark: number;
  notes: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface CoveragePart {
  component: GradeComponent;
  weight: number;
  required?: boolean;
  set?: number;
  published: number;
  drafts: number;
  satisfied: boolean;
  message?: string;
}

export interface CourseCoverage {
  courseId: string;
  placement: {
    academicYearId: string | null;
    academicYearName: string | null;
    termId: string | null;
    termName: string | null;
    semester: string | null;
  };
  scheme: CourseScheme;
  parts: CoveragePart[];
  missing: GradeComponent[];
  satisfied: boolean;
}

export interface YearOption {
  id: string;
  name: string;
  isActive: boolean;
  startDate: string;
  endDate: string;
  schemeSaved: boolean;
}

export interface YearTermSetting {
  id: string;
  name: string;
  semester: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  schemeSaved: boolean;
  scheme: TermScheme | null;
}

export interface YearGrading {
  id: string;
  name: string;
  isActive: boolean;
  schemeSaved: boolean;
  scheme: YearScheme;
  terms: YearTermSetting[];
}

export interface GradingSettings {
  school: SchoolScheme;
  years: YearOption[];
  year: YearGrading | null;
  courses: {
    course: { id: string; code: string; title: string; program: { id: string; code: string; name: string } | null };
    term: { id: string; name: string; semester: string } | null;
    applied?: Weights & { source: CourseScheme['source']; passMark: number };
    override: CourseOverride | null;
    coverage: { satisfied: boolean; missing: GradeComponent[]; parts: CoveragePart[] } | null;
  }[];
}

export type ItemState = 'MARKED' | 'MISSING' | 'PENDING' | 'UPCOMING';

export interface GradeItem {
  id: string;
  title: string;
  percent: number | null;
  score: number | null;
  max: number;
  state: ItemState;
  final: boolean;
}

export interface ComponentResult {
  weight: number;
  average: number | null;
  contribution: number | null;
  counted: number;
  pending: number;
  upcoming: number;
  items: GradeItem[];
}

export interface GradeColumns {
  ASSIGNMENTS: { id: string; title: string; max: number; due: string }[];
  QUIZZES: { id: string; title: string; max: number; due: string }[];
  EXAMS: { id: string; title: string; max: number; due: string }[];
}

export interface GradeOutcome {
  components: Record<GradeComponent, ComponentResult>;
  earned: number;
  running: number | null;
  complete: boolean;
  mark: number | null;
  grade: string | null;
  gradeLabel: string | null;
  passed: boolean | null;
}

export interface GradebookRow extends GradeOutcome {
  student: { id: string; studentNumber: string | null; user: { firstName: string; surname: string; email: string } };
}

export interface Gradebook {
  course: { id: string; code: string; title: string; credits: number | null };
  scheme: CourseScheme;
  coverage: CourseCoverage;
  columns: GradeColumns;
  rows: GradebookRow[];
  summary: {
    students: number;
    complete: number;
    average: number | null;
    passRate: number | null;
    distribution: { grade: string; label: string; count: number }[];
  };
}

export interface MyCourseGrade extends GradeOutcome {
  course: Gradebook['course'];
  period: { id: string; name: string; startDate: string } | null;
  enrolment: 'ACTIVE' | 'COMPLETED';
  scheme: CourseScheme;
  coverage?: CourseCoverage;
  columns: GradeColumns;
}

export const weightOf = (scheme: Weights, component: GradeComponent) =>
  component === 'ASSIGNMENTS' ? scheme.assignmentsWeight : component === 'QUIZZES' ? scheme.quizzesWeight : scheme.examsWeight;

export const schemeSourceLabel = (scheme: CourseScheme) =>
  scheme.source === 'COURSE'
    ? 'This course has its own split'
    : scheme.source === 'TERM'
      ? `${scheme.semester ?? 'This semester'} has its own split`
      : scheme.source === 'YEAR'
        ? `${scheme.academicYearName ?? 'This year'} grading scheme`
        : 'Fallback split until the year scheme is saved';

const enc = encodeURIComponent;

export async function getGradingSettings(yearId?: string) {
  const query = yearId ? `?yearId=${enc(yearId)}` : '';
  return (await apiRequest<GradingSettings>(`/api/grading/settings${query}`)).data;
}

export async function saveSchoolScheme(input: Weights & { passMark: number; bands: GradeBand[]; notes?: string | null }) {
  return (await apiRequest<SchoolScheme>('/api/grading/settings/school', { method: 'PUT', body: input })).data;
}

export async function saveYearScheme(yearId: string, input: Weights & { passMark: number; bands: GradeBand[]; notes?: string | null }) {
  return (await apiRequest<{ year: YearGrading }>(`/api/grading/years/${enc(yearId)}`, { method: 'PUT', body: input })).data;
}

export async function saveTermScheme(yearId: string, termId: string, input: Weights & { passMark: number; notes?: string | null }) {
  return (await apiRequest<{ year: YearGrading }>(`/api/grading/years/${enc(yearId)}/terms/${enc(termId)}`, { method: 'PUT', body: input })).data;
}

export async function resetTermScheme(yearId: string, termId: string) {
  return (await apiRequest<{ year: YearGrading }>(`/api/grading/years/${enc(yearId)}/terms/${enc(termId)}`, { method: 'DELETE' })).data;
}

export async function saveCourseScheme(courseId: string, input: Weights & { passMark: number; notes?: string | null }, yearId?: string) {
  const query = yearId ? `?yearId=${enc(yearId)}` : '';
  return (await apiRequest<CourseScheme>(`/api/grading/courses/${enc(courseId)}${query}`, { method: 'PUT', body: input })).data;
}

export async function resetCourseScheme(courseId: string, yearId?: string) {
  const query = yearId ? `?yearId=${enc(yearId)}` : '';
  return (await apiRequest<CourseScheme>(`/api/grading/courses/${enc(courseId)}${query}`, { method: 'DELETE' })).data;
}

export async function getGradebook(courseId: string, termId?: string) {
  const query = termId ? `?termId=${enc(termId)}` : '';
  return (await apiRequest<Gradebook>(`/api/grading/courses/${enc(courseId)}/gradebook${query}`)).data;
}

export async function getCourseCoverage(courseId: string) {
  return (await apiRequest<CourseCoverage>(`/api/grading/courses/${enc(courseId)}/coverage`)).data;
}

export async function getMyGrades() {
  return (await apiRequest<{ courses: MyCourseGrade[]; bands: GradeBand[] }>('/api/grading/mine')).data;
}
