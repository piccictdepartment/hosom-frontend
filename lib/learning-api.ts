// ------------------------------------------------------
// TEACHING & LEARNING API
// Course offerings, lecturers, materials, live classes, assignments
// and the student learning space.
// ------------------------------------------------------

import { ApiClientError, apiRequest, getApiBaseUrl, getStoredToken } from './api';

type Query = Record<string, string | undefined>;

function qs(params: Query = {}) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== '') search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : '';
}

const id = (value: string) => encodeURIComponent(value);

// ---------- Shared shapes ----------

export interface PersonName {
  id?: string;
  firstName: string;
  middleName?: string | null;
  surname: string;
  email?: string;
  phone?: string | null;
}

export interface PeriodSummary {
  id: string;
  name: string;
  academicYear: string;
  semester: string;
  isCurrent?: boolean;
}

export interface CourseRef {
  id: string;
  code: string;
  title: string;
}

export function fullName(person?: PersonName | null) {
  if (!person) return '—';
  return [person.firstName, person.middleName, person.surname].filter(Boolean).join(' ');
}

export function initials(person?: PersonName | null) {
  if (!person) return '··';
  return `${person.firstName?.[0] ?? ''}${person.surname?.[0] ?? ''}`.toUpperCase();
}

// ---------- Academic periods ----------

export interface AcademicPeriod extends PeriodSummary {
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
  _count?: { courses: number; enrollments: number; programEnrollments: number; liveClasses: number };
}

export interface AcademicPeriodInput {
  name: string;
  academicYear: string;
  semester: string;
  startDate?: string | null;
  endDate?: string | null;
  isCurrent?: boolean;
}

export async function listAcademicPeriodsFull() {
  return (await apiRequest<AcademicPeriod[]>('/api/academic-periods')).data;
}
export async function createAcademicPeriod(input: AcademicPeriodInput) {
  return (await apiRequest<AcademicPeriod>('/api/academic-periods', { method: 'POST', body: input })).data;
}
export async function updateAcademicPeriod(periodId: string, input: Partial<AcademicPeriodInput>) {
  return (await apiRequest<AcademicPeriod>(`/api/academic-periods/${id(periodId)}`, { method: 'PATCH', body: input })).data;
}
export async function setCurrentAcademicPeriod(periodId: string) {
  return (await apiRequest<AcademicPeriod>(`/api/academic-periods/${id(periodId)}/set-current`, { method: 'POST', body: {} })).data;
}
export async function deleteAcademicPeriod(periodId: string) {
  await apiRequest<void>(`/api/academic-periods/${id(periodId)}`, { method: 'DELETE' });
}

// ---------- Course offerings ----------

export interface CoursePlacement {
  id?: string;
  termId: string;
  term: PeriodSummary;
}

export interface CoursePeriodSource {
  academicPeriodId?: string | null;
  academicPeriod?: PeriodSummary | null;
  periods?: PeriodSummary[];
  yearClasses?: CoursePlacement[];
}

/** Semesters this course is taught in, from year placements when they exist. */
export function coursePeriods(course: CoursePeriodSource): PeriodSummary[] {
  if (course.periods?.length) return course.periods;
  const placed = course.yearClasses ?? [];
  if (placed.length) return [...new Map(placed.map((row) => [row.term.id, row.term])).values()];
  return course.academicPeriod ? [course.academicPeriod] : [];
}

export function coursePeriodIds(course: CoursePeriodSource) {
  const periods = coursePeriods(course);
  if (periods.length) return periods.map((period) => period.id);
  const stamped = course.academicPeriodId ?? course.academicPeriod?.id;
  return stamped ? [stamped] : [];
}

export function courseInPeriod(course: CoursePeriodSource, periodId?: string | null) {
  if (!periodId) return true;
  return coursePeriodIds(course).includes(periodId);
}

export function coursePeriodLabel(course: CoursePeriodSource, fallback = 'No period') {
  const names = coursePeriods(course).map((period) => period.name);
  return names.length ? names.join(', ') : fallback;
}

