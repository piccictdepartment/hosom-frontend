// ------------------------------------------------------
// ONLINE ASSESSMENTS API
// Multiple-choice quizzes and exams: lecturers write them, the Head of
// Programs approves them, and enrolled students sit them online.
// ------------------------------------------------------

import { apiRequest } from './api';
import type { CourseRef, PersonName } from './learning-api';

const id = (value: string) => encodeURIComponent(value);

function qs(params: Record<string, string | undefined>) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => value && search.set(key, value));
  const text = search.toString();
  return text ? `?${text}` : '';
}

export type AssessmentKind = 'QUIZ' | 'EXAM';
export type AssessmentStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'CHANGES_REQUESTED' | 'APPROVED' | 'ARCHIVED';
export type AssessmentPhase = 'UPCOMING' | 'OPEN' | 'CLOSED';
export type ResultsRelease = 'IMMEDIATE' | 'AFTER_CLOSE' | 'MANUAL';
export type SecurityMode = 'STANDARD' | 'EXTREME';
export type AttemptStatus = 'IN_PROGRESS' | 'SUBMITTED' | 'VOIDED';

export const KIND_LABELS: Record<AssessmentKind, string> = { QUIZ: 'Quiz', EXAM: 'Exam' };

export const STATUS_LABELS: Record<AssessmentStatus, string> = {
  DRAFT: 'Draft',
  PENDING_APPROVAL: 'Awaiting approval',
  CHANGES_REQUESTED: 'Changes requested',
  APPROVED: 'Approved',
  ARCHIVED: 'Archived',
};

export const PHASE_LABELS: Record<AssessmentPhase, string> = { UPCOMING: 'Opens soon', OPEN: 'Open now', CLOSED: 'Closed' };

export const RELEASE_LABELS: Record<ResultsRelease, string> = {
  IMMEDIATE: 'As soon as they submit',
  AFTER_CLOSE: 'When the paper closes',
  MANUAL: 'When I release them',
};

/** Pill tone for an assessment: approved papers are shown by phase. */
export function assessmentTone(status: AssessmentStatus, phase?: AssessmentPhase) {
  if (status === 'APPROVED') return phase === 'OPEN' ? 'LIVE' : phase === 'UPCOMING' ? 'UPCOMING' : 'CLOSED';
  return status === 'PENDING_APPROVAL' ? 'PENDING' : status;
}

export function assessmentLabel(status: AssessmentStatus, phase?: AssessmentPhase) {
  return status === 'APPROVED' && phase ? PHASE_LABELS[phase] : STATUS_LABELS[status];
}

// ---------- Staff shapes ----------

export interface ChoiceInput {
  text: string;
  isCorrect: boolean;
}

export type QuestionType = 'MCQ' | 'STRUCTURED';
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = { MCQ: 'Multiple choice', STRUCTURED: 'Structured (written)' };

export interface QuestionInput {
  type: QuestionType;
  /** Index into `sections`, when the paper has sections. */
  section?: number | null;
  text: string;
  marks: number;
  explanation?: string | null;
  answerGuide?: string | null;
  /** Structured questions: lines given for the written answer. */
  answerLines?: number | null;
  choices: ChoiceInput[];
}

export interface SectionInput {
  title: string;
  instructions?: string | null;
}

export interface AssessmentInput {
  courseId: string;
  kind: AssessmentKind;
  title: string;
  instructions?: string | null;
  durationMinutes?: number | null;
  opensAt: string;
  closesAt: string;
  maxAttempts: number;
  passMark?: number | null;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  resultsRelease: ResultsRelease;
  showAnswers: boolean;
  securityMode?: SecurityMode;
  requireCamera?: boolean;
  requireFullscreen?: boolean;
  bindSession?: boolean;
  bindIp?: boolean;
  poolSize?: number | null;
  sequentialQuestions?: boolean;
  sections: SectionInput[];
  questions: QuestionInput[];
}

export interface AssessmentStats {
  eligibleStudents: number;
  studentsSubmitted: number;
  submittedAttempts: number;
  /** Handed-in scripts whose written answers still need marks. */
  toMark?: number;
  averagePercent: number | null;
  passRate: number | null;
}

