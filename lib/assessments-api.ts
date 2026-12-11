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

export interface QuestionInput {
  text: string;
  marks: number;
  explanation?: string | null;
  choices: ChoiceInput[];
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
  questions: QuestionInput[];
}

export interface AssessmentStats {
  eligibleStudents: number;
  studentsSubmitted: number;
  submittedAttempts: number;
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
  text: string;
  marks: number;
  explanation: string | null;
  choices: { id: string; order: number; text: string; isCorrect: boolean }[];
}

export interface AssessmentDetail extends Assessment {
  questions: StaffQuestion[];
}

export interface RosterRow {
  student: { id: string; studentNumber: string | null; user: PersonName };
  attempts: number;
  inProgress: boolean;
  best: {
    attemptId: string;
    score: number | null;
    maxScore: number;
    percent: number;
    passed: boolean | null;
    submittedAt: string | null;
    autoSubmitted: boolean;
    durationSeconds: number | null;
  } | null;
}

export interface AssessmentResults {
  assessment: AssessmentDetail;
  roster: RosterRow[];
  questions: {
    id: string;
    order: number;
    text: string;
    marks: number;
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
  phase: AssessmentPhase;
  attemptsUsed: number;
  attemptsLeft: number;
  inProgressAttemptId: string | null;
  inProgressDueAt: string | null;
  lastAttemptId: string | null;
  resultsVisible: boolean;
  resultsMessage: string | null;
  best: { attemptId: string; score: number | null; maxScore: number; percent: number; passed: boolean | null } | null;
  /** Handed-in attempts, oldest first. `percent` is null until marks are released. */
  attempts: { id: string; number: number; startedAt: string; submittedAt: string | null; autoSubmitted: boolean; percent: number | null }[];
}

export interface AttemptQuestion {
  id: string;
  number: number;
  text: string;
  marks: number;
  selectedChoiceId: string | null;
  choices: { id: string; text: string; isCorrect?: boolean }[];
  marksAwarded?: number;
  isCorrect?: boolean;
  explanation?: string | null;
}

export interface AttemptView {
  attempt: {
    id: string;
    number: number;
    status: 'IN_PROGRESS' | 'SUBMITTED';
    startedAt: string;
    dueAt: string;
    submittedAt: string | null;
    autoSubmitted: boolean;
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
  };
  result: { score: number | null; maxScore: number; percent: number; passed: boolean | null; correct: number; answered: number } | null;
  resultsMessage: string | null;
  questions: AttemptQuestion[];
}

export type AnswerInput = { questionId: string; choiceId: string | null };

export async function listMyAssessments(kind?: AssessmentKind) {
  return (await apiRequest<StudentAssessment[]>(`/api/assessments${qs({ kind })}`)).data;
}

export async function getMyAssessment(assessmentId: string) {
  return (await apiRequest<StudentAssessment>(`/api/assessments/${id(assessmentId)}`)).data;
}

/** The page where a student reviews one of their handed-in attempts. */
export const reviewHref = (attemptId: string) => `/portal/student/quizzes-and-exams/review/${encodeURIComponent(attemptId)}`;

export async function startAttempt(assessmentId: string) {
  return (await apiRequest<AttemptView>(`/api/assessments/${id(assessmentId)}/attempts`, { method: 'POST' })).data;
}

export async function getAttempt(attemptId: string) {
  return (await apiRequest<AttemptView>(`/api/assessment-attempts/${id(attemptId)}`)).data;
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