export interface CourseOffering extends CourseRef, CoursePeriodSource {
  description: string | null;
  credits: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  programId: string | null;
  academicPeriodId: string | null;
  program: { id: string; code: string; name: string } | null;
  academicPeriod: PeriodSummary | null;
  lecturers: { id: string; isPrimary: boolean; lecturerId: string; lecturer: PersonName & { id: string } }[];
  _count: { enrollments: number; materials: number; assignments: number };
}

export async function listCourseOfferings(params: { mine?: boolean; academicPeriodId?: string; programId?: string } = {}) {
  return (
    await apiRequest<CourseOffering[]>(
      `/api/courses${qs({ mine: params.mine ? 'true' : undefined, academicPeriodId: params.academicPeriodId, programId: params.programId })}`,
    )
  ).data;
}

export interface CourseEnrollmentRow {
  id: string;
  status: 'ACTIVE' | 'INACTIVE' | 'COMPLETED' | 'DROPPED';
  enrolledAt: string;
  academicPeriodId: string | null;
  student: {
    id: string;
    studentNumber: string | null;
    program: string | null;
    status: string;
    user: PersonName;
  };
}

export async function listCourseEnrollments(courseId: string) {
  return (await apiRequest<CourseEnrollmentRow[]>(`/api/courses/${id(courseId)}/enrollments`)).data;
}

export async function assignLecturerToCourse(courseId: string, lecturerId: string, isPrimary = true) {
  return (await apiRequest(`/api/courses/${id(courseId)}/lecturers`, { method: 'POST', body: { lecturerId, isPrimary } })).data;
}
export async function removeLecturerFromCourse(courseId: string, lecturerId: string) {
  await apiRequest<void>(`/api/courses/${id(courseId)}/lecturers/${id(lecturerId)}`, { method: 'DELETE' });
}

// ---------- Lecturers ----------

export interface LecturerCourseAssignment {
  id: string;
  isPrimary: boolean;
  assignedAt: string;
  course: CourseRef &
    CoursePeriodSource & {
      credits: number;
      status: string;
      program: { id: string; code: string; name: string } | null;
      academicPeriod: PeriodSummary | null;
      _count: { enrollments: number; materials: number; assignments: number };
    };
}

export interface LecturerRecord extends PersonName {
  id: string;
  email: string;
  isActive: boolean;
  loggedInAt: string | null;
  createdAt: string;
  taughtCourses: LecturerCourseAssignment[];
  load?: { courses: number; credits: number; students: number };
}

export async function listLecturers(params: { search?: string; active?: boolean } = {}) {
  return (
    await apiRequest<LecturerRecord[]>(
      `/api/lecturers${qs({ search: params.search, active: params.active === undefined ? undefined : String(params.active) })}`,
    )
  ).data;
}
export async function setLecturerCourses(lecturerId: string, courseIds: string[], primaryCourseIds?: string[]) {
  return (
    await apiRequest<LecturerRecord>(`/api/lecturers/${id(lecturerId)}/courses`, {
      method: 'PUT',
      body: { courseIds, ...(primaryCourseIds ? { primaryCourseIds } : {}) },
    })
  ).data;
}
export async function getMyLecturerRecord() {
  return (await apiRequest<LecturerRecord>('/api/lecturers/me')).data;
}

export interface LecturerDashboard {
  totals: {
    courses: number;
    students: number;
    publishedMaterials: number;
    draftMaterials: number;
    openAssignments: number;
    draftAssignments: number;
    pendingMarking: number;
    upcomingClasses: number;
  };
  courses: (CourseRef & { academicPeriod: { name: string; isCurrent: boolean } | null; _count: { enrollments: number } })[];
  upcomingClasses: (LiveClassBase & { course: { code: string; title: string } })[];
  recentSubmissions: {
    id: string;
    status: SubmissionStatus;
    submittedAt: string;
    isLate: boolean;
    assignment: { id: string; title: string; course: { code: string } };
    student: { studentNumber: string | null; user: PersonName };
  }[];
}
export async function getLecturerDashboard() {
  return (await apiRequest<LecturerDashboard>('/api/lecturers/me/dashboard')).data;
}