export interface Assessment {
  id: string;
  courseId: string;
  kind: AssessmentKind;
  title: string;
  instructions: string | null;
  durationMinutes: number | null;
  opensAt: string;
  closesAt: string;
  maxAttempts: number;
  passMark: number | null;
  shuffleQuestions: boolean;
  shuffleChoices: boolean;
  resultsRelease: ResultsRelease;
  showAnswers: boolean;
  securityMode?: SecurityMode;
  requireCamera?: boolean;
  requireFullscreen?: boolean;
  bindSession?: boolean;
  bindIp?: boolean;
  poolSize?: number | null;
  sequentialQuestions?: boolean;
  resultsReleasedAt: string | null;
  totalMarks: number;
  status: AssessmentStatus;
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  course: CourseRef;
  createdBy: PersonName;
  reviewedBy: PersonName | null;
  _count: { questions: number; attempts: number };
  phase: AssessmentPhase;
  resultsVisible: boolean;
  stats: AssessmentStats;
}

export interface StaffQuestion {
  id: string;
  order: number;
  type: QuestionType;
  sectionId: string | null;
  text: string;
  marks: number;
  explanation: string | null;
  answerGuide: string | null;
  answerLines: number | null;
  choices: { id: string; order: number; text: string; isCorrect: boolean }[];
}

export interface PaperSection {
  id: string;
  order: number;
  title: string;
  instructions: string | null;
}

export interface AssessmentDetail extends Assessment {
  sections: PaperSection[];
  questions: StaffQuestion[];
}

export interface RosterRow {
  student: { id: string; studentNumber: string | null; user: PersonName };
  attempts: number;
  inProgress: boolean;
  disqualified?: boolean;
  best: {
    attemptId: string;
    score: number | null;
    maxScore: number;
    percent: number;
    passed: boolean | null;
    submittedAt: string | null;
    autoSubmitted: boolean;
    needsMarking?: boolean;
    durationSeconds: number | null;
    voided?: boolean;
  } | null;
}

export interface ScriptToMark {
  attemptId: string;
  number: number;
  submittedAt: string | null;
  student: { id: string; studentNumber: string | null; user: PersonName };
}

export interface AssessmentResults {
  assessment: AssessmentDetail;
  roster: RosterRow[];
  toMark: ScriptToMark[];
  questions: {
    id: string;
    order: number;
    type: QuestionType;
    text: string;
    marks: number;
    averageMarks: number | null;
    answered: number;
    skipped: number;
    correctRate: number | null;
    choices: { id: string; text: string; isCorrect: boolean; picked: number }[];
  }[];
  distribution: { label: string; count: number }[];
  summary: { highest: number | null; lowest: number | null; median: number | null };
}

export async function listAssessments(params: { courseId?: string; kind?: AssessmentKind; status?: AssessmentStatus; search?: string } = {}) {
  return (await apiRequest<Assessment[]>(`/api/assessments${qs(params)}`)).data;
}

export async function getAssessment(assessmentId: string) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}`)).data;
}

export async function createAssessment(input: AssessmentInput) {
  return (await apiRequest<AssessmentDetail>('/api/assessments', { method: 'POST', body: input })).data;
}

export async function updateAssessment(assessmentId: string, input: AssessmentInput) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}`, { method: 'PUT', body: input })).data;
}

export async function deleteAssessment(assessmentId: string) {
  await apiRequest(`/api/assessments/${id(assessmentId)}`, { method: 'DELETE' });
}

const act = (path: string, body?: unknown) => async (assessmentId: string) =>
  (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}/${path}`, { method: 'POST', body })).data;

export const duplicateAssessment = act('duplicate');
export const submitAssessment = act('submit');
export const withdrawAssessment = act('withdraw');
export const releaseAssessmentResults = act('release-results');

export async function approveAssessment(assessmentId: string, note?: string) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}/approve`, { method: 'POST', body: { note: note || null } })).data;
}

