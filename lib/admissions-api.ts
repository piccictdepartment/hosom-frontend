
import {
  getApiBaseUrl,
  ApiClientError,
  apiRequest,
  getStoredToken,
} from "@/lib/api";

// ======================================================
// ADMISSIONS TYPES
// ======================================================

export type IntakeStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";

export type ApplicationStatus =
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "RETURNED_FOR_CORRECTION"
  | "VERIFIED"
  | "NOT_QUALIFIED"
  | "SELECTED"
  | "AWAITING_APPROVAL"
  | "APPROVED"
  | "ADMITTED"
  | "REJECTED"
  | "WITHDRAWN"
  | "READY_FOR_ENROLMENT"
  | "ENROLLED";

export type ReviewDecision =
  | "VERIFIED"
  | "RETURNED_FOR_CORRECTION"
  | "NOT_QUALIFIED";

export type SelectionDecision =
  | "SELECTED"
  | "NOT_SELECTED"
  | "WAITLISTED";

export type BatchStatus =
  | "DRAFT"
  | "SUBMITTED_FOR_APPROVAL"
  | "APPROVED"
  | "RETURNED"
  | "REJECTED"
  | "FINALIZED";

export type ApprovalDecision = "APPROVED" | "RETURNED" | "REJECTED";

// ======================================================
// PAGINATION
// ======================================================

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: Pagination;
}

// ======================================================
// INTAKES AND PROGRAMMES
// ======================================================

export interface IntakeProgram {
  id: string;
  intakeId: string;
  programId: string;
  availableSlots?: number | null;
  isOpen: boolean;
  program: {
    id: string;
    code: string;
    name: string;
    awardType?: string;
    duration?: number | null;
  };
}

export interface AdmissionIntake {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  applicationOpensAt?: string | null;
  applicationClosesAt?: string | null;
  status: IntakeStatus;
  programs?: IntakeProgram[];
  createdAt: string;
  updatedAt: string;
}

// ======================================================
// INTAKE MANAGEMENT INPUTS
// ======================================================

export interface CreateIntakeInput {
  name: string;
  code: string;
  description?: string | null;
  applicationOpensAt?: string | null;
  applicationClosesAt?: string | null;
  programIds: string[];
}

export interface UpdateIntakeInput {
  name?: string;
  code?: string;
  description?: string | null;
  applicationOpensAt?: string | null;
  applicationClosesAt?: string | null;
  programIds?: string[];
}

// ======================================================
// PUBLIC APPLICATION SUBMISSION
// ======================================================

export interface SubmitApplicationInput {
  intakeProgramId: string;
  firstName: string;
  middleName?: string | null;
  surname: string;
  gender?: string | null;
  age?: number | null;
  maritalStatus?: string | null;
  phone: string;
  email: string;
  qualification?: string | null;
  residentialAddress?: string | null;
  permanentAddress?: string | null;
  village?: string | null;
  traditionalAuthority?: string | null;
  district?: string | null;
  country?: string | null;
  piccStatus?: string | null;
  serviceGroup?: string | null;
  denomination?: string | null;
  learningMode?: string | null;
}

// ======================================================
// APPLICATION DOCUMENTS
// ======================================================

export interface ApplicationDocument {
  id: string;
  documentType: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
}

// ======================================================
// APPLICATIONS
// ======================================================

export interface AdmissionApplication {
  id: string;
  reference: string;
  intakeProgramId: string;
  firstName: string;
  middleName?: string | null;
  surname: string;
  gender?: string | null;
  age?: number | null;
  maritalStatus?: string | null;
  phone: string;
  email: string;
  qualification?: string | null;
  residentialAddress?: string | null;
  permanentAddress?: string | null;
  village?: string | null;
  traditionalAuthority?: string | null;
  district?: string | null;
  country?: string | null;
  piccStatus?: string | null;
  serviceGroup?: string | null;
  denomination?: string | null;
  learningMode?: string | null;
  status: ApplicationStatus;
  submittedAt: string;
  updatedAt: string;