export interface RosterStudent {
  student: {
    id: string;
    studentNumber: string | null;
    program: string | null;
    intake: string | null;
    status: string;
    modeOfLearning: string | null;
    user: PersonName;
  };
  courses: { id: string; code: string; title: string; status: string; academicPeriod: string | null; enrolledAt: string }[];
  activeCourses: number;
  attendanceRate: number | null;
  classesHeld: number;
  classesAttended: number;
  submissions: number;
  averageMark: number | null;
}
export async function listMyStudents(params: { courseId?: string; search?: string } = {}) {
  return (await apiRequest<RosterStudent[]>(`/api/lecturers/me/students${qs(params)}`)).data;
}

// ---------- Course units & learning materials ----------

export type MaterialType =
  | 'LESSON'
  | 'COURSE_OUTLINE'
  | 'LECTURE_NOTES'
  | 'PDF_DOCUMENT'
  | 'PRESENTATION'
  | 'VIDEO_LECTURE'
  | 'RECORDED_CLASS'
  | 'AUDIO_RESOURCE'
  | 'READING_MATERIAL'
  | 'BOOK'
  | 'ONLINE_RESOURCE';

export const MATERIAL_TYPE_LABELS: Record<MaterialType, string> = {
  LESSON: 'Lesson',
  COURSE_OUTLINE: 'Course outline',
  LECTURE_NOTES: 'Lecture notes',
  PDF_DOCUMENT: 'PDF document',
  PRESENTATION: 'Presentation',
  VIDEO_LECTURE: 'Video lecture',
  RECORDED_CLASS: 'Recorded class',
  AUDIO_RESOURCE: 'Audio resource',
  READING_MATERIAL: 'Reading material',
  BOOK: 'Book',
  ONLINE_RESOURCE: 'Online resource',
};

export type MaterialStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';

export interface CourseUnit {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  order: number;
}

export interface Material {
  id: string;
  courseId: string;
  unitId: string | null;
  title: string;
  description: string | null;
  body: string | null;
  type: MaterialType;
  status: MaterialStatus;
  order: number;
  url: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  allowDownload: boolean;
  approvedExternal: boolean;
  youtubeVideoId?: string | null;
  /** Storage key of the preview image (video frame or first PDF page), if one was made. */
  thumbnailKey?: string | null;
  durationSeconds?: number | null;
  pageCount?: number | null;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt?: string;
  course?: CourseRef;
  unit?: { id: string; title: string; order: number } | null;
  createdBy?: PersonName;
}

export interface MaterialInput {
  title: string;
  description?: string | null;
  body?: string | null;
  type?: MaterialType;
  status?: MaterialStatus;
  unitId?: string | null;
  order?: number;
  url?: string | null;
  allowDownload?: boolean;
  approvedExternal?: boolean;
}

export async function listCourseMaterials(courseId: string) {
  return (await apiRequest<Material[]>(`/api/courses/${id(courseId)}/materials?limit=100`)).data;
}
export async function createCourseMaterial(courseId: string, input: MaterialInput) {
  return (await apiRequest<Material>(`/api/courses/${id(courseId)}/materials`, { method: 'POST', body: input })).data;
}
export async function updateMaterial(materialId: string, input: Partial<MaterialInput>) {
  return (await apiRequest<Material>(`/api/materials/${id(materialId)}`, { method: 'PATCH', body: input })).data;
}
export async function setMaterialStatus(materialId: string, status: MaterialStatus) {
  return (await apiRequest<Material>(`/api/materials/${id(materialId)}/status`, { method: 'PATCH', body: { status } })).data;
}
export async function deleteMaterial(materialId: string) {
  await apiRequest<void>(`/api/materials/${id(materialId)}`, { method: 'DELETE' });
}
export async function uploadMaterialFile(materialId: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return (await apiRequest<Material>(`/api/materials/${id(materialId)}/file`, { method: 'POST', body: form })).data;
}
/**
 * Stores the preview image for a material. Sent with a plain fetch (not the upload tray):
 * it is a small, automatic follow-up to the file upload the user already watched.
 */