export async function requestAssessmentChanges(assessmentId: string, note: string) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}/request-changes`, { method: 'POST', body: { note } })).data;
}

export async function extendAssessment(assessmentId: string, closesAt: string) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}/extend`, { method: 'POST', body: { closesAt } })).data;
}

export type AnswerKeyResult = { assessment: AssessmentDetail; changedQuestions: number; remarkedAttempts: number };

/** Corrects the answer key of a paper that is awaiting approval, live or archived, and re-marks every handed-in attempt. */
export async function updateAnswerKey(assessmentId: string, answers: { questionId: string; choiceId: string }[]) {
  return (await apiRequest<AnswerKeyResult>(`/api/assessments/${id(assessmentId)}/answer-key`, { method: 'PUT', body: { answers } })).data;
}

export async function archiveAssessment(assessmentId: string, archived = true) {
  return (await apiRequest<AssessmentDetail>(`/api/assessments/${id(assessmentId)}/archive`, { method: 'POST', body: { archived } })).data;
}

export async function getAssessmentResults(assessmentId: string) {
  return (await apiRequest<AssessmentResults>(`/api/assessments/${id(assessmentId)}/results`)).data;
}

export interface Script {
  attempt: { id: string; number: number; submittedAt: string | null; autoSubmitted: boolean; score: number | null; maxScore: number; needsMarking: boolean; markedAt: string | null };
  student: { id: string; studentNumber: string | null; user: PersonName };
  sections: PaperSection[];
  questions: {
    id: string;
    order: number;
    sectionId: string | null;
    type: QuestionType;
    text: string;
    marks: number;
    answerGuide: string | null;
    choices: { id: string; text: string; isCorrect: boolean }[];
    answer: { choiceId: string | null; text: string | null; isCorrect: boolean; marksAwarded: number; feedback: string | null; markedAt: string | null } | null;
  }[];
}

export async function getScript(assessmentId: string, attemptId: string) {
  return (await apiRequest<Script>(`/api/assessments/${id(assessmentId)}/scripts/${id(attemptId)}`)).data;
}

export async function markScript(assessmentId: string, attemptId: string, marks: { questionId: string; marksAwarded: number; feedback: string | null }[]) {
  return (await apiRequest<Script>(`/api/assessments/${id(assessmentId)}/scripts/${id(attemptId)}/marks`, { method: 'PUT', body: { marks } })).data;
}

// ---------- Question bank ----------

export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };

export interface BankItemInput {
  courseId: string;
  type: QuestionType;
  text: string;
  marks: number;
  explanation?: string | null;
  answerGuide?: string | null;
  answerLines?: number | null;
  choices: ChoiceInput[];
  topic?: string | null;
  difficulty?: Difficulty | null;
}

export interface BankItem extends BankItemInput {
  id: string;
  explanation: string | null;
  answerGuide: string | null;
  topic: string | null;
  difficulty: Difficulty | null;
  timesUsed: number;
  createdAt: string;
  updatedAt: string;
  course: CourseRef;
  createdBy: PersonName & { id: string };
}

export async function listBank(params: { courseId?: string; type?: QuestionType; topic?: string; difficulty?: Difficulty; search?: string } = {}) {
  return (await apiRequest<{ items: BankItem[]; topics: string[] }>(`/api/question-bank${qs(params)}`)).data;
}
export async function createBankItem(input: BankItemInput) {
  return (await apiRequest<BankItem>('/api/question-bank', { method: 'POST', body: input })).data;
}
export async function saveBankItems(items: BankItemInput[]) {
  return (await apiRequest<{ saved: number; skipped: number }>('/api/question-bank/bulk', { method: 'POST', body: { items } })).data;
}
export async function updateBankItem(itemId: string, input: BankItemInput) {
  return (await apiRequest<BankItem>(`/api/question-bank/${id(itemId)}`, { method: 'PUT', body: input })).data;
}
export async function deleteBankItem(itemId: string) {
  await apiRequest(`/api/question-bank/${id(itemId)}`, { method: 'DELETE' });
}
export async function markBankItemsUsed(ids: string[]) {
  if (ids.length) await apiRequest('/api/question-bank/used', { method: 'POST', body: { ids } });
}

