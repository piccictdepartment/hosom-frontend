
import type { RoleSlug } from './demo-data';

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || 'http://localhost:4000';

export const TOKEN_STORAGE_KEY = 'hosom_auth_token';
export const DEMO_MODE_STORAGE_KEY = 'hosom_demo_mode';

export type BackendRole =
  | 'STUDENT'
  | 'LECTURER'
  | 'SECRETARIAT'
  | 'FINANCE'
  | 'ADMINISTRATION'
  | 'HEAD_OF_PROGRAMS'
  | 'HEAD_OF_HOSOM'
  | 'DIRECTOR'
  | 'MEDIA'
  | 'SYSTEM_ADMIN';

const ROLE_TO_SLUG: Record<BackendRole, RoleSlug> = {
  STUDENT: 'student',
  LECTURER: 'lecturer',
  SECRETARIAT: 'secretariat',
  FINANCE: 'finance',
  ADMINISTRATION: 'administration',
  HEAD_OF_PROGRAMS: 'head-of-programs',
  HEAD_OF_HOSOM: 'head-of-hosom',
  DIRECTOR: 'director',
  MEDIA: 'media',
  SYSTEM_ADMIN: 'system-admin',
};

export function roleEnumToSlug(role: BackendRole): RoleSlug {
  return ROLE_TO_SLUG[role];
}