export async function uploadMaterialThumbnail(
  materialId: string,
  image: Blob,
  meta: { durationSeconds?: number | null; pageCount?: number | null; name?: string | null } = {},
) {
  const form = new FormData();
  const base = (meta.name || 'material').replace(/\.[^.]+$/, '');
  form.append('file', image, `${base} (preview).jpg`);
  if (meta.durationSeconds) form.append('durationSeconds', String(Math.round(meta.durationSeconds)));
  if (meta.pageCount) form.append('pageCount', String(meta.pageCount));
  const token = getStoredToken();
  const response = await fetch(`${getApiBaseUrl()}/api/materials/${id(materialId)}/thumbnail`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiClientError(
      response.status,
      json?.error?.code || 'THUMBNAIL_FAILED',
      json?.error?.message || 'The preview could not be saved.',
    );
  }
  return json?.data as Material;
}

/** Protected URL of a material's preview image; the key busts the browser cache when it changes. */
export function materialThumbnailUrl(material: { id: string; thumbnailKey?: string | null }) {
  if (!material.thumbnailKey) return null;
  return `/api/materials/${id(material.id)}/thumbnail?v=${encodeURIComponent(material.thumbnailKey.split('/').pop() ?? '')}`;
}

export async function listCourseUnits(courseId: string) {
  return (await apiRequest<CourseUnit[]>(`/api/courses/${id(courseId)}/units`)).data;
}
export async function createCourseUnit(courseId: string, input: { title: string; description?: string | null; order?: number }) {
  return (await apiRequest<CourseUnit>(`/api/courses/${id(courseId)}/units`, { method: 'POST', body: input })).data;
}

// ---------- Live classes ----------

export type LiveClassStatus = 'DRAFT' | 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
export type LivePhase = 'LIVE' | 'UPCOMING' | 'PAST' | 'DRAFT' | 'CANCELLED';
export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED';

export interface LiveClassBase {
  id: string;
  courseId: string;
  title: string;
  startsAt: string;
  durationMinutes: number;
  platform: string;
  status: LiveClassStatus;
  phase: LivePhase;
}

export interface LiveClass extends LiveClassBase {
  agenda: string | null;
  instructions: string | null;
  meetingUrl: string | null;
  recordingUrl: string | null;
  cancelReason: string | null;
  endsAt: string;
  canJoin: boolean;
  course: CourseRef;
  academicPeriod: PeriodSummary | null;
  host: PersonName;
  _count: { attendance: number };
  myAttendance?: { status: AttendanceStatus; joinedAt: string | null } | null;
}

export interface LiveClassInput {
  courseId: string;
  title: string;
  agenda?: string | null;
  instructions?: string | null;
  startsAt: string;
  durationMinutes: number;
  platform: string;
  meetingUrl?: string | null;
  status?: 'DRAFT' | 'SCHEDULED';
}

export interface LiveClassUpdate extends Partial<Omit<LiveClassInput, 'status'>> {
  status?: LiveClassStatus;
  recordingUrl?: string | null;
  publishRecording?: boolean;
}

export async function listLiveClasses(params: { courseId?: string; phase?: LivePhase; search?: string } = {}) {
  return (await apiRequest<LiveClass[]>(`/api/live-classes${qs(params)}`)).data;
}
export async function createLiveClass(input: LiveClassInput) {
  return (await apiRequest<LiveClass>('/api/live-classes', { method: 'POST', body: input })).data;
}
export async function updateLiveClass(classId: string, input: LiveClassUpdate) {
  return (await apiRequest<LiveClass>(`/api/live-classes/${id(classId)}`, { method: 'PATCH', body: input })).data;
}
export async function cancelLiveClass(classId: string, reason?: string) {
  return (await apiRequest<LiveClass>(`/api/live-classes/${id(classId)}/cancel`, { method: 'POST', body: { reason: reason || null } })).data;
}
export async function deleteLiveClass(classId: string) {
  await apiRequest<void>(`/api/live-classes/${id(classId)}`, { method: 'DELETE' });
}
export async function joinLiveClass(classId: string) {
  return (
    await apiRequest<{ meetingUrl: string | null; platform: string; attendance: { status: AttendanceStatus } }>(
      `/api/live-classes/${id(classId)}/join`,
      { method: 'POST', body: {} },
    )
  ).data;
}