// ---------- Student shapes ----------

export interface StudentAssessment {
  id: string;
  kind: AssessmentKind;
  title: string;
  instructions: string | null;
  course: CourseRef;
  opensAt: string;
  closesAt: string;
  durationMinutes: number | null;
  maxAttempts: number;
  passMark: number | null;
  totalMarks: number;
  questionCount: number;
  securityMode?: SecurityMode;
  requireCamera?: boolean;
  phase: AssessmentPhase;
  attemptsUsed: number;
  attemptsLeft: number;
  inProgressAttemptId: string | null;
  inProgressDueAt: string | null;
  lastAttemptId: string | null;
  resultsVisible: boolean;
  resultsMessage: string | null;
  best: { attemptId: string; score: number | null; maxScore: number; percent: number; passed: boolean | null; voided?: boolean } | null;
  /** Handed-in attempts, oldest first. `percent` is null until marks are released (and written answers marked). */
  attempts: { id: string; number: number; startedAt: string; submittedAt: string | null; autoSubmitted: boolean; percent: number | null; needsMarking?: boolean }[];
}

export interface AttemptQuestion {
  id: string;
  number: number;
  sectionId: string | null;
  type: QuestionType;
  text: string;
  marks: number;
  answerLines?: number | null;
  selectedChoiceId: string | null;
  textAnswer: string | null;
  feedback?: string | null;
  choices: { id: string; text: string; isCorrect?: boolean }[];
  marksAwarded?: number;
  isCorrect?: boolean;
  explanation?: string | null;
}

export interface AttemptView {
  attempt: {
    id: string;
    number: number;
    status: AttemptStatus;
    startedAt: string;
    dueAt: string;
    submittedAt: string | null;
    autoSubmitted: boolean;
    voidReason?: string | null;
    flagged?: boolean;
    currentIndex?: number;
    serverNow: string;
  };
  assessment: {
    id: string;
    kind: AssessmentKind;
    title: string;
    instructions: string | null;
    course: CourseRef;
    totalMarks: number;
    durationMinutes: number | null;
    passMark: number | null;
    closesAt: string;
    sections: PaperSection[];
    securityMode?: SecurityMode;
    requireCamera?: boolean;
    requireFullscreen?: boolean;
    bindSession?: boolean;
    bindIp?: boolean;
    sequentialQuestions?: boolean;
  };
  sitting?: {
    questionCount: number;
    currentIndex: number;
    answeredIds: string[];
    map: { id: string; number: number; answered: boolean }[];
  } | null;
  result: { score: number | null; maxScore: number; percent: number; passed: boolean | null; correct: number; answered: number } | null;
  resultsMessage: string | null;
  questions: AttemptQuestion[];
}

export type AnswerInput = { questionId: string; choiceId?: string | null; text?: string | null };

export async function listMyAssessments(kind?: AssessmentKind) {
  return (await apiRequest<StudentAssessment[]>(`/api/assessments${qs({ kind })}`)).data;
}

export async function getMyAssessment(assessmentId: string) {
  return (await apiRequest<StudentAssessment>(`/api/assessments/${id(assessmentId)}`)).data;
}

/** The page where a student reviews one of their handed-in attempts. */
export const reviewHref = (attemptId: string) => `/portal/student/quizzes-and-exams/review/${encodeURIComponent(attemptId)}`;
export const sitHref = (attemptId: string) => `/portal/student/quizzes-and-exams/sit/${encodeURIComponent(attemptId)}`;
export const beginSitHref = (assessmentId: string) => `/portal/student/quizzes-and-exams/begin/${encodeURIComponent(assessmentId)}`;
export const invigilateHref = (assessmentId: string, portal: 'lecturer' | 'head-of-programs' | 'system-admin' = 'lecturer') =>
  portal === 'head-of-programs'
    ? `/portal/head-of-programs/exam-approval/invigilate/${encodeURIComponent(assessmentId)}`
    : portal === 'system-admin'
      ? `/portal/system-admin/exam-approval/invigilate/${encodeURIComponent(assessmentId)}`
      : `/portal/lecturer/quizzes-and-exams/invigilate/${encodeURIComponent(assessmentId)}`;

