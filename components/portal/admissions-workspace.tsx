
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { RoleSlug } from "@/lib/demo-data";
import {
  admissionsApi,
  type AdmissionApplication,
  type AdmissionSelectionBatch,
  type ApplicationStatus,
  type ApprovalDecision,
  type ReviewDecision,
  type SelectionDecision,
} from "@/lib/admissions-api";

type Props = {
  role: RoleSlug;
  section: string;
};

type Notice = {
  type: "success" | "error";
  message: string;
};

const PAGE_LIMIT = 100;

const applicationStatuses: Array<{
  value: ApplicationStatus | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All statuses" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "UNDER_REVIEW", label: "Under review" },
  { value: "RETURNED_FOR_CORRECTION", label: "Returned for correction" },
  { value: "VERIFIED", label: "Verified" },
  { value: "NOT_QUALIFIED", label: "Not qualified" },
  { value: "SELECTED", label: "Selected" },
  { value: "AWAITING_APPROVAL", label: "Awaiting approval" },
  { value: "APPROVED", label: "Approved" },
  { value: "ADMITTED", label: "Admitted" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
  { value: "ENROLLED", label: "Enrolled" },
];

const reviewDecisions: Array<{
  value: ReviewDecision;
  label: string;
}> = [
  { value: "VERIFIED", label: "Verify application" },
  {
    value: "RETURNED_FOR_CORRECTION",
    label: "Return for correction",
  },
  { value: "NOT_QUALIFIED", label: "Mark not qualified" },
];

const selectionDecisions: Array<{
  value: SelectionDecision;
  label: string;
}> = [
  { value: "SELECTED", label: "Selected" },
  { value: "NOT_SELECTED", label: "Not selected" },
  { value: "WAITLISTED", label: "Waitlisted" },
];

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "An unexpected error occurred. Please try again.";
}

function formatDate(value?: string | null): string {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return date.toLocaleDateString();
}

function formatStatus(value?: string | null): string {
  if (!value) return "Unknown";

  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function applicantName(application: AdmissionApplication): string {
  return [
    application.firstName,
    application.middleName,
    application.surname,
  ]
    .filter(Boolean)
    .join(" ");
}

function intakeName(application: AdmissionApplication): string {
  return (
    application.intakeProgram?.intake?.name ||
    application.intakeProgram?.intake?.code ||
    "Intake not specified"
  );
}

function StatusLabel({ status }: { status: string }) {
  const normalized = status.toUpperCase();

  let className = "aw-status aw-status-neutral";
  let dotColor = "#64748b";

  if (
    [
      "VERIFIED",
      "APPROVED",
      "ADMITTED",
      "ENROLLED",
      "FINALIZED",
      "SELECTED",
    ].includes(normalized)
  ) {
    className = "aw-status aw-status-success";
    dotColor = "#16a34a";
  } else if (
    ["REJECTED", "NOT_QUALIFIED", "CLOSED", "WITHDRAWN"].includes(normalized)
  ) {
    className = "aw-status aw-status-danger";
    dotColor = "#dc2626";
  } else if (
    [
      "SUBMITTED",
      "UNDER_REVIEW",
      "AWAITING_APPROVAL",
      "SUBMITTED_FOR_APPROVAL",
      "RETURNED",
      "RETURNED_FOR_CORRECTION",
    ].includes(normalized)
  ) {
    className = "aw-status aw-status-warning";
    dotColor = "#d97706";
  }

  const friendlyLabels: Record<string, string> = {
    SUBMITTED_FOR_APPROVAL: "Pending Approval",
    AWAITING_APPROVAL: "Awaiting Approval",
    RETURNED_FOR_CORRECTION: "Returned for Correction",
    UNDER_REVIEW: "Under Review",
    NOT_QUALIFIED: "Not Qualified",
  };

  const label = friendlyLabels[normalized] ?? formatStatus(status);

  return (
    <span
      className={className}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.4rem",
        padding: "0.2rem 0.6rem",
        borderRadius: "9999px",
        fontSize: "0.75rem",
        fontWeight: 600,
        letterSpacing: "0.01em",
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: "0.45rem",
          height: "0.45rem",
          borderRadius: "9999px",
          backgroundColor: dotColor,
          flexShrink: 0,
        }}
      />
      {label}
    </span>
  );
}

function EmptyState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div
      className="aw-empty"
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        textAlign: "center",
        padding: "2.5rem 1.5rem",
        margin: "0.75rem 0",
        borderRadius: "0.75rem",
        border: "1px dashed #cbd5e1",
        backgroundColor: "#f8fafc",
        gap: "0.5rem",
      }}
    >
      <div
        className="aw-empty-icon"
        style={{
          width: "2.75rem",
          height: "2.75rem",
          borderRadius: "9999px",
          backgroundColor: "#e2e8f0",
          color: "#475569",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1.25rem",
          marginBottom: "0.25rem",
        }}
      >
        ⌕
      </div>
      <h3
        style={{
          margin: 0,
          fontSize: "1rem",
          fontWeight: 600,
          color: "#0f172a",
        }}
      >
        {title}
      </h3>
      <p
        style={{
          margin: 0,
          maxWidth: "28rem",
          fontSize: "0.875rem",
          lineHeight: 1.5,
          color: "#64748b",
        }}
      >
        {description}
      </p>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="aw-loading">
      <span className="aw-spinner" />
      <span>Loading admissions data...</span>
    </div>
  );
}