export interface AttendanceSheet {
  liveClass: LiveClass;
  roster: {
    student: { id: string; studentNumber: string | null; program: string | null; user: PersonName };
    status: AttendanceStatus | null;
    joinedAt: string | null;
    note: string | null;
    selfRecorded: boolean;
  }[];
  counts: Record<AttendanceStatus | 'NOT_RECORDED', number>;
}
export async function getAttendanceSheet(classId: string) {
  return (await apiRequest<AttendanceSheet>(`/api/live-classes/${id(classId)}/attendance`)).data;
}
export async function saveAttendanceSheet(
  classId: string,
  records: { studentId: string; status: AttendanceStatus; note?: string | null }[],
  markCompleted = false,
) {
  return (
    await apiRequest<AttendanceSheet>(`/api/live-classes/${id(classId)}/attendance`, {
      method: 'PUT',
      body: { records, markCompleted },
    })
  ).data;
}

// ---------- Assignments & submissions ----------

export type AssignmentStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';
export type SubmissionFormat = 'FILE' | 'TEXT' | 'BOTH';
export type SubmissionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'AWAITING_MARKING'
  | 'MARKED'
  | 'READY_FOR_REVIEW'
  | 'SUBMITTED_FOR_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'PUBLISHED';

export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  DRAFT: 'Draft',
  SUBMITTED: 'Awaiting marking',
  AWAITING_MARKING: 'Awaiting marking',
  MARKED: 'Marked',
  READY_FOR_REVIEW: 'Ready for review',
  SUBMITTED_FOR_REVIEW: 'Submitted for review',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  PUBLISHED: 'Published',
};

export interface Assignment {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  totalMarks: number;
  submissionFormat: SubmissionFormat;
  attachmentName: string | null;
  attachmentUrl: string | null;
  deadline: string;
  allowLate: boolean;
  status: AssignmentStatus;
  publishedAt: string | null;
  createdAt?: string;
  course?: CourseRef;
  createdBy?: PersonName;
  _count?: { submissions: number };
}

export interface AssignmentInput {
  title: string;
  instructions: string;
  totalMarks: number;
  submissionFormat: SubmissionFormat;
  deadline: string;
  allowLate: boolean;
  status?: AssignmentStatus;
}

export async function listAssignments(params: { courseId?: string } = {}) {
  return (await apiRequest<Assignment[]>(`/api/assignments${qs({ ...params, limit: '100' })}`)).data;
}
export async function createCourseAssignment(courseId: string, input: AssignmentInput) {
  return (await apiRequest<Assignment>(`/api/courses/${id(courseId)}/assignments`, { method: 'POST', body: input })).data;
}
export async function updateAssignment(assignmentId: string, input: Partial<AssignmentInput>) {
  return (await apiRequest<Assignment>(`/api/assignments/${id(assignmentId)}`, { method: 'PATCH', body: input })).data;
}
export async function setAssignmentStatus(assignmentId: string, status: AssignmentStatus) {
  return (await apiRequest<Assignment>(`/api/assignments/${id(assignmentId)}/status`, { method: 'PATCH', body: { status } })).data;
}
export async function deleteAssignment(assignmentId: string) {
  await apiRequest<void>(`/api/assignments/${id(assignmentId)}`, { method: 'DELETE' });
}
export async function uploadAssignmentAttachment(assignmentId: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  return (await apiRequest<Assignment>(`/api/assignments/${id(assignmentId)}/attachment`, { method: 'POST', body: form })).data;
}

export interface Submission {
  id: string;
  assignmentId: string;
  studentId: string;
  answerText: string | null;
  attachmentName: string | null;
  attachmentUrl: string | null;
  status: SubmissionStatus;
  mark: number | null;
  feedback: string | null;
  submittedAt: string;
  gradedAt?: string | null;
  isLate: boolean;
  assignment?: {
    id: string;
    title: string;
    totalMarks: number;
    deadline: string;
    submissionFormat?: SubmissionFormat;
    course?: CourseRef;
  };
  student?: { id: string; studentNumber: string | null; program: string | null; user: PersonName };
  gradedBy?: PersonName | null;
}