export interface ProgramRecord {
  id: string;
  code: string;
  name: string;
  awardType: string;
  duration: string | null;
  description: string | null;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProgramInput {
  code: string;
  name: string;
  awardType: string;
  duration?: string | null;
  description?: string | null;
  isActive?: boolean;
}

export interface CourseRecord {
  id: string;
  code: string;
  title: string;
  description: string | null;
  credits: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  createdAt?: string;
  updatedAt?: string;
}

export interface CourseInput {
  code: string;
  title: string;
  description?: string | null;
  credits?: number;
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
}

export interface HopCourseRecord {
  id: string;
  code: string;
  title: string;
  description: string | null;
  credits: number;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  hopProgramId: string | null;
  referenceCourseId: string | null;
  hopProgram?: {
    id: string;
    code: string;
    name: string;
  } | null;
  referenceCourse?: {
    id: string;
    code: string;
    title: string;
  } | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface HopCourseInput {
  code: string;
  title: string;
  description?: string | null;
  credits?: number;
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  hopProgramId?: string | null;
  referenceCourseId?: string | null;
}

export interface HopProgramRecord {
  id: string;
  code: string;
  name: string;
  awardType: string;
  duration: string | null;
  description: string | null;
  isActive: boolean;
  referenceProgramId: string | null;
  referenceProgram?: {
    id: string;
    code: string;
    name: string;
  } | null;
  courses?: HopCourseRecord[];
  _count?: {
    courses: number;
    intakePrograms: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface HopProgramInput {
  code: string;
  name: string;
  awardType: string;
  duration?: string | null;
  description?: string | null;
  isActive?: boolean;
  referenceProgramId?: string | null;
}

export interface CourseSummary {
  id: string;
  code: string;
  title: string;
  description?: string | null;
  credits: number;
  status: string;
  _count?: { enrollments: number };
}

export interface StudentRecord {
  id: string;
  userId?: string;
  studentNumber: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'GRADUATED' | 'WITHDRAWN' | 'PENDING';
  gender: string | null;
  dateOfBirth: string | null;
  nationality: string | null;
  address: string | null;
  district: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  program: string | null;
  intake: string | null;
  yearOfStudy: number | null;
  modeOfLearning: string | null;
  user?: {
    id: string;
    firstName: string;
    middleName: string | null;
    surname: string;
    email: string;
    phone: string | null;
    role: BackendRole;
    isActive: boolean;
  };
  enrollments?: {
    id: string;
    status: string;
    enrolledAt: string;
    course: CourseSummary;
  }[];
}

export interface AuthUser {
  id: string;
  firstName: string;
  middleName: string | null;
  surname: string;
  email: string;
  phone: string | null;
  role: BackendRole;
  isActive: boolean;
  loggedInAt: string | null;
  student: StudentRecord | null;
  taughtCourses: {
    id: string;
    isPrimary: boolean;
    course: CourseSummary;
  }[];
}

export interface SessionRecord {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  lastUsedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

export interface CourseUnitRecord {
  id: string;
  courseId: string;
  title: string;
  description: string | null;
  order: number;
}

export interface LearningMaterialRecord {
  id: string;
  courseId: string;
  unitId: string | null;
  title: string;
  description: string | null;
  body: string | null;
  type: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  order: number;
  url: string | null;
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  allowDownload: boolean;
  approvedExternal: boolean;
  publishedAt: string | null;
  expiresAt: string | null;
  course?: { id: string; code: string; title: string };
  unit?: { id: string; title: string; order: number } | null;
  createdBy?: { id: string; firstName: string; surname: string };
}

export interface AssignmentRecord {
  id: string;
  courseId: string;
  title: string;
  instructions: string;
  totalMarks: number;
  submissionFormat: 'FILE' | 'TEXT' | 'BOTH';
  attachmentName: string | null;
  attachmentUrl: string | null;
  deadline: string;
  allowLate: boolean;
  status: 'DRAFT' | 'PUBLISHED' | 'CLOSED' | 'ARCHIVED';
  publishedAt: string | null;
  course?: { id: string; code: string; title: string };
  _count?: { submissions: number };
}

export interface AssignmentSubmissionRecord {
  id: string;
  assignmentId: string;
  studentId: string;
  answerText: string | null;
  attachmentName: string | null;
  attachmentUrl: string | null;
  status: string;
  mark: number | null;
  feedback: string | null;
  submittedAt: string;
  isLate: boolean;
  assignment?: {
    id: string;
    title: string;
    courseId: string;
    totalMarks: number;
    deadline: string;
    course?: { id: string; code: string; title: string };
  };
  student?: {
    id: string;
    studentNumber: string | null;
    program: string | null;
    user: { id: string; firstName: string; surname: string; email: string };
  };
}

// ------------------------------------------------------
// FEES COLLECTION MANAGEMENT
// ------------------------------------------------------

export type MoneyValue = number | string;

export type FeeStructureStatus = 'ACTIVE' | 'INACTIVE';

export type FeeAccountStatus = 'OPEN' | 'PAID' | 'OVERDUE' | 'CLOSED';

export type FeePaymentMethod =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'AIRTEL_MONEY'
  | 'TNM_MPAMBA'
  | 'OTHER';

export type FeePaymentStatus = 'PENDING' | 'CONFIRMED' | 'REVERSED';

export interface AcademicPeriodRecord {
  id: string;
  name: string;
  academicYear: string;
  semester: string;
  startDate: string | null;
  endDate: string | null;
  isCurrent: boolean;
}

export interface FeeStructureRecord {
  id: string;
  name: string;
  description: string | null;
  amount: MoneyValue;
  academicPeriodId: string;
  programId: string | null;
  status: FeeStructureStatus;
  dueDate: string | null;
  createdAt: string;
  updatedAt: string;
  academicPeriod: AcademicPeriodRecord;
  program: ProgramRecord | null;
  _count?: {
    accounts: number;
  };
}

export interface FeeStructureInput {
  name: string;
  description?: string | null;
  amount: number;
  academicPeriodId: string;
  programId?: string | null;
  status?: FeeStructureStatus;
  dueDate?: string | null;
}

export interface FeeReceiptRecord {
  id: string;
  paymentId: string;
  receiptNumber: string;
  issuedAt: string;
  issuedById: string;
  issuedBy?: {
    id: string;
    firstName: string;
    surname: string;
  };
}

export interface FeePaymentRecord {
  id: string;
  studentFeeAccountId: string;
  amount: MoneyValue;
  method: FeePaymentMethod;
  reference: string | null;
  status: FeePaymentStatus;
  paidAt: string;
  recordedById: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  receipt?: FeeReceiptRecord | null;
  recordedBy?: {
    id: string;
    firstName: string;
    surname: string;
  };
}

export interface FeeAccountRecord {
  id: string;
  studentId: string;
  feeStructureId: string;
  amountDue: MoneyValue;
  amountPaid: MoneyValue;
  balance: MoneyValue;
  status: FeeAccountStatus;
  createdAt: string;
  updatedAt: string;
  student: {
    id: string;
    studentNumber: string | null;
    program: string | null;
    user: {
      id: string;
      firstName: string;
      middleName: string | null;
      surname: string;
      email: string;
      phone: string | null;
    };
  };
  feeStructure: FeeStructureRecord;
  payments: FeePaymentRecord[];
}

export interface FeeAccountListFilters {
  search?: string;
  feeStructureId?: string;
  studentId?: string;
  status?: FeeAccountStatus;
}

export interface FeeStructureListFilters {
  search?: string;
  academicPeriodId?: string;
  programId?: string;
  status?: FeeStructureStatus;
}

export interface FeePaymentInput {
  amount: number;
  method: FeePaymentMethod;
  reference?: string | null;
  paidAt?: string;
  notes?: string | null;
}

export interface FeePaymentListFilters {
  studentFeeAccountId?: string;
  status?: FeePaymentStatus;
  method?: FeePaymentMethod;
}

export interface RecordFeePaymentResult {
  payment: FeePaymentRecord;
  receipt: FeeReceiptRecord;
  account: FeeAccountRecord;
}

export interface GenerateFeeAccountsResult {
  feeStructureId: string;
  eligibleStudents: number;
  created: number;
  skipped: number;
  message: string;
}

// ------------------------------------------------------
// API ERRORS AND REQUEST HANDLING
// ------------------------------------------------------

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export function getStoredToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null) {
  if (typeof window === 'undefined') return;
  if (token) {
    window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    window.localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  } else {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function isDemoModeEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(DEMO_MODE_STORAGE_KEY) === '1';
}

export function setDemoModeEnabled(enabled: boolean) {
  if (typeof window === 'undefined') return;
  if (enabled) {
    window.localStorage.setItem(DEMO_MODE_STORAGE_KEY, '1');
  } else {
    window.localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
  } = {},
): Promise<{ data: T; meta?: { pagination?: { page: number; limit: number; total: number; totalPages: number } } }> {
  const token = options.token === undefined ? getStoredToken() : options.token;
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      `Could not reach backend server at ${API_BASE_URL}. Make sure hosom-backend is running.`,
    );
  }

  if (response.status === 204) {
    return { data: undefined as T };
  }

  const json = await response.json().catch(() => null);

  if (!response.ok || !json?.success) {
    throw new ApiClientError(
      response.status,
      json?.error?.code || 'REQUEST_FAILED',
      json?.error?.message || `Request failed with status ${response.status}`,
      json?.error?.details,
    );
  }

  return { data: json.data as T, meta: json.meta };
}

// ------------------------------------------------------
// PROGRAMS
// ------------------------------------------------------

export async function listPrograms(): Promise<ProgramRecord[]> {
  const { data } = await apiRequest<ProgramRecord[]>('/api/programs');
  return data;
}

export async function listAcademicPeriods(): Promise<AcademicPeriodRecord[]> {
  const { data } = await apiRequest<AcademicPeriodRecord[]>(
    '/api/payments/academic-periods',
  );

  return data;
}

export async function createProgram(input: ProgramInput): Promise<ProgramRecord> {
  const { data } = await apiRequest<ProgramRecord>('/api/programs', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function updateProgram(id: string, input: Partial<ProgramInput>): Promise<ProgramRecord> {
  const { data } = await apiRequest<ProgramRecord>(`/api/programs/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function deleteProgram(id: string): Promise<void> {
  await apiRequest<void>(`/api/programs/${id}`, { method: 'DELETE' });
}

// ------------------------------------------------------
// COURSES
// ------------------------------------------------------

export async function listCourses(): Promise<CourseRecord[]> {
  const { data } = await apiRequest<CourseRecord[]>('/api/courses');
  return data;
}

export async function createCourse(input: CourseInput): Promise<CourseRecord> {
  const { data } = await apiRequest<CourseRecord>('/api/courses', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function updateCourse(id: string, input: Partial<CourseInput>): Promise<CourseRecord> {
  const { data } = await apiRequest<CourseRecord>(`/api/courses/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function deleteCourse(id: string): Promise<void> {
  await apiRequest<void>(`/api/courses/${id}`, { method: 'DELETE' });
}

export async function listHopPrograms(params?: { active?: boolean }): Promise<HopProgramRecord[]> {
  const qs = params?.active !== undefined ? `?active=${String(params.active)}` : '';
  const { data } = await apiRequest<HopProgramRecord[]>(`/api/hop-programs${qs}`);
  return data;
}

export async function createHopProgram(input: HopProgramInput): Promise<HopProgramRecord> {
  const { data } = await apiRequest<HopProgramRecord>('/api/hop-programs', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function updateHopProgram(id: string, input: Partial<HopProgramInput>): Promise<HopProgramRecord> {
  const { data } = await apiRequest<HopProgramRecord>(`/api/hop-programs/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function deleteHopProgram(id: string): Promise<void> {
  await apiRequest<void>(`/api/hop-programs/${id}`, { method: 'DELETE' });
}

export async function listHopCourses(params?: { hopProgramId?: string }): Promise<HopCourseRecord[]> {
  const qs = params?.hopProgramId ? `?hopProgramId=${encodeURIComponent(params.hopProgramId)}` : '';
  const { data } = await apiRequest<HopCourseRecord[]>(`/api/hop-courses${qs}`);
  return data;
}

export async function createHopCourse(input: HopCourseInput): Promise<HopCourseRecord> {
  const { data } = await apiRequest<HopCourseRecord>('/api/hop-courses', {
    method: 'POST',
    body: input,
  });
  return data;
}

export async function updateHopCourse(id: string, input: Partial<HopCourseInput>): Promise<HopCourseRecord> {
  const { data } = await apiRequest<HopCourseRecord>(`/api/hop-courses/${id}`, {
    method: 'PATCH',
    body: input,
  });
  return data;
}

export async function deleteHopCourse(id: string): Promise<void> {
  await apiRequest<void>(`/api/hop-courses/${id}`, { method: 'DELETE' });
}

// ------------------------------------------------------
// FEES: FEE STRUCTURES
// ------------------------------------------------------

function buildQueryString(
  filters: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams();

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params.set(key, value);
    }
  });

  const query = params.toString();
  return query ? `?${query}` : '';
}

export async function listFeeStructures(
  filters: FeeStructureListFilters = {},
): Promise<FeeStructureRecord[]> {
  const query = buildQueryString({
    search: filters.search,
    academicPeriodId: filters.academicPeriodId,
    programId: filters.programId,
    status: filters.status,
  });

  const { data } = await apiRequest<FeeStructureRecord[]>(
    `/api/payments/fee-structures${query}`,
  );

  return data;
}

export async function createFeeStructure(
  input: FeeStructureInput,
): Promise<FeeStructureRecord> {
  const { data } = await apiRequest<FeeStructureRecord>(
    '/api/payments/fee-structures',
    {
      method: 'POST',
      body: input,
    },
  );

  return data;
}

export async function updateFeeStructure(
  id: string,
  input: Partial<FeeStructureInput>,
): Promise<FeeStructureRecord> {
  const { data } = await apiRequest<FeeStructureRecord>(
    `/api/payments/fee-structures/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: input,
    },
  );

  return data;
}

export async function deleteFeeStructure(id: string): Promise<void> {
  await apiRequest<void>(
    `/api/payments/fee-structures/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
}

// ------------------------------------------------------
// FEES: STUDENT FEE ACCOUNTS
// ------------------------------------------------------

export async function listFeeAccounts(
  filters: FeeAccountListFilters = {},
): Promise<FeeAccountRecord[]> {
  const query = buildQueryString({
    search: filters.search,
    feeStructureId: filters.feeStructureId,
    studentId: filters.studentId,
    status: filters.status,
  });

  const { data } = await apiRequest<FeeAccountRecord[]>(
    `/api/payments/fee-accounts${query}`,
  );

  return data;
}

export async function generateFeeAccounts(
  feeStructureId: string,
): Promise<GenerateFeeAccountsResult> {
  const { data } = await apiRequest<GenerateFeeAccountsResult>(
    `/api/payments/fee-structures/${encodeURIComponent(feeStructureId)}/generate-accounts`,
    {
      method: 'POST',
      body: {},
    },
  );

  return data;
}

// ------------------------------------------------------
// FEES: PAYMENTS AND RECEIPTS
// ------------------------------------------------------

export async function listFeePayments(
  filters: FeePaymentListFilters = {},
): Promise<FeePaymentRecord[]> {
  const query = buildQueryString({
    studentFeeAccountId: filters.studentFeeAccountId,
    status: filters.status,
    method: filters.method,
  });

  const { data } = await apiRequest<FeePaymentRecord[]>(
    `/api/payments${query}`,
  );

  return data;
}

export async function recordFeePayment(
  accountId: string,
  input: FeePaymentInput,
): Promise<RecordFeePaymentResult> {
  const { data } = await apiRequest<RecordFeePaymentResult>(
    `/api/payments/fee-accounts/${encodeURIComponent(accountId)}/payments`,
    {
      method: 'POST',
      body: input,
    },
  );

  return data;
}