  intakeProgram?: IntakeProgram & {
    intake?: AdmissionIntake;
  };

  documents?: ApplicationDocument[];

  reviews?: Array<{
    id: string;
    decision: ReviewDecision;
    comments?: string | null;
    reviewedAt: string;
  }>;

  student?: {
    id: string;
    studentNumber?: string | null;
    status: string;
  } | null;
  notifications?: Array<{
    id: string;
    notificationType: string;
    status: "PENDING" | "SENT" | "FAILED";
    sentAt?: string | null;
  }>;
}

// ======================================================
// SELECTIONS
// ======================================================

export interface AdmissionSelection {
  id: string;
  batchId: string;
  applicationId: string;
  decision: SelectionDecision;
  remarks?: string | null;
  application?: AdmissionApplication;
}

export interface AdmissionSelectionBatch {
  id: string;
  name: string;
  intakeId: string;
  status: BatchStatus;
  submittedAt?: string | null;
  createdAt: string;
  intake?: AdmissionIntake;
  selections: AdmissionSelection[];

  approvals?: Array<{
    id: string;
    decision: ApprovalDecision;
    comments?: string | null;
    decidedAt: string;
  }>;
}

// ======================================================
// QUERY PARAMETERS
// ======================================================

export interface ListQuery {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  intakeId?: string;
  intakeProgramId?: string;
}

// ======================================================
// REQUEST HELPERS
// ======================================================

function queryString(values: ListQuery) {
  const params = new URLSearchParams();

  Object.entries(values).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  });

  const query = params.toString();

  return query ? `?${query}` : "";
}

function post<T>(path: string, body?: unknown) {
  return apiRequest<T>(path, {
    method: "POST",
    body: body ?? {},
  });
}

function patch<T>(path: string, body: unknown) {
  return apiRequest<T>(path, {
    method: "PATCH",
    body,
  });
}

// ======================================================
// ADMISSIONS API
// ======================================================