export async function startAttempt(assessmentId: string) {
  return (await apiRequest<AttemptView>(`/api/assessments/${id(assessmentId)}/attempts`, { method: 'POST' })).data;
}

export async function getAttempt(attemptId: string, index?: number) {
  const query = index === undefined ? '' : `?index=${index}`;
  return (await apiRequest<AttemptView>(`/api/assessment-attempts/${id(attemptId)}${query}`)).data;
}

export async function exitAttempt(attemptId: string) {
  return (await apiRequest<AttemptView>(`/api/assessment-attempts/${id(attemptId)}/exit`, { method: 'POST' })).data;
}

export async function heartbeatAttempt(attemptId: string) {
  return (await apiRequest<{ ok: boolean; status: string }>(`/api/assessment-attempts/${id(attemptId)}/heartbeat`, { method: 'POST' })).data;
}

export async function navigateAttempt(attemptId: string, index: number) {
  return (await apiRequest<AttemptView>(`/api/assessment-attempts/${id(attemptId)}/navigate`, { method: 'POST', body: { index } })).data;
}

export async function recordSittingEvent(attemptId: string, type: string, meta?: Record<string, unknown>) {
  return (await apiRequest<{ ok: boolean }>(`/api/assessment-attempts/${id(attemptId)}/events`, { method: 'POST', body: { type, meta } })).data;
}

export async function uploadSittingSnapshot(attemptId: string, file: Blob, kind: 'identity' | 'periodic' | 'leave' | 'submit' | 'exit') {
  const body = new FormData();
  body.append('file', file, `${kind}.jpg`);
  return (await apiRequest<{ storageKey: string; url: string }>(`/api/assessment-attempts/${id(attemptId)}/snapshots?kind=${kind}`, { method: 'POST', body })).data;
}

export interface InvigilationDesk {
  assessment: { id: string; title: string; kind: AssessmentKind; course: CourseRef };
  sitters: {
    attemptId: string;
    student: { id: string; studentNumber: string | null; user: PersonName & { profileImageStorageKey?: string | null } };
    startedAt: string;
    dueAt: string;
    lastHeartbeatAt: string | null;
    leaveCount: number;
    flagged: boolean;
    flagReason: string | null;
    identityStorageKey: string | null;
    ipAddress: string | null;
    events: { id: string; type: string; createdAt: string }[];
    snapshots: { id: string; storageKey: string; kind: string; createdAt: string }[];
  }[];
}

export async function getInvigilation(assessmentId: string) {
  return (await apiRequest<InvigilationDesk>(`/api/assessments/${id(assessmentId)}/invigilate`)).data;
}

export async function unlockSitting(assessmentId: string, attemptId: string) {
  return (await apiRequest<InvigilationDesk>(`/api/assessments/${id(assessmentId)}/attempts/${id(attemptId)}/unlock`, { method: 'POST' })).data;
}

export async function disqualifySitting(assessmentId: string, attemptId: string, reason?: string) {
  return (await apiRequest<InvigilationDesk>(`/api/assessments/${id(assessmentId)}/attempts/${id(attemptId)}/disqualify`, { method: 'POST', body: { reason: reason || null } })).data;
}

export async function saveAttemptAnswers(attemptId: string, answers: AnswerInput[]) {
  return (
    await apiRequest<{ saved: number; answered: number; savedAt: string }>(`/api/assessment-attempts/${id(attemptId)}/answers`, {
      method: 'PUT',
      body: { answers },
    })
  ).data;
}

export async function submitAttempt(attemptId: string, answers: AnswerInput[]) {
  return (await apiRequest<AttemptView>(`/api/assessment-attempts/${id(attemptId)}/submit`, { method: 'POST', body: { answers } })).data;
}

/** "1h 05m", "4m 09s". */
export function formatClock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const marksLabel = (value: number) => `${Number.isInteger(value) ? value : value.toFixed(1)} mark${value === 1 ? '' : 's'}`;