export async function listMySubmissionsInbox(params: { courseId?: string; assignmentId?: string; status?: SubmissionStatus } = {}) {
  return (await apiRequest<Submission[]>(`/api/lecturers/me/submissions${qs(params)}`)).data;
}
export async function gradeSubmission(
  submissionId: string,
  input: { mark: number; feedback?: string | null; status?: 'MARKED' | 'READY_FOR_REVIEW' },
) {
  return (await apiRequest<Submission>(`/api/submissions/${id(submissionId)}/grade`, { method: 'PATCH', body: input })).data;
}
export async function setSubmissionStatus(submissionId: string, status: SubmissionStatus) {
  return (await apiRequest<Submission>(`/api/submissions/${id(submissionId)}/status`, { method: 'PATCH', body: { status } })).data;
}

/** Student: submit text (and optionally a file) for an assignment. */
export async function submitAssignment(assignmentId: string, input: { answerText?: string; file?: File | null; draft?: boolean }) {
  if (input.file) {
    const form = new FormData();
    form.append('file', input.file);
    if (input.answerText) form.append('answerText', input.answerText);
    return (await apiRequest<Submission>(`/api/assignments/${id(assignmentId)}/submissions/file`, { method: 'POST', body: form })).data;
  }
  return (
    await apiRequest<Submission>(`/api/assignments/${id(assignmentId)}/submissions`, {
      method: 'POST',
      body: { answerText: input.answerText ?? null, ...(input.draft ? { status: 'DRAFT' } : {}) },
    })
  ).data;
}

// ---------- Student learning space ----------

export interface MyCourse {
  enrollmentId: string;
  enrollmentStatus: 'ACTIVE' | 'INACTIVE' | 'COMPLETED' | 'DROPPED';
  enrolledAt: string;
  completedAt: string | null;
  academicPeriod: PeriodSummary | null;
  program: { id: string; code: string; name: string } | null;
  course: CourseRef & {
    description: string | null;
    credits: number;
    status: string;
    lecturers: { isPrimary: boolean; lecturer: PersonName }[];
  };
  stats: {
    materials: number;
    materialsCompleted: number;
    assignments: number;
    assignmentsSubmitted: number;
    assignmentsDueSoon: number;
  };
  progress: number;
  nextLiveClass: (LiveClassBase & { phase: LivePhase }) | null;
}

export async function listMyCourses(academicPeriodId?: string) {
  return (await apiRequest<MyCourse[]>(`/api/learning/my-courses${qs({ academicPeriodId })}`)).data;
}

export interface VideoWatchSummary {
  durationSeconds: number | null;
  lastPositionSeconds: number;
  furthestWatchedSeconds: number;
  watchedSeconds: number;
  percentWatched: number;
  completedAt: string | null;
}

export interface WorkspaceMaterial extends Omit<Material, 'status' | 'courseId' | 'approvedExternal'> {
  completedAt: string | null;
  watch?: VideoWatchSummary | null;
}

export interface WatchHeartbeatInput {
  currentTime: number;
  duration: number | null;
  state: 'UNSTARTED' | 'ENDED' | 'PLAYING' | 'PAUSED' | 'BUFFERING' | 'CUED';
  playbackRate: number;
}

export interface WatchHeartbeatResult extends VideoWatchSummary {
  materialId: string;
  youtubeVideoId: string;
  allowedPositionSeconds: number;
  completed: boolean;
  jumpRejected: boolean;
  rateRejected: boolean;
}

export interface WorkspaceAssignment extends Omit<Assignment, 'courseId'> {
  /** `resultFinal` is true once results are published; before that a lecturer's mark is provisional. */
  mySubmission: (Omit<Submission, 'assignmentId' | 'studentId'> & { resultFinal?: boolean }) | null;
  isOpen: boolean;
  isOverdue: boolean;
}