export const admissionsApi = {
  // ====================================================
  // PUBLIC — AVAILABLE INTAKES AND PROGRAMMES
  // ====================================================

  listPublicIntakes() {
    return apiRequest<AdmissionIntake[]>(
      "/api/admissions/public/intakes",
    );
  },

  // ====================================================
  // PUBLIC — SUBMIT APPLICATION
  // ====================================================

  submitApplication(input: SubmitApplicationInput) {
    return post<AdmissionApplication>(
      "/api/admissions/applications",
      input,
    );
  },

  // ====================================================
  // HEAD OF PROGRAMS — INTAKE MANAGEMENT
  // ====================================================

  listIntakes(query: ListQuery = {}) {
    return apiRequest<PaginatedResult<AdmissionIntake>>(
      `/api/admissions/intakes${queryString(query)}`,
    );
  },

  getIntake(intakeId: string) {
    return apiRequest<AdmissionIntake>(
      `/api/admissions/intakes/${encodeURIComponent(intakeId)}`,
    );
  },

  createIntake(input: CreateIntakeInput) {
    return post<AdmissionIntake>(
      "/api/admissions/intakes",
      input,
    );
  },

  updateIntake(
    intakeId: string,
    input: UpdateIntakeInput,
  ) {
    return patch<AdmissionIntake>(
      `/api/admissions/intakes/${encodeURIComponent(intakeId)}`,
      input,
    );
  },

  updateIntakeStatus(
    intakeId: string,
    status: IntakeStatus,
  ) {
    return patch<AdmissionIntake>(
      `/api/admissions/intakes/${encodeURIComponent(intakeId)}/status`,
      { status },
    );
  },

  // ====================================================
  // SECRETARIAT — APPLICATIONS
  // ====================================================

  listApplications(query: ListQuery = {}) {
    return apiRequest<PaginatedResult<AdmissionApplication>>(
      `/api/admissions/applications${queryString(query)}`,
    );
  },

  getApplication(applicationId: string) {
    return apiRequest<AdmissionApplication>(
      `/api/admissions/applications/${encodeURIComponent(applicationId)}`,
    );
  },

  reviewApplication(
    applicationId: string,
    decision: ReviewDecision,
    comments?: string,
  ) {
    return patch<AdmissionApplication>(
      `/api/admissions/applications/${encodeURIComponent(applicationId)}/review`,
      { decision, comments },
    );
  },

  // ====================================================
  // SECRETARIAT — SELECTION BATCHES
  // ====================================================

  listSelectionBatches(query: ListQuery = {}) {
    return apiRequest<PaginatedResult<AdmissionSelectionBatch>>(
      `/api/admissions/selection-batches${queryString(query)}`,
    );
  },

  getSelectionBatch(batchId: string) {
    return apiRequest<AdmissionSelectionBatch>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}`,
    );
  },

  createSelectionBatch(input: {
    name: string;
    intakeId: string;
    applicationIds: string[];
  }) {
    return post<AdmissionSelectionBatch>(
      "/api/admissions/selection-batches",
      input,
    );
  },

  updateSelection(
    batchId: string,
    selectionId: string,
    input: {
      decision: SelectionDecision;
      remarks?: string;
    },
  ) {
    return patch<AdmissionSelection>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/selections/${encodeURIComponent(selectionId)}`,
      input,
    );
  },

  submitSelectionBatch(batchId: string) {
    return post<AdmissionSelectionBatch>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/submit`,
    );
  },

  // ====================================================
  // HEAD OF PROGRAMS — SELECTION APPROVAL
  // ====================================================

  approveSelectionBatch(
    batchId: string,
    decision: ApprovalDecision,
    comments?: string,
  ) {
    return post<{
      batch: AdmissionSelectionBatch;
      approval: AdmissionSelectionBatch["approvals"] extends Array<infer T>
        ? T
        : never;
    }>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/approval`,
      { decision, comments },
    );
  },

  // ====================================================
  // SECRETARIAT — FINALISE ADMISSIONS
  // ====================================================

  finaliseAdmissions(batchId: string) {
    return post<{
      batchId: string;
      admissions: Array<{
        applicationId: string;
      }>;
    }>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/finalise`,
    );
  },

  admitApplications(batchId: string, applicationIds: string[]) {
    return post<{
      batchId: string;
      admittedCount: number;
      admissions: Array<{ applicationId: string }>;
    }>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/admit`,
      { applicationIds },
    );
  },

  sendAdmissionNotifications(batchId: string) {
    return post<{
      sentCount: number;
      failedCount: number;
      failures: Array<{ applicationReference: string; reason: string }>;
    }>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/notifications`,
    );
  },

  forwardToEnrolment(batchId: string) {
    return post<{ forwardedCount: number }>(
      `/api/admissions/selection-batches/${encodeURIComponent(batchId)}/forward-to-enrolment`,
    );
  },

  // ====================================================
  // SECRETARIAT — ENROL ADMITTED APPLICANTS
  // ====================================================

  enrolApplications(applicationIds: string[]) {
    return post<{
      enrolledCount: number;
      applications: Array<{
        applicationId: string;
        studentId: string;
        studentNumber: string;
      }>;
    }>("/api/admissions/enrol", { applicationIds });
  },

  async downloadApplicationDocument(applicationId: string, documentId: string) {
    const token = getStoredToken();
    if (!token) {
      throw new Error("Sign in to view application documents.");
    }

    let response: Response;
    try {
      response = await fetch(
        `${getApiBaseUrl()}/api/admissions/applications/${encodeURIComponent(applicationId)}/documents/${encodeURIComponent(documentId)}/download`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
    } catch {
      throw new Error(`Could not reach backend server at ${getApiBaseUrl()}.`);
    }

    if (!response.ok) {
      const json = await response.json().catch(() => null);
      throw new ApiClientError(
        response.status,
        json?.error?.code || "DOCUMENT_DOWNLOAD_FAILED",
        json?.error?.message || "Could not load this application document.",
      );
    }

    const objectUrl = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = objectUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  },
};
