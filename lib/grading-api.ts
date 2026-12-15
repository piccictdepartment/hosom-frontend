/**
 * Grading: how a course's final mark is built from assignments, quizzes and exams.
 * The Head of Programs sets a school-wide split (e.g. 30 / 10 / 60) and can override it per course.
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
}

export interface CourseScheme extends Weights {
  source: 'COURSE' | 'SCHOOL';
  passMark: number;
  notes: string | null;
  bands: GradeBand[];
  updatedAt: string | null;
}

export interface CourseOverride extends Weights {
  passMark: number;
  notes: string | null;
  updatedAt: string;
  updatedBy: string | null;
}

export interface GradingSettings {
  school: SchoolScheme;
  courses: { course: { id: string; code: string; title: string; program: { id: string; code: string; name: string } | null }; override: CourseOverride | null }[];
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
  columns: GradeColumns;
}

export const weightOf = (scheme: Weights, component: GradeComponent) =>
  component === 'ASSIGNMENTS' ? scheme.assignmentsWeight : component === 'QUIZZES' ? scheme.quizzesWeight : scheme.examsWeight;

const enc = encodeURIComponent;

export async function getGradingSettings() {
  return (await apiRequest<GradingSettings>('/api/grading/settings')).data;
}

export async function saveSchoolScheme(input: Weights & { passMark: number; bands: GradeBand[]; notes?: string | null }) {
  return (await apiRequest<SchoolScheme>('/api/grading/settings/school', { method: 'PUT', body: input })).data;
}

export async function saveCourseScheme(courseId: string, input: Weights & { passMark: number; notes?: string | null }) {
  return (await apiRequest<CourseScheme>(`/api/grading/courses/${enc(courseId)}`, { method: 'PUT', body: input })).data;
}

export async function resetCourseScheme(courseId: string) {
  return (await apiRequest<CourseScheme>(`/api/grading/courses/${enc(courseId)}`, { method: 'DELETE' })).data;
}

export async function getGradebook(courseId: string) {
  return (await apiRequest<Gradebook>(`/api/grading/courses/${enc(courseId)}/gradebook`)).data;
}

export async function getMyGrades() {
  return (await apiRequest<{ courses: MyCourseGrade[]; bands: GradeBand[] }>('/api/grading/mine')).data;
}