export interface CourseWorkspace {
  course: CourseRef & {
    description: string | null;
    credits: number;
    program: { id: string; code: string; name: string } | null;
    academicPeriod: PeriodSummary | null;
    lecturers: { isPrimary: boolean; lecturer: PersonName }[];
  };
  enrollment: { id: string; enrolledAt: string; academicPeriod: PeriodSummary | null } | null;
  progress: number;
  units: (CourseUnit & { materials: WorkspaceMaterial[] })[];
  generalMaterials: WorkspaceMaterial[];
  assignments: WorkspaceAssignment[];
  liveClasses: (LiveClassBase & {
    agenda: string | null;
    instructions: string | null;
    recordingUrl: string | null;
    cancelReason: string | null;
    hasMeetingLink: boolean;
    host: PersonName;
    myAttendance: { status: AttendanceStatus; joinedAt: string | null } | null;
  })[];
}

export async function getCourseWorkspace(courseId: string) {
  return (await apiRequest<CourseWorkspace>(`/api/learning/courses/${id(courseId)}`)).data;
}
export async function setMaterialCompleted(materialId: string, completed: boolean) {
  await apiRequest(`/api/learning/materials/${id(materialId)}/complete`, { method: completed ? 'POST' : 'DELETE', body: completed ? {} : undefined });
}
export async function reportWatchProgress(materialId: string, input: WatchHeartbeatInput) {
  return (await apiRequest<WatchHeartbeatResult>(`/api/learning/materials/${id(materialId)}/watch-progress`, { method: 'POST', body: input })).data;
}

// ---------- Protected files ----------

/** True for files stored by the backend (served behind authentication). */
export function isStoredFile(url: string | null | undefined): url is string {
  return Boolean(url && url.startsWith('/api/uploads/'));
}

async function readFileResponse(response: Response) {
  if (!response.ok) {
    const json = await response.json().catch(() => null);
    throw new ApiClientError(
      response.status,
      json?.error?.code || 'FILE_UNAVAILABLE',
      json?.error?.message || 'This file could not be opened.',
    );
  }
  return response.blob();
}

/** Fetches a stored or public file and returns the blob, using the session token for backend files. */
export async function fetchProtectedBlob(url: string, download = false): Promise<Blob> {
  if (!url.startsWith('/api/')) {
    return readFileResponse(await fetch(url));
  }
  const token = getStoredToken();
  const downloadQuery = download ? `${url.includes('?') ? '&' : '?'}download=1` : '';
  return readFileResponse(
    await fetch(`${getApiBaseUrl()}${url}${downloadQuery}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

/** Fetches a protected backend file with the session token and returns a local object URL. */
export async function fetchProtectedFile(url: string, download = false): Promise<string> {
  return URL.createObjectURL(await fetchProtectedBlob(url, download));
}

/** Opens or downloads a file: stored files are fetched with auth, external links open directly. */
export async function openResource(url: string, options: { download?: boolean; fileName?: string | null } = {}) {
  if (!isStoredFile(url)) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  const objectUrl = await fetchProtectedFile(url, options.download);
  if (options.download) {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = options.fileName || 'download';
    document.body.appendChild(link);
    link.click();
    link.remove();
  } else {
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
  }
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

// ---------- Formatting helpers ----------

export function formatDateTime(value: string | null | undefined) {
  if (!value) return 'Not set';
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatDate(value: string | null | undefined) {
  if (!value) return 'Not set';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function relativeTime(value: string, now = Date.now()) {
  const diff = new Date(value).getTime() - now;
  const abs = Math.abs(diff);
  if (abs < 60_000) return 'just now';
  const minutes = Math.round(abs / 60000);
  const hours = Math.round(abs / 3600000);
  const days = Math.round(abs / 86400000);
  const text = minutes < 60 ? `${minutes} min` : hours < 48 ? `${hours} h` : `${days} days`;
  return diff >= 0 ? `in ${text}` : `${text} ago`;
}

/** Converts an ISO date to the value format of <input type="datetime-local">. */
export function toLocalInput(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function fromLocalInput(value: string) {
  return new Date(value).toISOString();
}

export function errorMessage(error: unknown) {
  if (error instanceof ApiClientError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}
