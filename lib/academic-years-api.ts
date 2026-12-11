import { apiRequest } from './api';

export type YearProgrammeStatus = 'OFFERED' | 'SUSPENDED';
export type YearPhase = 'UPCOMING' | 'IN_PROGRESS' | 'ENDED';
export type YearState = 'PLANNING' | 'ACTIVE' | 'PAUSED' | 'CLOSED';

interface Person {
  id: string;
  firstName: string;
  surname: string;
}

export interface CatalogueProgramme {
  id: string;
  code: string;
  name: string;
  awardType: string;
  duration: string | null;
  isActive: boolean;
  _count?: { academicYears: number };
}

export interface CatalogueCourse {
  id: string;
  code: string;
  title: string;
  credits: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  programId: string | null;
  program: { id: string; code: string; name: string } | null;
  lecturers: { isPrimary: boolean; lecturer: Person }[];
}

export interface YearTerm {
  id: string;
  name: string;
  semester: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
}

export interface YearClass {
  id: string;
  academicYearId: string;
  yearProgramId: string;
  courseId: string;
  termId: string;
  yearOfStudy: number | null;
  notes: string | null;
  enrolled: number;
  course: Omit<CatalogueCourse, 'programId' | 'program'>;
  term: { id: string; name: string; semester: string };
}

export interface YearProgramme {
  id: string;
  academicYearId: string;
  programId: string;
  status: YearProgrammeStatus;
  intakeCapacity: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  program: CatalogueProgramme;
  assignedBy: Person | null;
  classes: YearClass[];
  enrolledStudents: number;
  eligibleStudents: number | null;
}

export interface AcademicYear {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  autoStart: boolean;
  startedAt: string | null;
  closedAt: string | null;
  description: string | null;
  createdAt: string;
  updatedAt: string;
  createdBy: Person | null;
  terms: YearTerm[];
  programs: YearProgramme[];
  state: YearState;
  phase: YearPhase;
  nextEvent: { type: 'AUTO_START' | 'AUTO_CLOSE'; date: string } | null;
  readiness: { ready: boolean; blockers: string[]; programmesWithoutClasses: string[] };
  summary: {
    programmes: number;
    offered: number;
    suspended: number;
    intakeCapacity: number;
    terms: number;
    classes: number;
    enrolledStudents: number;
    eligibleStudents: number | null;
  };
}

export interface EnrolmentResult {
  students: number;
  enrolmentsCreated: number;
  skippedCourses: string[];
}

export interface ProgrammeAssignmentInput {
  programId: string;
  intakeCapacity?: number | null;
  notes?: string | null;
  status?: YearProgrammeStatus;
}

export interface AcademicYearInput {
  name: string;
  startDate: string;
  endDate: string;
  description: string | null;
  autoStart: boolean;
}

const base = '/api/academic-years';

export async function listAcademicYears() {
  return (await apiRequest<AcademicYear[]>(base)).data;
}
export async function listYearCatalogue() {
  return (await apiRequest<CatalogueProgramme[]>(`${base}/programmes`)).data;
}
export async function listYearCourses() {
  return (await apiRequest<CatalogueCourse[]>(`${base}/courses`)).data;
}
export async function createAcademicYear(input: AcademicYearInput & { terms: number; programs: ProgrammeAssignmentInput[] }) {
  return (await apiRequest<AcademicYear>(base, { method: 'POST', body: input })).data;
}
export async function updateAcademicYear(id: string, input: Partial<AcademicYearInput>) {
  return (await apiRequest<AcademicYear>(`${base}/${id}`, { method: 'PATCH', body: input })).data;
}
export async function deleteAcademicYear(id: string) {
  await apiRequest<void>(`${base}/${id}`, { method: 'DELETE' });
}

