
"use client";
import { RecordTable, RecordName } from './secretariat-records';
import { WorkDialog } from './work-dialog';

import { useRef } from "react";
import { GraduationCap, CircleCheck, FileText, CircleAlert, ClipboardCheck, ListFilter, Plus, X } from "lucide-react";
import "./secretariat-admissions.css";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Download, Eye, List, Search, Users, Workflow, CalendarDays, RefreshCw } from 'lucide-react';
import './secretariat-dashboard.css';
import './secretariat-applications.css';
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { RoleSlug } from "@/lib/demo-data";
import {
  admissionsApi,
  type AdmissionApplication,
  type AdmissionSelection,
  type AdmissionSelectionBatch,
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

type AdmissionCandidateRow = {
  batch: AdmissionSelectionBatch;
  selection: AdmissionSelection;
  application: AdmissionApplication;
};

type AdmissionCategory =
  | "ALL"
  | "READY"
  | "ADMITTED"
  | "FORWARDED"
  | "ENROLLED"
  | "ATTENTION";

type EnrolmentView = "READY" | "ENROLLED";

const admissionCategories: Array<{
  key: AdmissionCategory;
  label: string;
}> = [
  { key: "ALL", label: "All candidates" },
  { key: "READY", label: "Ready to admit" },
  { key: "ADMITTED", label: "Admitted" },
  { key: "FORWARDED", label: "Sent to Enrolment" },
  { key: "ENROLLED", label: "Enrolled" },
  { key: "ATTENTION", label: "Needs attention" },
];

const PAGE_LIMIT = 100;

const reviewDecisions: Array<{
  value: ReviewDecision;
  label: string;
}> = [
  { value: "VERIFIED", label: "Mark qualified" },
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

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getReviewStatusInfo(application: AdmissionApplication): {
  key: "AWAITING_REVIEW" | ReviewDecision;
  label: string;
  tone: "warning" | "success" | "danger";
} {
  const latestReview = application.reviews?.[0];
  const decision = latestReview?.decision;

  if (decision === "VERIFIED" || application.status === "VERIFIED") {
    return { key: "VERIFIED", label: "Qualified", tone: "success" };
  }
  if (
    decision === "RETURNED_FOR_CORRECTION" ||
    application.status === "RETURNED_FOR_CORRECTION"
  ) {
    return {
      key: "RETURNED_FOR_CORRECTION",
      label: "Returned for correction",
      tone: "warning",
    };
  }
  if (
    decision === "NOT_QUALIFIED" ||
    application.status === "NOT_QUALIFIED"
  ) {
    return { key: "NOT_QUALIFIED", label: "Not qualified", tone: "danger" };
  }

  return {
    key: "AWAITING_REVIEW",
    label: "Awaiting review",
    tone: "warning",
  };
}

const MOVED_TO_ADMISSIONS_STATUSES = new Set<string>([
  "VERIFIED",
  "SELECTED",
  "AWAITING_APPROVAL",
  "APPROVED",
  "ADMITTED",
  "READY_FOR_ENROLMENT",
  "ENROLLED",
]);

const NON_SELECTABLE_STATUSES = new Set<string>([
  ...MOVED_TO_ADMISSIONS_STATUSES,
  "REJECTED",
  "WITHDRAWN",
]);

function formatStatus(value?: string | null): string {
  if (!value) return "Unknown";
  if (value === "VERIFIED") return "Qualified";

  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function admissionCandidateStatusLabel(status: string): string {
  if (status === "APPROVED" || status === "VERIFIED") {
    return "Ready to admit";
  }
  if (status === "READY_FOR_ENROLMENT") {
    return "Sent to Enrolment";
  }
  return formatStatus(status);
}

function getAdmissionCategory(status: string): Exclude<AdmissionCategory, "ALL"> {
  if (status === "APPROVED" || status === "VERIFIED") return "READY";
  if (status === "ADMITTED") return "ADMITTED";
  if (status === "READY_FOR_ENROLMENT") return "FORWARDED";
  if (status === "ENROLLED") return "ENROLLED";
  return "ATTENTION";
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

function candidateDisplayName(application: AdmissionApplication): string {
  const givenNames = [application.firstName, application.middleName]
    .filter(Boolean)
    .join(" ");
  return application.surname
    ? `${application.surname}, ${givenNames}`
    : givenNames;
}

function compareCandidateNames(
  first: AdmissionApplication,
  second: AdmissionApplication,
): number {
  return (
    first.surname.localeCompare(second.surname, "en", { sensitivity: "base" }) ||
    first.firstName.localeCompare(second.firstName, "en", {
      sensitivity: "base",
    }) ||
    first.reference.localeCompare(second.reference, "en", {
      numeric: true,
      sensitivity: "base",
    })
  );
}

function sortSelectionsByCandidateName(
  selections: AdmissionSelection[],
): AdmissionSelection[] {
  return [...selections].sort((first, second) => {
    if (!first.application) return second.application ? 1 : 0;
    if (!second.application) return -1;
    return compareCandidateNames(first.application, second.application);
  });
}

function intakeName(application: AdmissionApplication): string {
  return (
    application.intakeProgram?.intake?.name ||
    application.intakeProgram?.intake?.code ||
    "Intake not specified"
  );
}

function batchApprovalDate(batch: AdmissionSelectionBatch): string {
  return (
    batch.approvals?.find((approval) => approval.decision === "APPROVED")
      ?.decidedAt ||
    batch.submittedAt ||
    batch.createdAt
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

  const [statusFilter, setStatusFilter] = useState("ALL");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const isInbox = section === "Applications" && role === "secretariat";
  const [search, setSearch] = useState("");
  const [programmeFilter, setProgrammeFilter] = useState("ALL");
  const [checkedApplicationIds, setCheckedApplicationIds] = useState<string[]>(
    [],
  );
  const [activityOpen, setActivityOpen] = useState(false);
  const [documentBusy, setDocumentBusy] = useState("");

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
  const [readyOpen, setReadyOpen] = useState(false);
  const [enrolIds, setEnrolIds] = useState<string[]>([]);
  function reviewEnrolment(ids: string[]) {
    setNotice(null);
    setEnrolIds(ids);
  }
  const [enrolmentView, setEnrolmentView] =
    useState<EnrolmentView>("READY");
  const [admissionIntakeFilter, setAdmissionIntakeFilter] =
    useState<string>("ALL");
  const [admissionCategory, setAdmissionCategory] =
    useState<AdmissionCategory>("ALL");
  const [selectedAdmissionSelectionIds, setSelectedAdmissionSelectionIds] =
    useState<string[]>([]);
  const [batchName, setBatchName] = useState("");
  const isAdmissions = section === "Admissions" && role === "secretariat";
  const batchDialog = useRef<HTMLDialogElement>(null);
  const admitDialog = useRef<HTMLDialogElement>(null);
  const [pendingRows, setPendingRows] = useState<AdmissionCandidateRow[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const categoryIcons = { ALL: Users, READY: CircleCheck, ADMITTED: FileText,
    FORWARDED: ClipboardCheck, ENROLLED: CircleCheck, ATTENTION: CircleAlert };
  function reviewAdmission(rows: AdmissionCandidateRow[]) {
    if (!rows.length || busy) return;
    setNotice(null);
    setPendingRows(rows);
    admitDialog.current?.showModal();
  }
  useEffect(() => {
    if (isAdmissions && !loading && window.location.hash === "#selection-batches") {
      document.getElementById("selection-batches")?.scrollIntoView();
    }
  }, [isAdmissions, loading]);
  const [approvalComments, setApprovalComments] = useState("");

  const isSecretariat = role === "secretariat";
  const isHeadOfPrograms = role === "head-of-programs";

  const loadWorkspace = useCallback(async () => {
    try {
      if (section === "Applications") {
        const result = await admissionsApi.listApplications({
          page: 1,
          limit: PAGE_LIMIT,
        });

        const received = [...result.data.data];
        for (let next = 2; next <= result.data.pagination.totalPages; next++) {
          const more = await admissionsApi.listApplications({ page: next, limit: PAGE_LIMIT });
          received.push(...more.data.data);
        }
        setApplications(received);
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
        const applicationResult = await admissionsApi.listApplications({
          page: 1,
          limit: PAGE_LIMIT,
        });

        setApplications(applicationResult.data.data);
        setBatches([]);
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

  const applicationsInQueue = applications;

  const programmeOptions = useMemo(() => {
    const map = new Map<string, string>();
    applicationsInQueue.forEach((application) => {
      const program = application.intakeProgram?.program;
      if (program?.id && program?.name) {
        map.set(program.id, program.name);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [applicationsInQueue]);

  const filteredApplications = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return applicationsInQueue
      .filter((application) => {
        const matchesSearch =
          !normalizedSearch ||
          [
            applicantName(application),
            application.reference,
            application.firstName,
            application.middleName,
            application.surname,
            application.email,
            application.phone,
            application.student?.studentNumber,
            application.intakeProgram?.program?.name,
          ]
            .filter(Boolean)
            .some((value) =>
              String(value).toLowerCase().includes(normalizedSearch),
            );

        const matchesProgramme =
          programmeFilter === "ALL" ||
          application.intakeProgram?.program?.id === programmeFilter;

        if (!matchesSearch || !matchesProgramme) return false;
        if (!isInbox) return true;
        const moved = MOVED_TO_ADMISSIONS_STATUSES.has(application.status);
        const matchesStatus = statusFilter === "ALL" || application.status === statusFilter ||
          (statusFilter === "QUEUE" && !moved) ||
          (statusFilter === "PENDING" && getReviewStatusInfo(application).key === "AWAITING_REVIEW") ||
          (statusFilter === "MOVED" && moved && application.status !== "VERIFIED");
        const submitted = new Date(application.submittedAt).toLocaleDateString("sv-SE");
        return matchesStatus && (!fromDate || submitted >= fromDate) && (!toDate || submitted <= toDate);
      })
      .sort((a, b) => {
        const timeA = new Date(a.submittedAt).getTime() || 0;
        const timeB = new Date(b.submittedAt).getTime() || 0;
        return timeB - timeA;
      });
  }, [applicationsInQueue, search, programmeFilter, statusFilter, fromDate, toDate, isInbox]);

  const pages = Math.max(1, Math.ceil(filteredApplications.length / 5));
  const current = Math.min(page, pages);
  const offset = (current - 1) * 5;
  const rows = filteredApplications.slice(offset, offset + 5);

  function exportList() {
    const records = [
      ["Applicant", "Programme", "Application ID", "Submitted", "Review", "Status"],
      ...filteredApplications.map(a => [candidateDisplayName(a), a.intakeProgram?.program?.name ?? "",
        a.reference, a.submittedAt, getReviewStatusInfo(a).label, formatStatus(a.status)]),
    ];
    const csv = records.map(row => row.map(value => {
      const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
      return '"' + safe.replaceAll('"', '""') + '"';
    }).join(",")).join("\r\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["\uFEFF", csv], {type:"text/csv;charset=utf-8"}));
    link.download = "hosom-applications.csv";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  const selectableVisibleApplications = useMemo(
    () =>
      filteredApplications.filter(
        (application) => !NON_SELECTABLE_STATUSES.has(application.status),
      ),
    [filteredApplications],
  );

  const checkedSelectableApplications = useMemo(
    () =>
      selectableVisibleApplications.filter((application) =>
        checkedApplicationIds.includes(application.id),
      ),
    [selectableVisibleApplications, checkedApplicationIds],
  );

  const recentAdmissionsActivities = useMemo(
    () =>
      [...applications]
        .sort((a, b) => {
          const timeA = new Date(a.updatedAt || a.submittedAt).getTime() || 0;
          const timeB = new Date(b.updatedAt || b.submittedAt).getTime() || 0;
          return timeB - timeA;
        })
        .slice(0, 8),
    [applications],
  );

  const applicationSummaryCounts = useMemo(
    () => ({
      received: applications.length,
      awaitingReview: applications.filter(
        (application) =>
          getReviewStatusInfo(application).key === "AWAITING_REVIEW",
      ).length,
      readyForSelection: applications.filter(
        (application) => application.status === "VERIFIED",
      ).length,
      selectedForAdmissions: applications.filter(
        (application) =>
          MOVED_TO_ADMISSIONS_STATUSES.has(application.status) &&
          application.status !== "VERIFIED",
      ).length,
    }),
    [applications],
  );

  const admissionCandidates = useMemo(
    () =>
      batches
        .filter((batch) => ["APPROVED", "FINALIZED"].includes(batch.status))
        .flatMap((batch) =>
          batch.selections.flatMap((selection) => {
            const application = selection.application;
            if (
              selection.decision !== "SELECTED" ||
              !application
            ) {
              return [];
            }
            return [{ batch, selection, application }];
          }),
        )
        .sort((a, b) => compareCandidateNames(a.application, b.application)),
    [batches],
  );

  const admissionIntakeOptions = useMemo(() => {
    const map = new Map<string, string>();
    admissionCandidates.forEach(({ application }) => {
      const intake = application.intakeProgram?.intake;
      if (intake?.id) {
        map.set(intake.id, intake.name || intake.code || "Unnamed intake");
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [admissionCandidates]);

  const matchingAdmissionCandidates = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();
    return admissionCandidates.filter(({ application }) => {
      const matchesSearch =
        !normalizedSearch ||
        [
          candidateDisplayName(application),
          application.reference,
          application.firstName,
          application.middleName,
          application.surname,
          application.email,
          application.intakeProgram?.program?.name,
        ]
          .filter(Boolean)
          .some((value) =>
            String(value).toLowerCase().includes(normalizedSearch),
          );
      const matchesProgramme =
        programmeFilter === "ALL" ||
        application.intakeProgram?.program?.id === programmeFilter;
      const matchesIntake =
        admissionIntakeFilter === "ALL" ||
        application.intakeProgram?.intake?.id === admissionIntakeFilter;
      return matchesSearch && matchesProgramme && matchesIntake;
    });
  }, [
    admissionCandidates,
    search,
    programmeFilter,
    admissionIntakeFilter,
  ]);

  const admissionCategoryCounts = useMemo(() => {
    const counts: Record<AdmissionCategory, number> = {
      ALL: matchingAdmissionCandidates.length,
      READY: 0,
      ADMITTED: 0,
      FORWARDED: 0,
      ENROLLED: 0,
      ATTENTION: 0,
    };
    matchingAdmissionCandidates.forEach(({ application }) => {
      counts[getAdmissionCategory(application.status)] += 1;
    });
    return counts;
  }, [matchingAdmissionCandidates]);

  const filteredAdmissionCandidates = useMemo(
    () =>
      matchingAdmissionCandidates.filter(
        ({ application }) =>
          admissionCategory === "ALL" ||
          getAdmissionCategory(application.status) === admissionCategory,
      ),
    [matchingAdmissionCandidates, admissionCategory],
  );

  const readyAdmissionCandidates = useMemo(
    () =>
      matchingAdmissionCandidates.filter(
        ({ application }) => getAdmissionCategory(application.status) === "READY",
      ),
    [matchingAdmissionCandidates],
  );

  const visibleReadyIds = filteredAdmissionCandidates
    .filter(({application}) => getAdmissionCategory(application.status) === "READY")
    .map(({selection}) => selection.id);
  const selectedReady = readyAdmissionCandidates.filter(({selection}) =>
    selectedAdmissionSelectionIds.includes(selection.id));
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
        ["READY_FOR_ENROLMENT", "ENROLLED"].includes(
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
          ["READY_FOR_ENROLMENT", "ENROLLED"].includes(
            application.status,
          ) && matchesEnrolmentIntake(application),
      ).sort(compareCandidateNames),
    [filteredApplications, matchesEnrolmentIntake],
  );

  const enrollableRegisterApplications = useMemo(
    () =>
      admissionRegisterApplications.filter((application) =>
        application.status === "READY_FOR_ENROLMENT",
      ),
    [admissionRegisterApplications],
  );

  const selectedEnrollableIds = useMemo(
    () =>
      enrollableRegisterApplications
        .filter((application) => selectedEnrolIds.includes(application.id))
        .map((application) => application.id),
    [enrollableRegisterApplications, selectedEnrolIds],
  );

  const enrolledStudents = useMemo(
    () =>
      filteredApplications.filter(
        (application) =>
          application.status === "ENROLLED" &&
          matchesEnrolmentIntake(application),
      ).sort(compareCandidateNames),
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

  const toggleCheckedApplication = (applicationId: string) => {
    setCheckedApplicationIds((current) =>
      current.includes(applicationId)
        ? current.filter((id) => id !== applicationId)
        : [...current, applicationId],
    );
  };

  const allVisibleChecked =
    selectableVisibleApplications.length > 0 &&
    selectableVisibleApplications.every((application) =>
      checkedApplicationIds.includes(application.id),
    );

  const toggleAllCheckedApplications = () => {
    if (allVisibleChecked) {
      const visibleSet = new Set(
        selectableVisibleApplications.map((application) => application.id),
      );
      setCheckedApplicationIds((current) =>
        current.filter((id) => !visibleSet.has(id)),
      );
      return;
    }

    setCheckedApplicationIds((current) => {
      const next = new Set(current);
      selectableVisibleApplications.forEach((application) =>
        next.add(application.id),
      );
      return Array.from(next);
    });
  };

  const handleMarkQualified = async (
    targetApplications: AdmissionApplication[],
    busyKey = "bulk-qualify",
  ) => {
    const eligible = targetApplications.filter(
      (application) =>
        !MOVED_TO_ADMISSIONS_STATUSES.has(application.status) &&
        !["REJECTED", "WITHDRAWN"].includes(application.status),
    );

    if (eligible.length === 0) {
      setNotice({
        type: "error",
        message: "Select at least one application that is not yet qualified.",
      });
      return;
    }

    setBusy(busyKey);
    setNotice(null);

    try {
      for (const application of eligible) {
        await admissionsApi.reviewApplication(
          application.id,
          "VERIFIED",
          "Qualified by the Secretariat.",
        );
      }

      setCheckedApplicationIds((current) =>
        current.filter(
          (id) => !eligible.some((application) => application.id === id),
        ),
      );

      setNotice({
        type: "success",
        message: `${eligible.length} candidate${
          eligible.length === 1 ? "" : "s"
        } qualified and moved to Admissions.`,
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

  const handleDownloadDocument = async (
    applicationId: string,
    documentId: string,
  ) => {
    setDocumentBusy(documentId);
    try {
      await admissionsApi.downloadApplicationDocument(
        applicationId,
        documentId,
      );
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    } finally {
      setDocumentBusy("");
    }
  };

  const handleSendAdmissionNotifications = async (
    batch: AdmissionSelectionBatch,
  ) => {
    setBusy(`notify-${batch.id}`);
    setNotice(null);
    try {
      const result = await admissionsApi.sendAdmissionNotifications(batch.id);
      setNotice({
        type: result.data.failedCount > 0 ? "error" : "success",
        message:
          result.data.failedCount > 0
            ? `Sent ${result.data.sentCount}; ${result.data.failedCount} notification(s) failed: ${result.data.failures
                .map(
                  ({ applicationReference, reason }) =>
                    `${applicationReference}: ${reason}`,
                )
                .join("; ")}`
            : result.data.sentCount > 0
              ? `Admission notifications sent to ${result.data.sentCount} candidate(s).`
              : "There are no pending admission notifications for this list.",
      });
      await loadWorkspace();
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    } finally {
      setBusy("");
    }
  };

  const handleForwardBatchToEnrolment = async (
    batch: AdmissionSelectionBatch,
  ) => {
    const confirmed = window.confirm(
      `Forward the confirmed admissions in "${batch.name}" to Enrolment?`,
    );
    if (!confirmed) return;

    setBusy(`forward-${batch.id}`);
    setNotice(null);
    try {
      const result = await admissionsApi.forwardToEnrolment(batch.id);
      setNotice({
        type: "success",
        message: `${result.data.forwardedCount} candidate(s) forwarded to Enrolment.`,
      });
      await loadWorkspace();
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
    } finally {
      setBusy("");
    }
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
          "Select qualified applications from one intake only. Applications without an intake cannot be added.",
      });
      return;
    }

    if (selectedApplications.length === 0) {
      setNotice({
        type: "error",
        message: "Select at least one qualified application.",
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

      batchDialog.current?.close();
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

  const toggleAdmissionSelection = (selectionId: string) => {
    setSelectedAdmissionSelectionIds((current) =>
      current.includes(selectionId)
        ? current.filter((id) => id !== selectionId)
        : [...current, selectionId],
    );
  };

  const handleAdmitCandidates = async (rows: AdmissionCandidateRow[]) => {
    if (rows.length === 0) return;



    const grouped = new Map<string, string[]>();
    rows.forEach(({ batch, application }) => {
      const applicationIds = grouped.get(batch.id) ?? [];
      applicationIds.push(application.id);
      grouped.set(batch.id, applicationIds);
    });

    let admittedCount = 0;
    setBusy("admit-candidates");
    setNotice(null);
    try {
      for (const [batchId, applicationIds] of grouped) {
        const result = await admissionsApi.admitApplications(
          batchId,
          applicationIds,
        );
        admittedCount += result.data.admittedCount;
      }
      setSelectedAdmissionSelectionIds([]);
      setNotice({
        type: "success",
        message: `Admission confirmed for ${admittedCount} candidate(s).`,
      });
      await loadWorkspace();
    } catch (error) {
      setNotice({
        type: "error",
        message:
          admittedCount > 0
            ? `Admission confirmed for ${admittedCount} candidate(s), but another update failed: ${getErrorMessage(error)}`
            : getErrorMessage(error),
      });
      if (admittedCount > 0) await loadWorkspace();
    } finally {
      admitDialog.current?.close();
      setBusy("");
    }
  };

  const handleViewAdmissionCandidate = async (applicationId: string) => {
    setBusy(`details-${applicationId}`);
    try {
      const result = await admissionsApi.getApplication(applicationId);
      setSelectedApplication(result.data);
    } catch (error) {
      setNotice({ type: "error", message: getErrorMessage(error) });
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

      setEnrolIds([]);
      setReadyOpen(false);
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
    ? "Review candidate details and documents, then mark each application qualified or not qualified."
      : section === "Admissions"
      ? "Select qualified candidates, create selection batches and finalise approved admission lists."
        : section === "Admission Approvals"
          ? "Review selection batches submitted by the Secretariat and record approval decisions."
          : "Complete registration, assign student numbers and enrol candidates forwarded by Admissions.";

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
    <div className={section === "Enrolment" ? "aw-workspace sw-enrol" : isAdmissions ? "aw-workspace adm" : isInbox ? "aw-workspace sa" : "aw-workspace"}>
      <div className={isAdmissions ? "sd adm-heading" : isInbox ? "sd sa-heading" : "aw-page-header"}>
        {isAdmissions ? <header className="sd-hero">
          <i><GraduationCap/></i>
          <div><h1>Admissions</h1><p>Manage candidate admissions and track their progress.</p></div>
        </header> : isInbox ? <header className="sd-hero">
          <h1><span>Secretariat Workspace</span>Applications</h1>
          <p>Review and manage candidate applications for admission.</p>
        </header> : <div>
          <div className="aw-eyebrow">ADMISSIONS MANAGEMENT</div>
          <h1>{pageTitle}</h1>
          <p>{section === "Enrolment" ? "Complete registration and manage student numbers by intake." : pageDescription}</p>
        </div>}

        <button
          type="button"
          className="aw-button aw-button-secondary"
          onClick={() => {
            setLoading(true);
            setNotice(null);
            void loadWorkspace();
          }}
          disabled={loading || Boolean(busy)}
        >
          {(isInbox || isAdmissions) && <RefreshCw size={15}/>} Refresh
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
              <div className="sd">
                <div className="sd-cards">
                  {([
                    ["ALL","Applications Received","View All Applications",applicationSummaryCounts.received,List],
                    ["VERIFIED","Qualified Candidates","View Qualified",applicationSummaryCounts.readyForSelection,Check],
                    ["PENDING","Pending Review","View Pending",applicationSummaryCounts.awaitingReview,Users],
                    ["MOVED","Selected for Admissions","View Selection",applicationSummaryCounts.selectedForAdmissions,Check],
                  ] as const).map(([filter,label,action,count,Icon],i) =>
                    <button type="button" className={"sd-card tone"+i} key={filter}
                      aria-pressed={statusFilter === filter}
                      onClick={() => {setPage(1); setSearch(""); setProgrammeFilter("ALL"); setFromDate(""); setToDate(""); setStatusFilter(filter);}}>
                      <div><i><Icon/></i><div><strong>{count}</strong>{label}</div></div>
                      <b>{action}<ArrowRight size={16}/></b>
                    </button>)}
                </div>
              </div>
              <div className="aw-panel sa-list">
                <nav className="sa-tabs" aria-label="Applications navigation">
                  <span aria-current="page"><List/>Applications List</span>
                  <Link href="/portal/secretariat/admissions#selection-batches"><Users/>Selection Batches</Link>
                  <Link href="/portal/secretariat/admissions"><Workflow/>Admission Workflow</Link>
                  <button type="button" disabled={!filteredApplications.length} onClick={exportList}><Download/>Export</button>
                </nav>
                <div className="aw-filter-panel">
                  <div className="aw-filter-row aw-filter-row-simple">
                    <div className="aw-filter-field aw-filter-search">
                      <label htmlFor="aw-app-search">Search</label>
                      <Search size={17} aria-hidden="true"/>
                      <input
                        id="aw-app-search"
                        value={search}
                        onChange={(event) => {setPage(1); setSearch(event.target.value);}}
                        placeholder="Search by name, application ID, or email..."
                      />
                    </div>

                    <div className="aw-filter-field">
                      <label htmlFor="aw-app-programme">Programme</label>
                      <select
                        id="aw-app-programme"
                        value={programmeFilter}
                        onChange={(event) =>
                          {setPage(1); setProgrammeFilter(event.target.value);}
                        }
                      >
                        <option value="ALL">All programmes</option>
                        {programmeOptions.map((program) => (
                          <option key={program.id} value={program.id}>
                            {program.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <select aria-label="Filter by status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPage(1);}}>
                      <option value="ALL">All Statuses</option>
                      <option value="QUEUE">Review inbox</option>
                      <option value="PENDING">Pending Review</option>
                      <option value="MOVED">Selected for Admissions</option>
                      <option value="VERIFIED">Qualified</option>
                      {Array.from(new Set(applications.map(a=>a.status))).filter(s=>s!=="VERIFIED").map(s=><option key={s} value={s}>{formatStatus(s)}</option>)}
                    </select>
                    <details className="sa-dates">
                      <summary><CalendarDays size={17}/>{fromDate || toDate ? "Date range applied" : "Select Date Range"}</summary>
                      <div>
                        <label>From<input type="date" max={toDate} value={fromDate} onChange={e=>{setFromDate(e.target.value);setPage(1);}}/></label>
                        <label>To<input type="date" min={fromDate} value={toDate} onChange={e=>{setToDate(e.target.value);setPage(1);}}/></label>
                        <button type="button" onClick={()=>{setFromDate("");setToDate("");setPage(1);}}>Clear dates</button>
                      </div>
                    </details>
                    <button type="button" className="sa-search" onClick={()=>{setPage(1);document.querySelector<HTMLDetailsElement>(".sa-dates")?.removeAttribute("open");document.querySelector(".sa-list table")?.scrollIntoView({block:"nearest"});}}><Search size={17}/> Search</button>
                  </div>
                </div>

                <div className="aw-bulk-bar">
                  <button
                    type="button"
                    className="aw-select-btn"
                    onClick={toggleAllCheckedApplications}
                    disabled={
                      selectableVisibleApplications.length === 0 || Boolean(busy)
                    }
                  >
                    {allVisibleChecked
                      ? `Deselect all (${selectableVisibleApplications.length})`
                      : `Select all matching (${selectableVisibleApplications.length})`}
                  </button>

                  <button
                    type="button"
                    className={`aw-button ${
                      checkedSelectableApplications.length > 0
                        ? "aw-select-btn"
                        : "aw-button-secondary"
                    }`}
                    onClick={() =>
                      void handleMarkQualified(
                        checkedSelectableApplications,
                        "bulk-qualify",
                      )
                    }
                    disabled={
                      checkedSelectableApplications.length === 0 ||
                      Boolean(busy)
                    }
                  >
                    {busy === "bulk-qualify"
                      ? "Qualifying..."
                      : `Mark qualified (${checkedSelectableApplications.length})`}
                  </button>

                  <span className="aw-bulk-hint">
                    Qualified candidates move to Admissions for selection.
                  </span>
                </div>

                {filteredApplications.length === 0 ? (
                  <EmptyState
                    title="No applications found"
                    description="There are no applications matching your search and filter criteria."
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table aw-applications-table">
                      <thead>
                        <tr>
                          <th className="aw-checkbox-col">
                            <input
                              type="checkbox"
                              aria-label="Select all matching applications"
                              checked={allVisibleChecked}
                              onChange={toggleAllCheckedApplications}
                              disabled={
                                selectableVisibleApplications.length === 0
                              }
                            />
                          </th>
                          <th>Applicant</th><th>Programme</th><th>Application ID</th>
                          <th>Submitted On</th><th>Status</th><th>Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {rows.map((application) => {
                          const isSelectable = !NON_SELECTABLE_STATUSES.has(
                            application.status,
                          );
                          const checked = checkedApplicationIds.includes(
                            application.id,
                          );
                          const reviewInfo = getReviewStatusInfo(application);
                          const rowBusy = busy === `qualify-${application.id}`;

                          return (
                            <tr key={application.id}>
                              <td className="aw-checkbox-col">
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${candidateDisplayName(application)}`}
                                  checked={checked}
                                  disabled={!isSelectable}
                                  onChange={() =>
                                    toggleCheckedApplication(application.id)
                                  }
                                />
                              </td>

                              <td>
                                <strong className="aw-cell-primary">
                                  {candidateDisplayName(application)}
                                </strong>

                              </td>

                              <td>
                                <span className="aw-cell-primary">
                                  {application.intakeProgram?.program?.name ||
                                    "—"}
                                </span>
                                <small className="aw-cell-secondary">
                                  {intakeName(application)}
                                </small>
                              </td>

                              <td>{application.reference}</td>
                              <td className="aw-received-cell">
                                {new Date(application.submittedAt).toLocaleString("en-US",{month:"short",day:"numeric",year:"numeric",hour:"2-digit",minute:"2-digit"})}
                              </td>

                              <td>
                                <StatusLabel status={application.status} />
                                {reviewInfo.label !== formatStatus(application.status) && <small className="aw-cell-secondary">{reviewInfo.label}</small>}
                              </td>

                              <td>
                                <div className="aw-row-actions">
                                  <button
                                    type="button"
                                    aria-label={"Review details for " + candidateDisplayName(application)}
                                    className="aw-link-action"
                                    onClick={() => {
                                      setSelectedApplication(application);
                                      setReviewDecision("VERIFIED");
                                      setReviewComments("");
                                    }}
                                  >
                                    <Eye size={15}/> View
                                  </button>

                                  <button
                                    type="button"
                                    className="aw-select-btn"
                                    disabled={!isSelectable || Boolean(busy)}
                                    onClick={() =>
                                      void handleMarkQualified(
                                        [application],
                                        `qualify-${application.id}`,
                                      )
                                    }
                                  >
                                    {rowBusy
                                      ? "Saving..."
                                      : isSelectable
                                        ? "Mark qualified"
                                        : "Qualified"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                  </div>
                )}
                <div className="sa-pagination">
                  <span aria-live="polite">Showing {rows.length ? offset+1 : 0}-{offset+rows.length} of {filteredApplications.length} applications</span>
                  <button disabled={current===1} aria-label="Previous page" onClick={()=>setPage(current-1)}><ChevronLeft size={16}/></button>
                  {Array.from({length:Math.min(3,pages)},(_,i)=>Math.max(1,Math.min(current-1,pages-2))+i).map(n=>
                    <button key={n} aria-current={n===current?"page":undefined} onClick={()=>setPage(n)}>{n}</button>)}
                  <button disabled={current===pages} aria-label="Next page" onClick={()=>setPage(current+1)}><ChevronRight size={16}/></button>
                </div>
              </div>

              <div className="aw-bottom-nav">
                <Link
                  href="/portal/secretariat/admissions"
                  className="aw-button aw-button-secondary aw-nav-pill"
                >
                  Open Admissions →
                </Link>

                <Link
                  href="/portal/secretariat/enrolment"
                  className="aw-button aw-button-secondary aw-nav-pill"
                >
                  View Enrolment →
                </Link>
              </div>

              <div className="aw-activity-card">
                <button
                  type="button"
                  className="aw-activity-toggle"
                  aria-expanded={activityOpen}
                  onClick={() => setActivityOpen((open) => !open)}
                >
                  <span
                    className={`aw-activity-caret ${
                      activityOpen ? "is-open" : ""
                    }`}
                  >
                    ▸
                  </span>
                  <span>Recent admissions activity</span>
                </button>

                {activityOpen && (
                  <div className="aw-activity-list">
                    {recentAdmissionsActivities.length === 0 ? (
                      <p className="aw-activity-empty">
                        No recent admissions activity recorded yet.
                      </p>
                    ) : (
                      recentAdmissionsActivities.map((application) => (
                        <div
                          key={application.id}
                          className="aw-activity-item"
                        >
                          <div>
                            <strong>{applicantName(application)}</strong>
                            <span>
                              {" "}
                              ({application.reference}) —{" "}
                              {formatStatus(application.status)}
                            </span>
                          </div>
                          <small>
                            {formatDate(
                              application.updatedAt || application.submittedAt,
                            )}
                          </small>
                        </div>
                      ))
                    )}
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
                              <button
                                type="button"
                                className="aw-link-action"
                                onClick={() =>
                                  void handleDownloadDocument(
                                    selectedApplication.id,
                                    document.id,
                                  )
                                }
                                disabled={documentBusy === document.id}
                              >
                                {documentBusy === document.id
                                  ? "Opening..."
                                  : "View document"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                    {!MOVED_TO_ADMISSIONS_STATUSES.has(selectedApplication.status) && <>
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
                    </>}

                    <div className="aw-modal-actions">
                      <button
                        type="button"
                        className="aw-button aw-button-secondary"
                        onClick={() => setSelectedApplication(null)}
                        disabled={busy === "review"}
                      >
                        Cancel
                      </button>

                      {!MOVED_TO_ADMISSIONS_STATUSES.has(selectedApplication.status) && (
                      <button
                        type="button"
                        className="aw-button aw-button-primary"
                        onClick={() => void handleReview()}
                        disabled={busy === "review"}
                      >
                        {busy === "review" ? "Saving..." : "Save review"}
                      </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {section === "Admissions" && (
            <>
              <div className="adm-cards">
                {(["ALL","READY","ADMITTED","ENROLLED"] as const).map(key => {
                  const Icon = categoryIcons[key];
                  return <button key={key} data-tone={key} aria-pressed={admissionCategory===key}
                    onClick={()=>setAdmissionCategory(key)}>
                    <Icon/><span><strong>{admissionCategoryCounts[key]}</strong>
                    {admissionCategories.find(c=>c.key===key)?.label}</span><ArrowRight/>
                  </button>;
                })}
              </div>
                <nav
                  className="aw-admission-categories"
                  aria-label="Admission workflow categories"
                >
                  {admissionCategories.map((category) => (
                    <button
                      type="button"
                      key={category.key}
                      className={`aw-category-button ${
                        admissionCategory === category.key ? "is-active" : ""
                      }`}
                      aria-pressed={admissionCategory === category.key}
                      onClick={() => setAdmissionCategory(category.key)}
                    >
                      {(() => { const Icon = categoryIcons[category.key]; return <Icon size={17}/>; })()} {category.label}
                      ({admissionCategoryCounts[category.key]})
                    </button>
                  ))}
                </nav>
              <div className="adm-tools">
                <strong>{readyAdmissionCandidates.length} ready to admit</strong>
                <button className="adm-create" disabled={Boolean(busy)} onClick={()=>{setNotice(null); batchDialog.current?.showModal();}}><Plus size={16}/>Create selection batch</button>
                {(admissionCategory==="ALL" || admissionCategory==="READY") && <>
                  <button disabled={!readyAdmissionCandidates.length || Boolean(busy)} onClick={()=>reviewAdmission(readyAdmissionCandidates)}><Check size={16}/>Admit all ({readyAdmissionCandidates.length})</button>
                  <button className="adm-primary" disabled={!selectedReady.length || Boolean(busy)} onClick={()=>reviewAdmission(selectedReady)}><Users size={16}/>Admit selected {selectedReady.length || ""}</button>
                </>}
                    <div className="aw-filter-field aw-filter-search">
                      <label htmlFor="aw-admission-search">Search</label>
                      <Search size={16}/><input
                        id="aw-admission-search"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search candidates..."
                      />
                    </div>
                <button aria-expanded={filtersOpen} aria-controls="adm-filters" onClick={()=>setFiltersOpen(!filtersOpen)}><ListFilter size={16}/>Filter{programmeFilter!=="ALL" || admissionIntakeFilter!=="ALL" ? " (active)" : ""}</button>
              </div>
              <div id="adm-filters" hidden={!filtersOpen}>
                    <div className="aw-filter-field">
                      <label htmlFor="aw-admission-programme">Programme</label>
                      <select
                        id="aw-admission-programme"
                        value={programmeFilter}
                        onChange={(event) =>
                          setProgrammeFilter(event.target.value)
                        }
                      >
                        <option value="ALL">All programmes</option>
                        {programmeOptions.map((program) => (
                          <option key={program.id} value={program.id}>
                            {program.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="aw-filter-field">
                      <label htmlFor="aw-admission-intake">Intake</label>
                      <select
                        id="aw-admission-intake"
                        value={admissionIntakeFilter}
                        onChange={(event) =>
                          setAdmissionIntakeFilter(event.target.value)
                        }
                      >
                        <option value="ALL">All intakes</option>
                        {admissionIntakeOptions.map((intake) => (
                          <option key={intake.id} value={intake.id}>
                            {intake.name}
                          </option>
                        ))}
                      </select>
                    </div>
                <button onClick={()=>{setSearch("");setProgrammeFilter("ALL");setAdmissionIntakeFilter("ALL");}}>Reset filters</button>
              </div>
              <div className="aw-panel adm-list">

                {admissionCandidates.length === 0 ? (
                  <EmptyState
                    title="No approved candidates"
                    description="Candidates will appear here after the Head of Programs approves a selection batch."
                  />
                ) : matchingAdmissionCandidates.length === 0 ? (
                  <EmptyState
                    title="No matching candidates"
                    description="Try changing the search or active filters."
                  />
                ) : filteredAdmissionCandidates.length === 0 ? (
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
                          <th><input type="checkbox" aria-label="Select all visible ready candidates"
                            disabled={!visibleReadyIds.length || Boolean(busy)}
                            checked={visibleReadyIds.length>0 && visibleReadyIds.every(id=>selectedAdmissionSelectionIds.includes(id))}
                            onChange={event=>{
                              const checked = event.target.checked;
                              setSelectedAdmissionSelectionIds(ids => checked
                                ? Array.from(new Set([...ids,...visibleReadyIds]))
                                : ids.filter(id=>!visibleReadyIds.includes(id)));
                            }}/></th>
                          <th>Applicant</th><th>Programme</th><th>Approval date</th><th>Status</th><th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredAdmissionCandidates.map(
                          ({ batch, selection, application }) => {
                            const ready = ["APPROVED", "VERIFIED"].includes(
                              application.status,
                            );
                            return (
                              <tr key={selection.id}>
                                <td className="aw-checkbox-col">
                                  <input
                                    type="checkbox"
                                    checked={selectedAdmissionSelectionIds.includes(
                                      selection.id,
                                    )}
                                    disabled={!ready || Boolean(busy)}
                                    onChange={() =>
                                      toggleAdmissionSelection(selection.id)
                                    }
                                    aria-label={`Select ${candidateDisplayName(application)}`}
                                  />
                                </td>
                                <td>
                                  <strong className="aw-cell-primary">
                                    {candidateDisplayName(application)}
                                  </strong>
                                  <small className="aw-cell-secondary">
                                    {application.reference}
                                  </small>
                                </td>
                                <td>
                                  <span className="aw-cell-primary">
                                    {application.intakeProgram?.program?.name ||
                                      "—"}
                                  </span>
                                  <small className="aw-cell-secondary">
                                    {intakeName(application)}
                                  </small>
                                </td>
                                <td>{formatDate(batchApprovalDate(batch))}</td>
                                <td>
                                  <span
                                    className={`aw-status ${
                                      [
                                        "APPROVED",
                                        "VERIFIED",
                                        "ADMITTED",
                                        "READY_FOR_ENROLMENT",
                                        "ENROLLED",
                                      ].includes(application.status)
                                        ? "aw-status-success"
                                        : "aw-status-neutral"
                                    }`}
                                  >
                                    {admissionCandidateStatusLabel(
                                      application.status,
                                    )}
                                  </span>
                                </td>
                                <td>
                                  <div className="aw-row-actions">
                                    <button
                                      type="button"
                                      className="aw-link-action"
                                      onClick={() =>
                                        void handleViewAdmissionCandidate(
                                          application.id,
                                        )
                                      }
                                      disabled={
                                        busy === `details-${application.id}`
                                      }
                                    >
                                      <Eye size={14}/>
                                      {busy === `details-${application.id}`
                                        ? "Loading..."
                                        : "View details"}
                                    </button>
                                    {ready ? (
                                      <button
                                        type="button"
                                        className="aw-button aw-button-primary aw-button-small"
                                        onClick={() =>
                                          reviewAdmission([
                                            { batch, selection, application },
                                          ])
                                        }
                                        disabled={Boolean(busy)}
                                      >
                                        Admit
                                      </button>
                                    ) : null}
                                  </div>
                                </td>
                              </tr>
                            );
                          },
                        )}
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
                    aria-labelledby="aw-admission-detail-title"
                  >
                    <div className="aw-modal-header">
                      <div>
                        <div className="aw-eyebrow">CANDIDATE DETAILS</div>
                        <h2 id="aw-admission-detail-title">
                          {applicantName(selectedApplication)}
                        </h2>
                        <p>{selectedApplication.reference}</p>
                      </div>
                      <button
                        type="button"
                        className="aw-icon-button"
                        onClick={() => setSelectedApplication(null)}
                        aria-label="Close candidate details"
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
                        <span>Status</span>
                        <strong>
                          {admissionCandidateStatusLabel(
                            selectedApplication.status,
                          )}
                        </strong>
                      </div>
                      <div>
                        <span>District</span>
                        <strong>{selectedApplication.district || "—"}</strong>
                      </div>
                      <div>
                        <span>Address</span>
                        <strong>
                          {selectedApplication.residentialAddress || "—"}
                        </strong>
                      </div>
                    </div>
                    {selectedApplication.documents &&
                      selectedApplication.documents.length > 0 && (
                        <div className="aw-document-list">
                          <h3>Supporting documents</h3>
                          {selectedApplication.documents.map((document) => (
                            <div key={document.id}>
                              <span>{document.originalName}</span>
                              <small>
                                {formatStatus(document.documentType)}
                              </small>
                              <button
                                type="button"
                                className="aw-link-action"
                                onClick={() =>
                                  void handleDownloadDocument(
                                    selectedApplication.id,
                                    document.id,
                                  )
                                }
                                disabled={documentBusy === document.id}
                              >
                                {documentBusy === document.id
                                  ? "Opening..."
                                  : "View document"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                  </div>
                </div>
              )}

              <div className="adm-links">
                <Link href="/portal/secretariat/applications">Applications</Link>
                <a href="#selection-batches">Selection batches</a>
                <a href="#approved-lists">Approved admission lists</a>
                <Link href="/portal/secretariat/enrolment">Enrolment</Link>
              </div>
              <details className="adm-guide"><summary>Admission workflow</summary>
              <ol
                className="aw-workflow-steps"
                aria-label="Admission approval process"
              >
                <li>
                  <span>1</span>
                  <div>
                    <strong>Prepare selection</strong>
                    <small>Secretariat selects qualified candidates</small>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <strong>Head of Programs review</strong>
                    <small>Selection batch is approved or returned</small>
                  </div>
                </li>
                <li className="is-current">
                  <span>3</span>
                  <div>
                    <strong>Finalize admission</strong>
                    <small>Admit approved candidates individually or in bulk</small>
                  </div>
                </li>
                <li>
                  <span>4</span>
                  <div>
                    <strong>Send to Enrolment</strong>
                    <small>Complete registration and assign student numbers</small>
                  </div>
                </li>
              </ol>
              </details>
              <dialog className="adm-dialog" ref={admitDialog} aria-labelledby="admit-title"
                onCancel={event=>{if(busy) event.preventDefault();}}>
                <header><h2 id="admit-title">Confirm admission ({pendingRows.length})</h2>
                  <button aria-label="Close" disabled={Boolean(busy)} onClick={()=>admitDialog.current?.close()}><X/></button></header>
                <p>Review the candidates below. Student registration and student numbers are completed in Enrolment.</p>
                <ul>{pendingRows.map(({application,selection})=><li key={selection.id}>
                  <strong>{candidateDisplayName(application)}</strong>
                  <span>{application.reference} &middot; {application.intakeProgram?.program?.name}</span>
                </li>)}</ul>
                <footer><button disabled={Boolean(busy)} onClick={()=>admitDialog.current?.close()}>Cancel</button>
                  <button className="adm-primary" disabled={Boolean(busy) || !pendingRows.length} onClick={()=>void handleAdmitCandidates(pendingRows)}>
                    {busy ? "Admitting..." : "Confirm admission"}
                  </button></footer>
              </dialog>
              <div className="aw-summary-row">
                <div className="aw-summary-card">
                  <span>Qualified candidates</span>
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

              <dialog className="adm-dialog adm-batch" ref={batchDialog} aria-labelledby="batch-title"
                onCancel={event=>{if(busy) event.preventDefault();}}>
                <header><h2 id="batch-title">Create selection batch</h2>
                  <button aria-label="Close" disabled={Boolean(busy)} onClick={()=>batchDialog.current?.close()}><X/></button></header>
                {notice?.type==="error" && <p role="alert">{notice.message}</p>}
                <fieldset disabled={Boolean(busy)}>
                <div className="aw-panel-header">
                  <div>

                    <p>
                      Select qualified candidates belonging to the same intake.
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
                    title="No qualified candidates"
                    description="Candidates marked qualified in Applications appear here for selection."
                  />
                ) : (
                  <div className="aw-table-wrap">
                    <table className="aw-table">
                      <thead>
                        <tr>
                          <th><label><input type="checkbox" checked={verifiedApplications.length>0 && verifiedApplications.every(app=>selectedApplicationIds.includes(app.id))}
                            onChange={e=>setSelectedApplicationIds(e.target.checked ? verifiedApplications.map(app=>app.id) : [])}/> Select all</label></th>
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

                              <td>{candidateDisplayName(application)}</td>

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
                </fieldset>
                <footer><button disabled={Boolean(busy)} onClick={()=>batchDialog.current?.close()}>Cancel</button></footer>
              </dialog>

              <div className="aw-panel" id="selection-batches">
                <div className="aw-panel-header">
                  <div>
                    <h2>Selection batches</h2>
                    <p>
                      Manage candidate decisions and submit completed batches
                      for approval.
                    </p>
                  </div>
                </div>

                {batches.filter((batch) =>
                  ["DRAFT", "RETURNED", "SUBMITTED_FOR_APPROVAL", "REJECTED"].includes(
                    batch.status,
                  ),
                ).length === 0 ? (
                  <EmptyState
                    title="No selection batches"
                    description="Selection batches created by the Secretariat will appear here."
                  />
                ) : (
                  <div className="aw-batch-list">
                    {batches
                      .filter((batch) =>
                        [
                          "DRAFT",
                          "RETURNED",
                          "SUBMITTED_FOR_APPROVAL",
                          "REJECTED",
                        ].includes(batch.status),
                      )
                      .map((batch) => (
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

                        <RecordTable label="Batch candidates" searchable rows={sortSelectionsByCandidateName(batch.selections || [])} rowKey={s=>s.id}
                          columns={[{title:"Applicant",value:s=>s.application ? candidateDisplayName(s.application)+" "+s.application.reference : "Applicant",
   render:s=><RecordName title={s.application ? candidateDisplayName(s.application) : "Applicant"} note={s.application?.reference}/>},
   {title:"Programme",value:s=>s.application?.intakeProgram?.program?.name || "Not specified"}]} action={selection=>(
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
                          )}/>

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

              <div className="aw-panel" id="approved-lists">
                <div className="aw-panel-header">
                  <div>
                    <h2>Approved admission lists</h2>
                    <p>
                      Manage candidate notifications and forward admitted
                      candidates to Enrolment.
                    </p>
                  </div>
                </div>

                {batches.filter((batch) =>
                  ["APPROVED", "FINALIZED"].includes(batch.status),
                ).length === 0 ? (
                  <EmptyState
                    title="No approved lists"
                    description="Selection batches approved by the Head of Programs will appear here."
                  />
                ) : (
                  <div className="aw-batch-list">
                    {batches
                      .filter((batch) =>
                        ["APPROVED", "FINALIZED"].includes(batch.status),
                      )
                      .map((batch) => {
                        const selected = sortSelectionsByCandidateName(
                          batch.selections.filter(
                            (selection) => selection.decision === "SELECTED",
                          ),
                        );
                        const admittedCount = selected.filter((selection) =>
                          [
                            "ADMITTED",
                            "READY_FOR_ENROLMENT",
                            "ENROLLED",
                          ].includes(selection.application?.status || ""),
                        ).length;
                        const pendingForwardCount = selected.filter(
                          (selection) =>
                            selection.application?.status === "ADMITTED",
                        ).length;
                        const pendingNotifications = selected.filter(
                          (selection) =>
                            [
                              "ADMITTED",
                              "READY_FOR_ENROLMENT",
                              "ENROLLED",
                            ].includes(selection.application?.status || "") &&
                            !selection.application?.notifications?.some(
                              (notification) =>
                                notification.notificationType ===
                                  "ADMISSION_CONFIRMED" &&
                                notification.status === "SENT",
                            ),
                        ).length;
                        const forwardedCount = selected.filter((selection) =>
                          ["READY_FOR_ENROLMENT", "ENROLLED"].includes(
                            selection.application?.status || "",
                          ),
                        ).length;

                        return (
                          <div className="aw-batch-card" key={batch.id}>
                            <div className="aw-batch-heading">
                              <div>
                                <h3>{batch.name}</h3>
                                <p>
                                  {batch.intake?.name || "Intake"} ·{" "}
                                  {selected.length} selected candidate(s)
                                </p>
                              </div>
                              <StatusLabel status={batch.status} />
                            </div>

                        <RecordTable label="Approved candidates" searchable rows={selected} rowKey={s=>s.id}
                          columns={[{title:"Applicant",value:s=>s.application ? candidateDisplayName(s.application)+" "+s.application.reference : "Applicant",
   render:s=><RecordName title={s.application ? candidateDisplayName(s.application) : "Applicant"} note={s.application?.reference}/>},
   {title:"Programme",value:s=>s.application?.intakeProgram?.program?.name || "Not specified"},{title:"Status",value:s=>s.application?.status || "APPROVED",render:s=><StatusLabel status={s.application?.status || "APPROVED"}/>}]}/>

                            <div className="aw-batch-footer">
                              <span>
                                {batch.status === "APPROVED"
                                  ? `${admittedCount} of ${selected.length} admitted`
                                  : `${forwardedCount} of ${selected.length} forwarded to Enrolment`}
                              </span>
                              <div className="aw-row-actions">
                                {pendingNotifications > 0 ? (
                                  <button
                                    type="button"
                                    className="aw-button aw-button-secondary aw-button-small"
                                    onClick={() =>
                                      void handleSendAdmissionNotifications(
                                        batch,
                                      )
                                    }
                                    disabled={busy === `notify-${batch.id}`}
                                  >
                                    {busy === `notify-${batch.id}`
                                      ? "Sending..."
                                      : `Send notifications (${pendingNotifications})`}
                                  </button>
                                ) : admittedCount > 0 ? (
                                  <span className="aw-muted-text">
                                    Notifications sent
                                  </span>
                                ) : null}
                                {pendingForwardCount > 0 ? (
                                  <button
                                    type="button"
                                    className="aw-button aw-button-primary aw-button-small"
                                    onClick={() =>
                                      void handleForwardBatchToEnrolment(
                                        batch,
                                      )
                                    }
                                    disabled={busy === `forward-${batch.id}`}
                                  >
                                    {busy === `forward-${batch.id}`
                                      ? "Forwarding..."
                                      : `Send ${pendingForwardCount} to Enrolment`}
                                  </button>
                                ) : forwardedCount > 0 ? (
                                  <span className="aw-muted-text">
                                    Sent to Enrolment
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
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
                            {sortSelectionsByCandidateName(
                              batch.selections || [],
                            ).map((selection) => (
                              <tr key={selection.id}>
                                <td>
                                  {selection.application
                                    ? candidateDisplayName(selection.application)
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

              <div className="sw-stage"><Link href="/portal/secretariat/admissions">Back to Admissions</Link><span>{admissionRegisterApplications.length} matching records</span></div>
              <nav
                className="aw-enrolment-views"
                aria-label="Enrolment stages"
              >
                <button
                  type="button"
                  className={enrolmentView === "READY" ? "is-active" : ""}
                  aria-pressed={enrolmentView === "READY"}
                  onClick={() => {
                    setEnrolmentView("READY");
                    setReadyOpen(true);
                  }}
                >
                  <span>Ready for enrolment</span>
                  <strong>{enrollableRegisterApplications.length}</strong>
                </button>
                <button
                  type="button"
                  className={enrolmentView === "ENROLLED" ? "is-active" : ""}
                  aria-pressed={enrolmentView === "ENROLLED"}
                  onClick={() => {
                    setEnrolmentView("ENROLLED");
                    setSelectedEnrolIds([]);
                  }}
                >
                  <span>Enrolled</span>
                  <strong>{enrolledStudents.length}</strong>
                </button>
              </nav>

              {enrolmentView === "READY" && (
        <WorkDialog enabled={readyOpen} title="Ready for enrolment" wide busy={Boolean(busy)} onDismiss={()=>setReadyOpen(false)}>
                <div className="aw-panel">
                  <div className="aw-panel-header">
                    <div>
                      <h2>New students to enrol</h2>
                      <p>Candidates formally forwarded by Admissions.</p>
                    </div>
                    <span className="aw-showing-count">
                      {enrollableRegisterApplications.length} candidates
                    </span>
                  </div>

                  <div className="aw-filter-panel">
                    <div className="aw-filter-row aw-filter-row-primary">
                      <div className="aw-filter-field aw-filter-search">
                        <label htmlFor="aw-enrolment-ready-search">Search</label>
                        <input
                          id="aw-enrolment-ready-search"
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Student name or reference"
                        />
                      </div>
                      <div className="aw-filter-field">
                        <label htmlFor="aw-enrolment-ready-programme">
                          Programme
                        </label>
                        <select
                          id="aw-enrolment-ready-programme"
                          value={programmeFilter}
                          onChange={(event) =>
                            setProgrammeFilter(event.target.value)
                          }
                        >
                          <option value="ALL">All programmes</option>
                          {programmeOptions.map((program) => (
                            <option key={program.id} value={program.id}>
                              {program.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="aw-filter-field">
                        <label htmlFor="aw-enrolment-ready-intake">Intake</label>
                        <select
                          id="aw-enrolment-ready-intake"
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
                  </div>

                  <div className="aw-bulk-bar">
                    <span className="aw-bulk-hint">
                      {selectedEnrollableIds.length} selected · student
                      numbers are assigned when enrolment is completed
                    </span>
                    <div className="aw-row-actions">
                      <button
                        type="button"
                        className="aw-button aw-button-secondary aw-button-small"
                        onClick={() =>
                          reviewEnrolment(
                            enrollableRegisterApplications.map((app) => app.id),
                          )
                        }
                        disabled={
                          enrollableRegisterApplications.length === 0 ||
                          busy !== ""
                        }
                      >
                        {busy === "enrol-batch"
                          ? "Enrolling..."
                          : `Complete all (${enrollableRegisterApplications.length})`}
                      </button>
                      <button
                        type="button"
                        className="aw-button aw-button-primary aw-button-small"
                        onClick={() =>
                          reviewEnrolment(selectedEnrollableIds)
                        }
                        disabled={
                          selectedEnrollableIds.length === 0 || busy !== ""
                        }
                      >
                        {busy === "enrol-batch"
                          ? "Enrolling..."
                          : `Complete selected (${selectedEnrollableIds.length})`}
                      </button>
                    </div>
                  </div>

                  {enrollableRegisterApplications.length === 0 ? (
                    <EmptyState
                      title="No candidates ready for enrolment"
                      description="Candidates appear here after Admissions forwards their confirmed admission records."
                    />
                  ) : (
                    <div className="aw-table-wrap">
                      <table className="aw-table">
                        <thead>
                          <tr>
                            <th>
                              <input
                                type="checkbox"
                                aria-label="Select all candidates ready for enrolment"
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
                            <th>Candidate / reference</th>
                            <th>Programme</th>
                            <th>Intake</th>
                            <th>Status</th>
                            <th>Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {enrollableRegisterApplications.map((application) => (
                            <tr key={application.id}>
                              <td>
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${candidateDisplayName(application)}`}
                                  checked={selectedEnrolIds.includes(
                                    application.id,
                                  )}
                                  onChange={() =>
                                    toggleEnrolSelection(application.id)
                                  }
                                />
                              </td>

                              <td>
                                <strong className="aw-cell-primary">
                                  {candidateDisplayName(application)}
                                </strong>
                                <small className="aw-cell-secondary">
                                  {application.reference}
                                </small>
                              </td>

                              <td>
                                {application.intakeProgram?.program?.name ||
                                  "—"}
                              </td>

                              <td>{intakeName(application)}</td>

                              <td>
                                <StatusLabel status={application.status} />
                              </td>

                              <td>
                                <button
                                  type="button"
                                  className="aw-button aw-button-small aw-button-primary"
                                  onClick={() =>
                                    reviewEnrolment([
                                      application.id,
                                    ])
                                  }
                                  disabled={busy !== ""}
                                >
                                  {busy === `enrol-${application.id}`
                                    ? "Enrolling..."
                                    : "Complete enrolment"}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
        </WorkDialog>
              )}

              {enrolIds.length > 0 && (
                <WorkDialog title="Confirm enrolment" busy={Boolean(busy)} onDismiss={()=>setEnrolIds([])}
                  error={notice?.type==="error" ? notice.message : undefined}>
                  <p>Complete enrolment for {enrolIds.length} candidate{enrolIds.length===1 ? "" : "s"}? Student numbers will be assigned on confirmation.</p>
                  <ul className="sw-confirm-list">
                    {enrollableRegisterApplications.filter(app=>enrolIds.includes(app.id)).map(app=>
                      <li key={app.id}><strong>{candidateDisplayName(app)}</strong><span>{app.reference} &middot; {intakeName(app)}</span></li>)}
                  </ul>
                  <footer>
                    <button className="connected-secondary" disabled={Boolean(busy)} onClick={()=>setEnrolIds([])}>Cancel</button>
                    <button className="connected-primary" disabled={Boolean(busy)} onClick={()=>void handleEnrolApplications(enrolIds)}>
                      {busy ? "Enrolling..." : "Confirm enrolment"}
                    </button>
                  </footer>
                </WorkDialog>
              )}
              {enrolmentView === "ENROLLED" && (
                <div className="aw-panel">
                  <div className="aw-panel-header">
                    <div>
                      <h2>Confirmed enrolments</h2>
                      <p>Enrolled students for {selectedIntakeLabel}.</p>
                    </div>
                    <span className="aw-showing-count">
                      {enrolledStudents.length} students
                    </span>
                  </div>

                  <div className="aw-filter-panel">
                    <div className="aw-filter-row aw-filter-row-primary">
                      <div className="aw-filter-field aw-filter-search">
                        <label htmlFor="aw-enrolment-enrolled-search">
                          Search
                        </label>
                        <input
                          id="aw-enrolment-enrolled-search"
                          value={search}
                          onChange={(event) => setSearch(event.target.value)}
                          placeholder="Student name or reference"
                        />
                      </div>
                      <div className="aw-filter-field">
                        <label htmlFor="aw-enrolment-enrolled-programme">
                          Programme
                        </label>
                        <select
                          id="aw-enrolment-enrolled-programme"
                          value={programmeFilter}
                          onChange={(event) =>
                            setProgrammeFilter(event.target.value)
                          }
                        >
                          <option value="ALL">All programmes</option>
                          {programmeOptions.map((program) => (
                            <option key={program.id} value={program.id}>
                              {program.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="aw-filter-field">
                        <label htmlFor="aw-enrolment-enrolled-intake">
                          Intake
                        </label>
                        <select
                          id="aw-enrolment-enrolled-intake"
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
                            <th>Student / reference</th>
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

                              <td>
                                <strong className="aw-cell-primary">
                                  {candidateDisplayName(application)}
                                </strong>
                                <small className="aw-cell-secondary">
                                  {application.reference}
                                </small>
                              </td>

                              <td>
                                {application.intakeProgram?.program?.name ||
                                  "—"}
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
              )}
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

        .aw-section-intro .aw-panel-header {
          padding: 22px 24px;
          border-bottom: 0;
        }

        .aw-section-intro .aw-panel-header h2 {
          margin: 5px 0 6px;
          font-size: 19px;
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

        .aw-summary-row-four {
          grid-template-columns: repeat(4, minmax(0, 1fr));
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

        .aw-received-header {
          padding: 16px 20px;
        }

        .aw-received-header h2 {
          margin: 0;
          font-size: 16px;
          font-weight: 700;
        }

        .aw-showing-count {
          color: var(--muted-foreground, #64748b);
          font-size: 12px;
        }

        .aw-filter-panel {
          display: flex;
          flex-direction: column;
          gap: 14px;
          padding: 16px 20px 18px;
          border-bottom: 1px solid var(--border, #e2e8f0);
          background: var(--card, #fff);
        }

        .aw-admission-categories {
          display: flex;
          gap: 8px;
          overflow-x: auto;
          padding: 12px 20px;
          border-bottom: 1px solid var(--border, #e2e8f0);
          scrollbar-width: thin;
        }

        .aw-workflow-steps {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
          margin: 0;
          padding: 0;
          list-style: none;
        }

        .aw-workflow-steps li {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          min-width: 0;
          padding: 14px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 10px;
          background: var(--card, #fff);
        }

        .aw-workflow-steps li.is-current {
          border-color: #b7c9e8;
          background: #eff6ff;
        }

        .aw-workflow-steps li > span {
          display: grid;
          flex: 0 0 25px;
          width: 25px;
          height: 25px;
          place-items: center;
          border: 1px solid #9aabc2;
          border-radius: 50%;
          color: var(--foreground, #172033);
          font-size: 11px;
          font-weight: 700;
        }

        .aw-workflow-steps li > div {
          display: flex;
          flex-direction: column;
          gap: 4px;
          min-width: 0;
        }

        .aw-workflow-steps strong {
          font-size: 12px;
        }

        .aw-workflow-steps small {
          color: var(--muted-foreground, #64748b);
          font-size: 10px;
          line-height: 1.5;
        }

        .aw-enrolment-views {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
        }

        .aw-enrolment-views button {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          min-height: 58px;
          padding: 12px 16px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 10px;
          background: var(--card, #fff);
          color: var(--foreground, #172033);
          cursor: pointer;
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          text-align: left;
        }

        .aw-enrolment-views button.is-active {
          border-color: #b7c9e8;
          background: #eff6ff;
          color: var(--primary, #3157a4);
        }

        .aw-enrolment-views button strong {
          display: inline-grid;
          min-width: 25px;
          height: 25px;
          place-items: center;
          padding: 0 6px;
          border-radius: 14px;
          background: var(--muted, #f1f5f9);
          font-size: 11px;
        }

        .aw-category-button {
          display: inline-flex;
          flex: 0 0 auto;
          align-items: center;
          gap: 9px;
          min-height: 36px;
          padding: 7px 11px;
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 20px;
          background: var(--card, #fff);
          color: var(--muted-foreground, #64748b);
          cursor: pointer;
          font: inherit;
          font-size: 11px;
          font-weight: 600;
          white-space: nowrap;
        }

        .aw-category-button:hover {
          border-color: var(--primary, #3157a4);
          color: var(--primary, #3157a4);
        }

        .aw-category-button.is-active {
          border-color: var(--primary, #3157a4);
          background: #eff6ff;
          color: var(--primary, #3157a4);
        }

        .aw-category-button:focus-visible {
          outline: 2px solid var(--primary, #3157a4);
          outline-offset: 2px;
        }

        .aw-category-button strong {
          display: inline-grid;
          min-width: 20px;
          height: 20px;
          place-items: center;
          padding: 0 5px;
          border-radius: 12px;
          background: var(--muted, #f1f5f9);
          font-size: 10px;
        }

        .aw-filter-row {
          display: grid;
          gap: 12px;
          align-items: end;
        }

        .aw-filter-row-primary {
          grid-template-columns: minmax(240px, 2fr) repeat(2, minmax(160px, 1fr));
        }

        .aw-filter-row-simple {
          grid-template-columns: minmax(240px, 2fr) minmax(160px, 1fr);
        }

        .aw-filter-field {
          display: flex;
          flex-direction: column;
          gap: 6px;
          min-width: 0;
        }

        .aw-filter-field label {
          color: var(--muted-foreground, #64748b);
          font-size: 11px;
          font-weight: 600;
        }

        .aw-filter-field input,
        .aw-filter-field select {
          width: 100%;
          min-height: 38px;
          padding: 8px 11px;
          border: 1px solid var(--border, #dbe3ee);
          border-radius: 8px;
          background: var(--background, #fff);
          color: var(--foreground, #172033);
          font: inherit;
          font-size: 12px;
        }

        .aw-filter-clear {
          display: flex;
          align-items: flex-end;
        }

        .aw-bulk-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          padding: 12px 20px;
          border-bottom: 1px solid var(--border, #e2e8f0);
          background: #f5f8fc;
        }

        .aw-bulk-hint {
          color: var(--muted-foreground, #64748b);
          font-size: 12px;
        }

        .aw-select-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 34px;
          padding: 0 14px;
          border: 1px solid #1b4d7e;
          border-radius: 8px;
          background: #1b4d7e;
          color: #fff;
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: background-color 0.15s ease, opacity 0.15s ease;
        }

        .aw-select-btn:hover:not(:disabled) {
          background: #153e66;
        }

        .aw-select-btn:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }

        .aw-applications-table th,
        .aw-applications-table td {
          padding: 14px 16px;
        }

        .aw-checkbox-col {
          width: 42px;
          text-align: center;
        }

        .aw-checkbox-col input[type="checkbox"] {
          width: 15px;
          height: 15px;
          cursor: pointer;
          accent-color: #1b4d7e;
        }

        .aw-cell-primary {
          display: block;
          color: var(--foreground, #172033);
          font-size: 13px;
          font-weight: 600;
        }

        .aw-cell-secondary {
          display: block;
          margin-top: 2px;
          color: var(--muted-foreground, #64748b);
          font-size: 11px;
        }

        .aw-received-cell {
          color: var(--foreground, #172033);
          font-size: 12px;
        }

        .aw-row-actions {
          display: flex;
          align-items: center;
          gap: 14px;
        }

        .aw-link-action {
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--foreground, #172033);
          font: inherit;
          font-size: 12px;
          font-weight: 600;
          text-decoration: underline;
          text-underline-offset: 4px;
          cursor: pointer;
        }

        .aw-link-action:hover {
          color: #1b4d7e;
        }

        .aw-bottom-nav {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
        }

        .aw-nav-pill {
          text-decoration: none;
        }

        .aw-activity-card {
          border: 1px solid var(--border, #e2e8f0);
          border-radius: 12px;
          background: var(--card, #fff);
          overflow: hidden;
        }

        .aw-activity-toggle {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 15px 18px;
          border: 0;
          background: transparent;
          color: var(--foreground, #172033);
          font: inherit;
          font-size: 13px;
          font-weight: 600;
          text-align: left;
          cursor: pointer;
        }

        .aw-activity-caret {
          display: inline-block;
          transition: transform 0.15s ease;
          color: var(--muted-foreground, #64748b);
        }

        .aw-activity-caret.is-open {
          transform: rotate(90deg);
        }

        .aw-activity-list {
          border-top: 1px solid var(--border, #e2e8f0);
          padding: 10px 18px 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }

        .aw-activity-item {
          display: flex;
          justify-content: space-between;
          gap: 12px;
          font-size: 12px;
          color: var(--foreground, #172033);
        }

        .aw-activity-item span,
        .aw-activity-item small,
        .aw-activity-empty {
          color: var(--muted-foreground, #64748b);
          font-size: 12px;
          margin: 0;
        }

        @media (max-width: 1040px) {
          .aw-filter-row-primary {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .aw-workflow-steps {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .aw-summary-row-four {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .aw-filter-search {
            grid-column: 1 / -1;
          }

          .aw-filter-row-secondary {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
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

          .aw-workflow-steps,
          .aw-summary-row-four,
          .aw-enrolment-views {
            grid-template-columns: 1fr;
          }

          .aw-filter-row-simple {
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