export function AdmissionsWorkspace({ role, section }: Props) {
  const [applications, setApplications] = useState<AdmissionApplication[]>([]);
  const [batches, setBatches] = useState<AdmissionSelectionBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const [selectedApplication, setSelectedApplication] =
    useState<AdmissionApplication | null>(null);
  const [reviewDecision, setReviewDecision] =
    useState<ReviewDecision>("VERIFIED");
  const [reviewComments, setReviewComments] = useState("");

  const [selectedApplicationIds, setSelectedApplicationIds] = useState<
    string[]
  >([]);
  const [selectedEnrolIds, setSelectedEnrolIds] = useState<string[]>([]);
  const [enrolmentIntakeId, setEnrolmentIntakeId] = useState<string>("ALL");
  const [batchName, setBatchName] = useState("");
  const [approvalComments, setApprovalComments] = useState("");

  const isSecretariat = role === "secretariat";
  const isHeadOfPrograms = role === "head-of-programs";

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setNotice(null);

    try {
      if (section === "Applications") {
        const result = await admissionsApi.listApplications({
          page: 1,
          limit: PAGE_LIMIT,
        });

        setApplications(result.data.data);
        setBatches([]);
      } else if (section === "Admissions") {
        const [applicationResult, batchResult] = await Promise.all([
          admissionsApi.listApplications({
            page: 1,
            limit: PAGE_LIMIT,
          }),
          admissionsApi.listSelectionBatches({
            page: 1,
            limit: PAGE_LIMIT,
          }),
        ]);

        setApplications(applicationResult.data.data);
        setBatches(batchResult.data.data);
      } else if (section === "Admission Approvals") {
        const result = await admissionsApi.listSelectionBatches({
          page: 1,
          limit: PAGE_LIMIT,
          status: "SUBMITTED_FOR_APPROVAL",
        });

        setBatches(result.data.data);
        setApplications([]);
      } else if (section === "Enrolment") {
        const [applicationResult, batchResult] = await Promise.all([
          admissionsApi.listApplications({
            page: 1,
            limit: PAGE_LIMIT,
          }),
          admissionsApi.listSelectionBatches({
            page: 1,
            limit: PAGE_LIMIT,
            status: "APPROVED",
          }),
        ]);

        setApplications(applicationResult.data.data);
        setBatches(batchResult.data.data);
      }
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setLoading(false);
    }
  }, [section]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const filteredApplications = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return applications.filter((application) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          application.reference,
          application.firstName,
          application.middleName,
          application.surname,
          application.email,
          application.phone,
          application.intakeProgram?.program?.name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(normalizedSearch),
          );

      const matchesStatus =
        statusFilter === "ALL" || application.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [applications, search, statusFilter]);

  const batchedApplicationIds = useMemo(() => {
    const ids = new Set<string>();
    for (const batch of batches) {
      if (batch.status === "REJECTED" || batch.status === "RETURNED") continue;
      for (const selection of batch.selections ?? []) {
        const appId = selection.applicationId ?? selection.application?.id;
        if (appId) ids.add(appId);
      }
    }
    return ids;
  }, [batches]);

  const verifiedApplications = useMemo(
    () =>
      applications.filter(
        (application) =>
          application.status === "VERIFIED" &&
          !batchedApplicationIds.has(application.id),
      ),
    [applications, batchedApplicationIds],
  );

  const selectedApplications = useMemo(
    () =>
      verifiedApplications.filter((application) =>
        selectedApplicationIds.includes(application.id),
      ),
    [verifiedApplications, selectedApplicationIds],
  );

  const selectedIntakeIds = useMemo(
    () =>
      Array.from(
        new Set(
          selectedApplications
            .map((application) => application.intakeProgram?.intake?.id)
            .filter((value): value is string => Boolean(value)),
        ),
      ),
    [selectedApplications],
  );

  const enrolmentIntakes = useMemo(() => {
    const map = new Map<string, string>();
    applications.forEach((application) => {
      if (
        ["ADMITTED", "READY_FOR_ENROLMENT", "ENROLLED"].includes(
          application.status,
        )
      ) {
        const intake = application.intakeProgram?.intake;
        if (intake?.id) {
          map.set(intake.id, intake.name || intake.code || "Unnamed intake");
        }
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [applications]);

  const matchesEnrolmentIntake = useCallback(
    (application: AdmissionApplication) =>
      enrolmentIntakeId === "ALL" ||
      application.intakeProgram?.intake?.id === enrolmentIntakeId,
    [enrolmentIntakeId],
  );

  const admissionRegisterApplications = useMemo(
    () =>
      filteredApplications.filter(
        (application) =>
          ["ADMITTED", "READY_FOR_ENROLMENT", "ENROLLED"].includes(
            application.status,
          ) && matchesEnrolmentIntake(application),
      ),
    [filteredApplications, matchesEnrolmentIntake],
  );

  const enrollableRegisterApplications = useMemo(
    () =>
      admissionRegisterApplications.filter((application) =>
        ["ADMITTED", "READY_FOR_ENROLMENT"].includes(application.status),
      ),
    [admissionRegisterApplications],
  );

  const enrolledStudents = useMemo(
    () =>
      filteredApplications.filter(
        (application) =>
          application.status === "ENROLLED" &&
          matchesEnrolmentIntake(application),
      ),
    [filteredApplications, matchesEnrolmentIntake],
  );

  const selectedIntakeLabel = useMemo(() => {
    if (enrolmentIntakeId === "ALL") return "all intakes";
    return (
      enrolmentIntakes.find((intake) => intake.id === enrolmentIntakeId)
        ?.name || "selected intake"
    );
  }, [enrolmentIntakeId, enrolmentIntakes]);

  const selectedIntakeId =
    selectedIntakeIds.length === 1 ? selectedIntakeIds[0] : "";

  const toggleApplication = (applicationId: string) => {
    setSelectedApplicationIds((current) =>
      current.includes(applicationId)
        ? current.filter((id) => id !== applicationId)
        : [...current, applicationId],
    );
  };

  const handleReview = async () => {
    if (!selectedApplication) return;

    setBusy("review");

    try {
      await admissionsApi.reviewApplication(
        selectedApplication.id,
        reviewDecision,
        reviewComments.trim() || undefined,
      );

      setNotice({
        type: "success",
        message: `Application ${selectedApplication.reference} has been updated.`,
      });

      setSelectedApplication(null);
      setReviewComments("");

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const handleCreateBatch = async () => {
    if (!batchName.trim()) {
      setNotice({
        type: "error",
        message: "Enter a name for this selection batch.",
      });
      return;
    }

    if (!selectedIntakeId) {
      setNotice({
        type: "error",
        message:
          "Select verified applications from one intake only. Applications without an intake cannot be added.",
      });
      return;
    }

    if (selectedApplications.length === 0) {
      setNotice({
        type: "error",
        message: "Select at least one verified application.",
      });
      return;
    }

    setBusy("create-batch");

    try {
      const created = await admissionsApi.createSelectionBatch({
        name: batchName.trim(),
        intakeId: selectedIntakeId,
        applicationIds: selectedApplications.map(
          (application) => application.id,
        ),
      });

      setNotice({
        type: "success",
        message: `Selection batch "${created.data.name}" has been created.`,
      });

      setBatchName("");
      setSelectedApplicationIds([]);

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const handleSelectionDecision = async (
    batchId: string,
    selectionId: string,
    decision: SelectionDecision,
  ) => {
    setBusy(`selection-${selectionId}`);

    try {
      await admissionsApi.updateSelection(batchId, selectionId, {
        decision,
      });

      setNotice({
        type: "success",
        message: "Candidate selection has been updated.",
      });

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const handleSubmitBatch = async (batch: AdmissionSelectionBatch) => {
    const confirmed = window.confirm(
      `Submit "${batch.name}" to the Head of Programs for approval?`,
    );

    if (!confirmed) return;

    setBusy(`submit-${batch.id}`);

    try {
      await admissionsApi.submitSelectionBatch(batch.id);

      setNotice({
        type: "success",
        message: `"${batch.name}" has been submitted for approval.`,
      });

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const handleApproval = async (
    batch: AdmissionSelectionBatch,
    decision: ApprovalDecision,
  ) => {
    const action = formatStatus(decision).toLowerCase();

    const confirmed = window.confirm(
      `Are you sure you want to ${action} the batch "${batch.name}"?`,
    );

    if (!confirmed) return;

    setBusy(`approval-${batch.id}`);

    try {
      await admissionsApi.approveSelectionBatch(
        batch.id,
        decision,
        approvalComments.trim() || undefined,
      );

      setNotice({
        type: "success",
        message: `The batch has been ${action}.`,
      });

      setApprovalComments("");

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const handleFinaliseAdmissions = async (
    batch: AdmissionSelectionBatch,
  ) => {
    const confirmed = window.confirm(
      `Finalise admissions for "${batch.name}"? This will create student records for selected applicants and update their admission statuses. This action should only be performed after approval.`,
    );

    if (!confirmed) return;

    setBusy(`finalise-${batch.id}`);

    try {
      const result = await admissionsApi.finaliseAdmissions(batch.id);

      setNotice({
        type: "success",
        message: `Admissions finalised. ${result.data.admissions.length} student record(s) were created.`,
      });

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const toggleEnrolSelection = (applicationId: string) => {
    setSelectedEnrolIds((current) =>
      current.includes(applicationId)
        ? current.filter((id) => id !== applicationId)
        : [...current, applicationId],
    );
  };

  const toggleAllEnrollable = () => {
    const allIds = enrollableRegisterApplications.map((app) => app.id);
    const allSelected =
      allIds.length > 0 &&
      allIds.every((id) => selectedEnrolIds.includes(id));

    if (allSelected) {
      setSelectedEnrolIds((current) =>
        current.filter((id) => !allIds.includes(id)),
      );
    } else {
      setSelectedEnrolIds((current) =>
        Array.from(new Set([...current, ...allIds])),
      );
    }
  };

  const handleEnrolApplications = async (applicationIds: string[]) => {
    if (applicationIds.length === 0) return;

    const busyKey =
      applicationIds.length === 1
        ? `enrol-${applicationIds[0]}`
        : "enrol-batch";

    setBusy(busyKey);

    try {
      const result = await admissionsApi.enrolApplications(applicationIds);

      setSelectedEnrolIds((current) =>
        current.filter((id) => !applicationIds.includes(id)),
      );

      setNotice({
        type: "success",
        message: `Enrolled ${result.data.enrolledCount} student(s) successfully.`,
      });

      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message: getErrorMessage(error),
      });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = section;

  const pageDescription =
    section === "Applications"
      ? "Review submitted applications, verify applicant information and record review decisions."
      : section === "Admissions"
        ? "Prepare candidate selection batches and submit them for approval."
        : section === "Admission Approvals"
          ? "Review selection batches submitted by the Secretariat and record approval decisions."
          : "Track admitted applicants and finalise approved admission batches.";

  if (
    (section === "Applications" ||
      section === "Admissions" ||
      section === "Enrolment") &&
    !isSecretariat
  ) {
    return (
      <div className="aw-workspace">
        <EmptyState
          title="Access not available"
          description="This workspace is assigned to the Secretariat."
        />
      </div>
    );
  }

  if (section === "Admission Approvals" && !isHeadOfPrograms) {
    return (
      <div className="aw-workspace">
        <EmptyState
          title="Access not available"
          description="Admission approvals are assigned to the Head of Programs."
        />
      </div>
    );
  }

  return (
    <div className="aw-workspace">
      <div className="aw-page-header">
        <div>
          <div className="aw-eyebrow">ADMISSIONS MANAGEMENT</div>
          <h1>{pageTitle}</h1>
          <p>{pageDescription}</p>
        </div>

        <button
          type="button"
          className="aw-button aw-button-secondary"
          onClick={() => void loadWorkspace()}
          disabled={loading || Boolean(busy)}
        >
          ↻ Refresh
        </button>
      </div>

      {notice && (
        <div
          className={`aw-notice ${
            notice.type === "success" ? "aw-notice-success" : "aw-notice-error"
          }`}
          role="alert"
        >
          <span>{notice.message}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setNotice(null)}
          >
            ×
          </button>
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <>
          {section === "Applications" && (
            <>
              <div className="aw-toolbar">
                <div className="aw-search">
                  <span>⌕</span>
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search by applicant, reference, email or phone..."
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value)}
                  aria-label="Filter applications by status"
                >
                  {applicationStatuses.map((status) => (
                    <option key={status.value} value={status.value}>
                      {status.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="aw-summary-row">
                <div className="aw-summary-card">
                  <span>Total applications loaded</span>
                  <strong>{applications.length}</strong>
                </div>

                <div className="aw-summary-card">
                  <span>Verified</span>
                  <strong>
                    {
                      applications.filter(
                        (application) => application.status === "VERIFIED",
                      ).length
                    }
                  </strong>
                </div>

                <div className="aw-summary-card">
                  <span>Under review</span>
                  <strong>
                    {
                      applications.filter(
                        (application) => application.status === "UNDER_REVIEW",
                      ).length
                    }
                  </strong>
                </div>
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Application register</h2>
                    <p>
                      Showing {filteredApplications.length} of{" "}
                      {applications.length} loaded applications
                    </p>
                  </div>
                </div>

                {filteredApplications.length === 0 ? (
                  <EmptyState
                    title="No applications found"
                    description="There are no applications matching your search and filter criteria."
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table">
                      <thead>
                        <tr>
                          <th>Reference</th>
                          <th>Applicant</th>
                          <th>Programme</th>
                          <th>Intake</th>
                          <th>Submitted</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {filteredApplications.map((application) => (
                          <tr key={application.id}>
                            <td className="aw-reference">
                              {application.reference}
                            </td>

                            <td>
                              <strong>{applicantName(application)}</strong>
                              <small>{application.email}</small>
                            </td>

                            <td>
                              {application.intakeProgram?.program?.name || "—"}
                            </td>

                            <td>{intakeName(application)}</td>
                            <td>{formatDate(application.submittedAt)}</td>

                            <td>
                              <StatusLabel status={application.status} />
                            </td>

                            <td>
                              <button
                                type="button"
                                className="aw-button aw-button-small aw-button-primary"
                                onClick={() => {
                                  setSelectedApplication(application);
                                  setReviewDecision("VERIFIED");
                                  setReviewComments("");
                                }}
                              >
                                Review
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {selectedApplication && (
                <div className="aw-modal-backdrop">
                  <div
                    className="aw-modal"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="aw-review-title"
                  >
                    <div className="aw-modal-header">
                      <div>
                        <div className="aw-eyebrow">APPLICATION REVIEW</div>
                        <h2 id="aw-review-title">
                          {applicantName(selectedApplication)}
                        </h2>
                        <p>{selectedApplication.reference}</p>
                      </div>

                      <button
                        type="button"
                        className="aw-icon-button"
                        onClick={() => setSelectedApplication(null)}
                        aria-label="Close review"
                      >
                        ×
                      </button>
                    </div>

                    <div className="aw-detail-grid">
                      <div>
                        <span>Email</span>
                        <strong>{selectedApplication.email}</strong>
                      </div>

                      <div>
                        <span>Phone</span>
                        <strong>{selectedApplication.phone}</strong>
                      </div>

                      <div>
                        <span>Programme</span>
                        <strong>
                          {selectedApplication.intakeProgram?.program?.name ||
                            "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Intake</span>
                        <strong>{intakeName(selectedApplication)}</strong>
                      </div>

                      <div>
                        <span>Qualification</span>
                        <strong>
                          {selectedApplication.qualification || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Current status</span>
                        <strong>
                          {formatStatus(selectedApplication.status)}
                        </strong>
                      </div>

                      <div>
                        <span>Gender</span>
                        <strong>{selectedApplication.gender || "—"}</strong>
                      </div>

                      <div>
                        <span>Age</span>
                        <strong>{selectedApplication.age ?? "—"}</strong>
                      </div>

                      <div>
                        <span>Marital status</span>
                        <strong>
                          {selectedApplication.maritalStatus || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Learning mode</span>
                        <strong>
                          {selectedApplication.learningMode || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>District</span>
                        <strong>{selectedApplication.district || "—"}</strong>
                      </div>

                      <div>
                        <span>Country</span>
                        <strong>{selectedApplication.country || "—"}</strong>
                      </div>

                      <div>
                        <span>Residential address</span>
                        <strong>
                          {selectedApplication.residentialAddress || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Permanent address</span>
                        <strong>
                          {selectedApplication.permanentAddress || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Village</span>
                        <strong>{selectedApplication.village || "—"}</strong>
                      </div>

                      <div>
                        <span>Traditional authority</span>
                        <strong>
                          {selectedApplication.traditionalAuthority || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>PICC status</span>
                        <strong>{selectedApplication.piccStatus || "—"}</strong>
                      </div>

                      <div>
                        <span>Service group</span>
                        <strong>
                          {selectedApplication.serviceGroup || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Denomination</span>
                        <strong>
                          {selectedApplication.denomination || "—"}
                        </strong>
                      </div>

                      <div>
                        <span>Submitted</span>
                        <strong>
                          {formatDate(selectedApplication.submittedAt)}
                        </strong>
                      </div>
                    </div>

                    {selectedApplication.documents &&
                      selectedApplication.documents.length > 0 && (
                        <div className="aw-document-list">
                          <h3>Submitted documents</h3>

                          {selectedApplication.documents.map((document) => (
                            <div key={document.id}>
                              <span>{document.originalName}</span>
                              <small>
                                {formatStatus(document.documentType)}
                              </small>
                            </div>
                          ))}
                        </div>
                      )}

                    <div className="aw-form-field">
                      <label htmlFor="aw-review-decision">
                        Review decision
                      </label>

                      <select
                        id="aw-review-decision"
                        value={reviewDecision}
                        onChange={(event) =>
                          setReviewDecision(
                            event.target.value as ReviewDecision,
                          )
                        }
                      >
                        {reviewDecisions.map((decision) => (
                          <option key={decision.value} value={decision.value}>
                            {decision.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="aw-form-field">
                      <label htmlFor="aw-review-comments">
                        Review comments
                      </label>

                      <textarea
                        id="aw-review-comments"
                        rows={4}
                        value={reviewComments}
                        onChange={(event) =>
                          setReviewComments(event.target.value)
                        }
                        placeholder="Enter review notes or explain what needs correction..."
                      />
                    </div>

                    <div className="aw-modal-actions">
                      <button
                        type="button"
                        className="aw-button aw-button-secondary"
                        onClick={() => setSelectedApplication(null)}
                        disabled={busy === "review"}
                      >
                        Cancel
                      </button>

                      <button
                        type="button"
                        className="aw-button aw-button-primary"
                        onClick={() => void handleReview()}
                        disabled={busy === "review"}
                      >
                        {busy === "review" ? "Saving..." : "Save review"}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {section === "Admissions" && (
            <>
              <div className="aw-summary-row">
                <div className="aw-summary-card">
                  <span>Verified applicants</span>
                  <strong>{verifiedApplications.length}</strong>
                </div>

                <div className="aw-summary-card">
                  <span>Selection batches</span>
                  <strong>{batches.length}</strong>
                </div>

                <div className="aw-summary-card">
                  <span>Awaiting approval</span>
                  <strong>
                    {
                      batches.filter(
                        (batch) =>
                          batch.status === "SUBMITTED_FOR_APPROVAL",
                      ).length
                    }
                  </strong>
                </div>
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Create selection batch</h2>
                    <p>
                      Select verified applicants belonging to the same intake.
                    </p>
                  </div>
                </div>

                <div className="aw-batch-create">
                  <div className="aw-form-field">
                    <label htmlFor="aw-batch-name">Batch name</label>
                    <input
                      id="aw-batch-name"
                      value={batchName}
                      onChange={(event) => setBatchName(event.target.value)}
                      placeholder="e.g. January 2027 Selection Batch 1"
                    />
                  </div>

                  <div className="aw-selection-info">
                    <span>Selected applicants</span>
                    <strong>{selectedApplicationIds.length}</strong>

                    <small>
                      {selectedIntakeIds.length > 1
                        ? "Applicants from multiple intakes selected. Select one intake only."
                        : selectedIntakeIds.length === 1
                          ? selectedApplications[0]
                            ? intakeName(selectedApplications[0])
                            : "One intake selected"
                          : "No intake selected"}
                    </small>
                  </div>

                  <button
                    type="button"
                    className="aw-button aw-button-primary"
                    onClick={() => void handleCreateBatch()}
                    disabled={
                      busy === "create-batch" ||
                      selectedApplications.length === 0 ||
                      selectedIntakeIds.length !== 1
                    }
                  >
                    {busy === "create-batch"
                      ? "Creating..."
                      : "Create selection batch"}
                  </button>
                </div>

                {verifiedApplications.length === 0 ? (
                  <EmptyState
                    title={
                      batchedApplicationIds.size > 0
                        ? "All verified applicants are in batches"
                        : "No verified applicants"
                    }
                    description={
                      batchedApplicationIds.size > 0
                        ? "Every verified applicant has already been included in an active or approved selection batch."
                        : "Applications must be verified in the Applications workspace before they can be included in a selection batch."
                    }
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table">
                      <thead>
                        <tr>
                          <th>
                            <label
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "0.4rem",
                                cursor: "pointer",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={
                                  verifiedApplications.length > 0 &&
                                  verifiedApplications.every((application) =>
                                    selectedApplicationIds.includes(
                                      application.id,
                                    ),
                                  )
                                }
                                onChange={(event) => {
                                  if (event.target.checked) {
                                    setSelectedApplicationIds(
                                      verifiedApplications.map(
                                        (application) => application.id,
                                      ),
                                    );
                                  } else {
                                    setSelectedApplicationIds([]);
                                  }
                                }}
                                aria-label="Select all verified applicants"
                              />
                              <span>Select all</span>
                            </label>
                          </th>
                          <th>Reference</th>
                          <th>Applicant</th>
                          <th>Programme</th>
                          <th>Intake</th>
                        </tr>
                      </thead>

                      <tbody>
                        {verifiedApplications.map((application) => {
                          const checked = selectedApplicationIds.includes(
                            application.id,
                          );

                          return (
                            <tr key={application.id}>
                              <td>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    toggleApplication(application.id)
                                  }
                                  aria-label={`Select ${applicantName(application)}`}
                                />
                              </td>

                              <td className="aw-reference">
                                {application.reference}
                              </td>

                              <td>{applicantName(application)}</td>

                              <td>
                                {application.intakeProgram?.program?.name ||
                                  "—"}
                              </td>

                              <td>{intakeName(application)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Selection batches</h2>
                    <p>
                      Manage candidate decisions and submit completed batches
                      for approval.
                    </p>
                  </div>
                </div>

                {batches.length === 0 ? (
                  <EmptyState
                    title="No selection batches"
                    description="Selection batches created by the Secretariat will appear here."
                  />
                ) : (
                  <div className="aw-batch-list">
                    {batches.map((batch) => (
                      <div className="aw-batch-card" key={batch.id}>
                        <div className="aw-batch-heading">
                          <div>
                            <h3>{batch.name}</h3>
                            <p>
                              {batch.intake?.name || "Intake"} ·{" "}
                              {batch.selections?.length || 0} candidate(s)
                            </p>
                          </div>

                          <StatusLabel status={batch.status} />
                        </div>

                        <div className="aw-batch-content">
                          {batch.selections?.map((selection) => (
                            <div
                              className="aw-selection-row"
                              key={selection.id}
                            >
                              <div>
                                <strong>
                                  {selection.application
                                    ? applicantName(selection.application)
                                    : "Applicant"}
                                </strong>

                                <small>
                                  {selection.application?.reference || "—"}
                                </small>
                              </div>

                              <select
                                value={selection.decision}
                                onChange={(event) =>
                                  void handleSelectionDecision(
                                    batch.id,
                                    selection.id,
                                    event.target.value as SelectionDecision,
                                  )
                                }
                                disabled={
                                  (batch.status !== "DRAFT" &&
                                    batch.status !== "RETURNED") ||
                                  busy === `selection-${selection.id}`
                                }
                                aria-label="Candidate selection decision"
                              >
                                {selectionDecisions.map((decision) => (
                                  <option
                                    key={decision.value}
                                    value={decision.value}
                                  >
                                    {decision.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          ))}
                        </div>

                        <div className="aw-batch-footer">
                          <span>Created {formatDate(batch.createdAt)}</span>

                          {(batch.status === "DRAFT" ||
                            batch.status === "RETURNED") && (
                            <button
                              type="button"
                              className="aw-button aw-button-primary aw-button-small"
                              onClick={() => void handleSubmitBatch(batch)}
                              disabled={busy === `submit-${batch.id}`}
                            >
                              {busy === `submit-${batch.id}`
                                ? "Submitting..."
                                : "Submit for approval"}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {section === "Admission Approvals" && (
            <div className="aw-panel">
              <div className="aw-panel-header">
                <div>
                  <h2>Pending admission approvals</h2>
                  <p>
                    Selection batches submitted by the Secretariat for your
                    decision.
                  </p>
                </div>
              </div>

              {batches.length === 0 ? (
                <EmptyState
                  title="No batches awaiting approval"
                  description="Submitted selection batches will appear here."
                />
              ) : (
                <div className="aw-batch-list">
                  {batches.map((batch) => (
                    <div className="aw-batch-card" key={batch.id}>
                      <div className="aw-batch-heading">
                        <div>
                          <h3>{batch.name}</h3>
                          <p>
                            {batch.intake?.name || "Intake"} ·{" "}
                            {batch.selections?.length || 0} candidate(s)
                          </p>
                        </div>

                        <StatusLabel status={batch.status} />
                      </div>

                      <div className="aw-table-wrap">
                        <table className="aw-table">
                          <thead>
                            <tr>
                              <th>Applicant</th>
                              <th>Reference</th>
                              <th>Programme</th>
                              <th>Decision</th>
                            </tr>
                          </thead>

                          <tbody>
                            {batch.selections?.map((selection) => (
                              <tr key={selection.id}>
                                <td>
                                  {selection.application
                                    ? applicantName(selection.application)
                                    : "—"}
                                </td>

                                <td>
                                  {selection.application?.reference || "—"}
                                </td>

                                <td>
                                  {selection.application?.intakeProgram?.program
                                    ?.name || "—"}
                                </td>

                                <td>
                                  <StatusLabel status={selection.decision} />
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="aw-form-field">
                        <label htmlFor={`aw-approval-comments-${batch.id}`}>
                          Approval comments
                        </label>

                        <textarea
                          id={`aw-approval-comments-${batch.id}`}
                          rows={2}
                          value={approvalComments}
                          onChange={(event) =>
                            setApprovalComments(event.target.value)
                          }
                          placeholder="Add comments for this decision..."
                        />
                      </div>

                      <div className="aw-approval-actions">
                        <button
                          type="button"
                          className="aw-button aw-button-secondary"
                          onClick={() => void handleApproval(batch, "RETURNED")}
                          disabled={busy === `approval-${batch.id}`}
                        >
                          Return to Secretariat
                        </button>

                        <button
                          type="button"
                          className="aw-button aw-button-danger"
                          onClick={() => void handleApproval(batch, "REJECTED")}
                          disabled={busy === `approval-${batch.id}`}
                        >
                          Reject
                        </button>

                        <button
                          type="button"
                          className="aw-button aw-button-primary"
                          onClick={() => void handleApproval(batch, "APPROVED")}
                          disabled={busy === `approval-${batch.id}`}
                        >
                          {busy === `approval-${batch.id}`
                            ? "Saving..."
                            : "Approve batch"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {section === "Enrolment" && (
            <>
              <div className="aw-summary-row">
                <div className="aw-summary-card">
                  <span>Admitted applicants</span>
                  <strong>
                    {
                      applications.filter(
                        (application) => application.status === "ADMITTED",
                      ).length
                    }
                  </strong>
                </div>

                <div className="aw-summary-card">
                  <span>Enrolled applicants</span>
                  <strong>
                    {
                      applications.filter(
                        (application) => application.status === "ENROLLED",
                      ).length
                    }
                  </strong>
                </div>

                <div className="aw-summary-card">
                  <span>Approved batches to finalise</span>
                  <strong>{batches.length}</strong>
                </div>
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Approved batches</h2>
                    <p>
                      Finalise an approved batch to create student records for
                      selected applicants.
                    </p>
                  </div>
                </div>

                {batches.length === 0 ? (
                  <EmptyState
                    title="No approved batches to finalise"
                    description="Batches approved by the Head of Programs will appear here."
                  />
                ) : (
                  <div className="aw-batch-list">
                    {batches.map((batch) => (
                      <div className="aw-batch-card" key={batch.id}>
                        <div className="aw-batch-heading">
                          <div>
                            <h3>{batch.name}</h3>
                            <p>
                              {batch.intake?.name || "Intake"} ·{" "}
                              {batch.selections?.length || 0} candidate(s)
                            </p>
                          </div>

                          <StatusLabel status={batch.status} />
                        </div>

                        <div className="aw-batch-footer">
                          <span>
                            Approved batch · Created{" "}
                            {formatDate(batch.createdAt)}
                          </span>

                          <button
                            type="button"
                            className="aw-button aw-button-primary"
                            onClick={() =>
                              void handleFinaliseAdmissions(batch)
                            }
                            disabled={busy === `finalise-${batch.id}`}
                          >
                            {busy === `finalise-${batch.id}`
                              ? "Finalising..."
                              : "Finalise admissions"}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Applicant admission register</h2>
                    <p>Applicants who have been admitted or enrolled.</p>
                  </div>

                  <div className="aw-toolbar">
                    <select
                      aria-label="Filter by intake"
                      value={enrolmentIntakeId}
                      onChange={(event) => {
                        setEnrolmentIntakeId(event.target.value);
                        setSelectedEnrolIds([]);
                      }}
                    >
                      <option value="ALL">All intakes</option>
                      {enrolmentIntakes.map((intake) => (
                        <option key={intake.id} value={intake.id}>
                          {intake.name}
                        </option>
                      ))}
                    </select>

                    <div className="aw-search aw-search-compact">
                      <span>⌕</span>
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search applicants..."
                      />
                    </div>

                    {selectedEnrolIds.length > 0 && (
                      <button
                        type="button"
                        className="aw-button aw-button-primary"
                        onClick={() =>
                          void handleEnrolApplications(selectedEnrolIds)
                        }
                        disabled={busy !== ""}
                      >
                        {busy === "enrol-batch"
                          ? "Enrolling..."
                          : `Enroll selected (${selectedEnrolIds.length})`}
                      </button>
                    )}

                    {enrollableRegisterApplications.length > 0 && (
                      <button
                        type="button"
                        className="aw-button aw-button-secondary"
                        onClick={() =>
                          void handleEnrolApplications(
                            enrollableRegisterApplications.map((app) => app.id),
                          )
                        }
                        disabled={busy !== ""}
                      >
                        {busy === "enrol-batch"
                          ? "Enrolling..."
                          : `Enroll all admitted (${enrollableRegisterApplications.length})`}
                      </button>
                    )}
                  </div>
                </div>

                {admissionRegisterApplications.length === 0 ? (
                  <EmptyState
                    title="No admitted applicants"
                    description="Applicants will appear here after their admission batches have been finalised."
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table">
                      <thead>
                        <tr>
                          <th>
                            <input
                              type="checkbox"
                              aria-label="Select all admitted applicants"
                              checked={
                                enrollableRegisterApplications.length > 0 &&
                                enrollableRegisterApplications.every((app) =>
                                  selectedEnrolIds.includes(app.id),
                                )
                              }
                              onChange={toggleAllEnrollable}
                              disabled={
                                enrollableRegisterApplications.length === 0
                              }
                            />
                          </th>
                          <th>Reference</th>
                          <th>Applicant</th>
                          <th>Programme</th>
                          <th>Intake</th>
                          <th>Status</th>
                          <th>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {admissionRegisterApplications.map((application) => {
                          const canEnrol = [
                            "ADMITTED",
                            "READY_FOR_ENROLMENT",
                          ].includes(application.status);

                          return (
                            <tr key={application.id}>
                              <td>
                                {canEnrol ? (
                                  <input
                                    type="checkbox"
                                    aria-label={`Select ${applicantName(application)}`}
                                    checked={selectedEnrolIds.includes(
                                      application.id,
                                    )}
                                    onChange={() =>
                                      toggleEnrolSelection(application.id)
                                    }
                                  />
                                ) : null}
                              </td>

                              <td className="aw-reference">
                                {application.reference}
                              </td>

                              <td>{applicantName(application)}</td>

                              <td>
                                {application.intakeProgram?.program?.name ||
                                  "—"}
                              </td>

                              <td>{intakeName(application)}</td>

                              <td>
                                <StatusLabel status={application.status} />
                              </td>

                              <td>
                                {canEnrol ? (
                                  <button
                                    type="button"
                                    className="aw-button aw-button-small aw-button-primary"
                                    onClick={() =>
                                      void handleEnrolApplications([
                                        application.id,
                                      ])
                                    }
                                    disabled={busy !== ""}
                                  >
                                    {busy === `enrol-${application.id}`
                                      ? "Enrolling..."
                                      : "Enroll"}
                                  </button>
                                ) : (
                                  <span className="aw-muted-text">
                                    Enrolled
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="aw-panel">
                <div className="aw-panel-header">
                  <div>
                    <h2>Currently enrolled students</h2>
                    <p>
                      All enrolled students for {selectedIntakeLabel}.
                    </p>
                  </div>

                  <div className="aw-toolbar">
                    <select
                      aria-label="Filter enrolled students by intake"
                      value={enrolmentIntakeId}
                      onChange={(event) => {
                        setEnrolmentIntakeId(event.target.value);
                        setSelectedEnrolIds([]);
                      }}
                    >
                      <option value="ALL">All intakes</option>
                      {enrolmentIntakes.map((intake) => (
                        <option key={intake.id} value={intake.id}>
                          {intake.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {enrolledStudents.length === 0 ? (
                  <EmptyState
                    title="No enrolled students"
                    description="Enrolled students for this intake will appear here once admitted applicants are enrolled."
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table">
                      <thead>
                        <tr>
                          <th>Student No.</th>
                          <th>Reference</th>
                          <th>Student</th>
                          <th>Programme</th>
                          <th>Intake</th>
                          <th>Status</th>
                        </tr>
                      </thead>

                      <tbody>
                        {enrolledStudents.map((application) => (
                          <tr key={application.id}>
                            <td className="aw-reference">
                              {application.student?.studentNumber || "—"}
                            </td>

                            <td className="aw-reference">
                              {application.reference}
                            </td>

                            <td>{applicantName(application)}</td>

                            <td>
                              {application.intakeProgram?.program?.name || "—"}
                            </td>

                            <td>{intakeName(application)}</td>

                            <td>
                              <StatusLabel status={application.status} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}

      <style jsx>{`
        .aw-workspace {
          display: flex;
          flex-direction: column;
          gap: 22px;
          width: 100%;
          color: var(--foreground, #172033);
        }

        .aw-page-header,
        .aw-panel-header,
        .aw-batch-heading,
        .aw-batch-footer,
        .aw-modal-header,
        .aw-modal-actions,
        .aw-approval-actions {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        .aw-page-header {
          align-items: flex-start;
        }

        .aw-page-header h1 {
          margin: 4px 0 6px;
          font-size: 27px;
          font-weight: 700;
          letter-spacing: -0.7px;
        }

        .aw-page-header p,
        .aw-panel-header p,
        .aw-modal-header p {
          margin: 0;
          color: var(--muted-foreground, #64748b);
          font-size: 13px;
          line-height: 1.6;
        }

        .aw-eyebrow {
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 1.2px;
        }

        .aw-panel {
          min-width: 0;
          overflow: hidden;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 12px;
          background: var(--card, #fff);
        }

        .aw-panel-header {
          padding: 18px 20px;
          border-bottom: 1px solid var(--border, #e2e8f0);
        }

        .aw-panel-header h2 {
          margin: 0 0 4px;
          font-size: 15px;
          font-weight: 700;
        }

        .aw-toolbar {
          display: flex;
          align-items: center;
          gap: 12px;
        }

        .aw-search {
          display: flex;
          flex: 1;
          align-items: center;
          gap: 9px;
          min-width: 180px;
          padding: 0 12px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 8px;
          background: var(--card, #fff);
          color: var(--muted-foreground, #64748b);
        }

        .aw-search input {
          width: 100%;
          min-width: 0;
          height: 40px;
          border: 0;
          outline: 0;
          background: transparent;
          color: var(--foreground, #172033);
          font: inherit;
          font-size: 12px;
        }

        .aw-search-compact {
          flex: 0 1 250px;
        }

        .aw-toolbar select,
        .aw-form-field input,
        .aw-form-field select,
        .aw-form-field textarea,
        .aw-selection-row select {
          min-height: 40px;
          padding: 9px 11px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 8px;
          background: var(--background, #fff);
          color: var(--foreground, #172033);
          font: inherit;
          font-size: 12px;
        }

        .aw-toolbar select {
          min-width: 170px;
        }

        .aw-summary-row {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }

        .aw-summary-card {
          display: flex;
          flex-direction: column;
          gap: 8px;
          padding: 16px 18px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 10px;
          background: var(--card, #fff);
        }

        .aw-summary-card span {
          color: var(--muted-foreground, #64748b);
          font-size: 11px;
        }

        .aw-summary-card strong {
          font-size: 23px;
          font-weight: 700;
        }

        .aw-table-wrap {
          width: 100%;
          overflow-x: auto;
        }

        .aw-table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          white-space: nowrap;
        }

        .aw-table th {
          padding: 12px 15px;
          background: var(--muted, #f8fafc);
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.4px;
          text-transform: uppercase;
        }

        .aw-table td {
          padding: 13px 15px;
          border-top: 1px solid var(--border, #e2e8f0);
          font-size: 12px;
          vertical-align: middle;
        }

        .aw-table td strong,
        .aw-table td small {
          display: block;
        }

        .aw-table td small {
          margin-top: 4px;
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
        }

        .aw-reference {
          color: var(--primary, #3157a4);
          font-weight: 700;
        }

        .aw-status {
          display: inline-flex;
          align-items: center;
          padding: 5px 8px;
          border-radius: 20px;
          font-size: 10px;
          font-weight: 700;
        }

        .aw-status-neutral {
          background: #f1f5f9;
          color: #475569;
        }

        .aw-status-success {
          background: #dcfce7;
          color: #166534;
        }

        .aw-status-warning {
          background: #fef3c7;
          color: #92400e;
        }

        .aw-status-danger {
          background: #fee2e2;
          color: #991b1b;
        }

        .aw-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 39px;
          padding: 9px 14px;
          border: 1px solid transparent;
          border-radius: 8px;
          cursor: pointer;
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          transition: opacity 0.15s ease;
        }

        .aw-button:disabled {
          cursor: not-allowed;
          opacity: 0.55;
        }

        .aw-button-primary {
          background: var(--primary, #3157a4);
          color: white;
        }

        .aw-button-secondary {
          border-color: var(--border, #e2e8f0);
          background: var(--card, #fff);
          color: var(--foreground, #172033);
        }

        .aw-button-danger {
          border-color: #fecaca;
          background: #fff1f2;
          color: #b91c1c;
        }

        .aw-button-small {
          min-height: 31px;
          padding: 6px 10px;
          font-size: 11px;
        }

        .aw-notice {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 14px;
          border: 1px solid;
          border-radius: 8px;
          font-size: 12px;
        }

        .aw-notice button {
          border: 0;
          background: transparent;
          cursor: pointer;
          font-size: 18px;
        }

        .aw-notice-success {
          border-color: #bbf7d0;
          background: #f0fdf4;
          color: #166534;
        }

        .aw-notice-error {
          border-color: #fecaca;
          background: #fef2f2;
          color: #991b1b;
        }

        .aw-empty {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          min-height: 190px;
          padding: 25px;
          text-align: center;
        }

        .aw-empty-icon {
          display: grid;
          width: 38px;
          height: 38px;
          place-items: center;
          margin-bottom: 10px;
          border-radius: 50%;
          background: var(--muted, #f1f5f9);
          color: var(--muted-foreground, #64748b);
          font-size: 22px;
        }

        .aw-empty h3 {
          margin: 0 0 6px;
          font-size: 14px;
          font-weight: 700;
        }

        .aw-empty p {
          max-width: 420px;
          margin: 0;
          color: var(--muted-foreground, #64748b);
          font-size: 12px;
          line-height: 1.6;
        }

        .aw-loading {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          min-height: 180px;
          color: var(--muted-foreground, #64748b);
          font-size: 12px;
        }

        .aw-spinner {
          width: 17px;
          height: 17px;
          border: 2px solid var(--border, #e2e8f0);
          border-top-color: var(--primary, #3157a4);
          border-radius: 50%;
          animation: aw-spin 0.7s linear infinite;
        }

        @keyframes aw-spin {
          to {
            transform: rotate(360deg);
          }
        }

        .aw-batch-create {
          display: grid;
          grid-template-columns: minmax(180px, 1fr) minmax(150px, 0.7fr) auto;
          align-items: end;
          gap: 14px;
          padding: 18px 20px;
        }

        .aw-form-field {
          display: flex;
          flex-direction: column;
          gap: 7px;
          margin: 15px 0;
        }

        .aw-form-field label {
          color: var(--muted-foreground, #64748b);
          font-size: 11px;
          font-weight: 600;
        }

        .aw-form-field input,
        .aw-form-field select,
        .aw-form-field textarea {
          width: 100%;
          box-sizing: border-box;
        }

        .aw-form-field textarea {
          resize: vertical;
        }

        .aw-selection-info {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-height: 40px;
        }

        .aw-selection-info span,
        .aw-selection-info small {
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
        }

        .aw-selection-info strong {
          font-size: 17px;
        }

        .aw-batch-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
          padding: 16px;
        }

        .aw-batch-card {
          overflow: hidden;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 10px;
        }

        .aw-batch-heading {
          padding: 15px 17px;
        }

        .aw-batch-heading h3 {
          margin: 0 0 5px;
          font-size: 14px;
          font-weight: 700;
        }

        .aw-batch-heading p {
          margin: 0;
          color: var(--muted-foreground, #64748b);
          font-size: 11px;
        }

        .aw-batch-content {
          padding: 0 17px;
        }

        .aw-selection-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 11px 0;
          border-top: 1px solid var(--border, #e2e8f0);
        }

        .aw-selection-row strong,
        .aw-selection-row small {
          display: block;
        }

        .aw-selection-row strong {
          font-size: 12px;
        }

        .aw-selection-row small {
          margin-top: 3px;
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
        }

        .aw-selection-row select {
          min-width: 150px;
        }

        .aw-batch-footer {
          padding: 12px 17px;
          border-top: 1px solid var(--border, #e2e8f0);
          background: var(--muted, #f8fafc);
        }

        .aw-batch-footer span {
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
        }

        .aw-approval-actions {
          justify-content: flex-end;
          flex-wrap: wrap;
          padding: 12px 17px;
          border-top: 1px solid var(--border, #e2e8f0);
        }

        .aw-modal-backdrop {
          position: fixed;
          z-index: 100;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow-y: auto;
          padding: 20px;
          background: rgb(15 23 42 / 55%);
        }

        .aw-modal {
          width: min(100%, 650px);
          max-height: calc(100vh - 40px);
          overflow-y: auto;
          padding: 22px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 14px;
          background: var(--card, #fff);
          box-shadow: 0 20px 60px rgb(0 0 0 / 20%);
        }

        .aw-modal-header {
          align-items: flex-start;
          margin-bottom: 18px;
        }

        .aw-modal-header h2 {
          margin: 5px 0;
          font-size: 19px;
        }

        .aw-icon-button {
          width: 32px;
          height: 32px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 7px;
          background: transparent;
          cursor: pointer;
          font-size: 20px;
        }

        .aw-detail-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 13px;
          padding: 15px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 9px;
          background: var(--muted, #f8fafc);
        }

        .aw-detail-grid div {
          display: flex;
          flex-direction: column;
          gap: 5px;
          min-width: 0;
        }

        .aw-detail-grid span {
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
        }

        .aw-detail-grid strong {
          overflow-wrap: anywhere;
          font-size: 12px;
        }

        .aw-document-list {
          margin-top: 17px;
        }

        .aw-document-list h3 {
          margin: 0 0 8px;
          font-size: 12px;
        }

        .aw-document-list div {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          padding: 8px 0;
          border-top: 1px solid var(--border, #e2e8f0);
          font-size: 11px;
        }

        .aw-document-list small {
          color: var(--muted-foreground, #64748b);
        }

        .aw-modal-actions {
          justify-content: flex-end;
          margin-top: 20px;
        }

        @media (max-width: 760px) {
          .aw-page-header,
          .aw-toolbar,
          .aw-panel-header {
            align-items: stretch;
            flex-direction: column;
          }

          .aw-summary-row {
            grid-template-columns: 1fr;
          }

          .aw-batch-create {
            grid-template-columns: 1fr;
          }

          .aw-detail-grid {
            grid-template-columns: 1fr;
          }

          .aw-search-compact {
            flex-basis: auto;
          }

          .aw-approval-actions {
            align-items: stretch;
            flex-direction: column;
          }

          .aw-approval-actions .aw-button {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
}