/** Starts (or resumes) the year and enrols the students of each programme in its classes. */
export async function startAcademicYear(id: string) {
  return (await apiRequest<{ year: AcademicYear; enrolment: EnrolmentResult }>(`${base}/${id}/activate`, { method: 'POST' })).data;
}
export async function pauseAcademicYear(id: string) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/deactivate`, { method: 'POST' })).data;
}
export async function closeAcademicYear(id: string) {
  return (await apiRequest<{ year: AcademicYear; enrolmentsCompleted: number }>(`${base}/${id}/close`, { method: 'POST' })).data;
}
export async function syncAcademicYear(id: string) {
  return (await apiRequest<{ year: AcademicYear; enrolment: EnrolmentResult }>(`${base}/${id}/sync`, { method: 'POST' })).data;
}

export async function addYearProgrammes(id: string, programs: ProgrammeAssignmentInput[]) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/programmes`, { method: 'POST', body: { programs } })).data;
}
export async function updateYearProgramme(
  id: string,
  assignmentId: string,
  input: { status?: YearProgrammeStatus; intakeCapacity?: number | null; notes?: string | null },
) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/programmes/${assignmentId}`, { method: 'PATCH', body: input })).data;
}
export async function removeYearProgramme(id: string, assignmentId: string) {
  const result = await apiRequest<AcademicYear>(`${base}/${id}/programmes/${assignmentId}`, { method: 'DELETE' });
  return { year: result.data, dropped: (result.meta as { droppedEnrolments?: number } | undefined)?.droppedEnrolments ?? 0 };
}
export async function copyYearProgrammes(id: string, fromYearId: string, includeClasses = true) {
  return (
    await apiRequest<{ year: AcademicYear; copied: number; classesCopied: number }>(`${base}/${id}/programmes/copy`, {
      method: 'POST',
      body: { fromYearId, includeClasses },
    })
  ).data;
}

export async function addYearTerm(id: string, input: { label: string; startDate: string; endDate: string }) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/terms`, { method: 'POST', body: input })).data;
}
export async function updateYearTerm(id: string, termId: string, input: { label?: string; startDate?: string; endDate?: string }) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/terms/${termId}`, { method: 'PATCH', body: input })).data;
}
export async function removeYearTerm(id: string, termId: string) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/terms/${termId}`, { method: 'DELETE' })).data;
}

export async function addYearClasses(
  id: string,
  input: { yearProgramId: string; termId: string; courses: { courseId: string; yearOfStudy: number | null }[]; notes?: string | null },
) {
  return (await apiRequest<{ year: AcademicYear; enrolment: EnrolmentResult | null }>(`${base}/${id}/classes`, { method: 'POST', body: input })).data;
}
export async function updateYearClass(id: string, classId: string, input: { termId?: string; yearOfStudy?: number | null; notes?: string | null }) {
  return (await apiRequest<AcademicYear>(`${base}/${id}/classes/${classId}`, { method: 'PATCH', body: input })).data;
}
export async function removeYearClass(id: string, classId: string) {
  const result = await apiRequest<AcademicYear>(`${base}/${id}/classes/${classId}`, { method: 'DELETE' });
  return { year: result.data, dropped: (result.meta as { droppedEnrolments?: number } | undefined)?.droppedEnrolments ?? 0 };
}

// ------------------------------------------------------------------ student view

export type StudentYearStatus = 'CURRENT' | 'COMPLETED' | 'UPCOMING';

export interface StudentYearCourse {
  enrollmentId: string;
  status: 'ACTIVE' | 'INACTIVE' | 'COMPLETED' | 'DROPPED';
  enrolledAt: string;
  completedAt: string | null;
  course: { id: string; code: string; title: string; credits: number; lecturers: { isPrimary: boolean; lecturer: Person }[] };
  program: { id: string; code: string; name: string } | null;
  averageMark: number | null;
  publishedMarks: number;
  attendance: { attended: number; sessions: number; rate: number } | null;
}

export interface StudentYear {
  id: string | null;
  key: string;
  name: string;
  startDate: string | null;
  endDate: string | null;
  status: StudentYearStatus;
  terms: { id: string | null; name: string; label: string; startDate: string | null; endDate: string | null; isCurrent: boolean; courses: StudentYearCourse[] }[];
  summary: {
    courses: number;
    completed: number;
    dropped: number;
    credits: number;
    creditsCompleted: number;
    attended: number;
    sessions: number;
    averageMark: number | null;
    attendanceRate: number | null;
  };
}

export async function listMyAcademicYears() {
  return (await apiRequest<StudentYear[]>('/api/learning/academic-years')).data;
}

// ------------------------------------------------------------------ helpers

export const STATE_LABELS: Record<YearState, string> = {
  PLANNING: 'Planning',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  CLOSED: 'Closed',
};

/** Pill tone for a year state, using the shared status colours. */
export function stateTone(state: YearState) {
  return { PLANNING: 'UPCOMING', ACTIVE: 'ACTIVE', PAUSED: 'PARTIAL', CLOSED: 'ENDED' }[state];
}

/** Formats a stored calendar date without shifting it by the browser's timezone. */
export function formatYearDate(value: string | null | undefined) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** How far through its dates a year is, from 0 to 100. */
export function yearProgress(year: { startDate: string; endDate: string }, now = Date.now()) {
  const start = new Date(year.startDate).getTime();
  const end = new Date(year.endDate).getTime() + 86_400_000;
  return Math.max(0, Math.min(100, Math.round(((now - start) / (end - start)) * 100)));
}

/** Suggests the academic year after the latest one, running 1 August to 31 July. */
export function suggestNextYear(years: AcademicYear[]) {
  const latest = years.map((year) => Number(year.name.slice(0, 4))).filter(Boolean);
  const first = latest.length ? Math.max(...latest) + 1 : new Date().getFullYear();
  return { name: `${first}/${first + 1}`, startDate: `${first}-08-01`, endDate: `${first + 1}-07-31` };
}

export function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : word.endsWith('s') ? 'es' : 's'}`;
}
