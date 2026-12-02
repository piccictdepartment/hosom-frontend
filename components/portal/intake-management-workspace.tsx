
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock,
  Edit,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  X,
} from "lucide-react";

import { apiRequest } from "@/lib/api";
import {
  admissionsApi,
  type AdmissionIntake,
  type CreateIntakeInput,
  type IntakeStatus,
  type UpdateIntakeInput,
} from "@/lib/admissions-api";

// ======================================================
// TYPES
// ======================================================

interface Programme {
  id: string;
  code: string;
  name: string;
  awardType?: string | null;
  duration?: number | null;
  isActive?: boolean;
}

type FormMode = "create" | "edit";

interface IntakeFormState {
  name: string;
  code: string;
  description: string;
  applicationOpensAt: string;
  applicationClosesAt: string;
  programIds: string[];
}

const EMPTY_FORM: IntakeFormState = {
  name: "",
  code: "",
  description: "",
  applicationOpensAt: "",
  applicationClosesAt: "",
  programIds: [],
};

const STATUS_OPTIONS: Array<{
  value: IntakeStatus | "ALL";
  label: string;
}> = [
  { value: "ALL", label: "All statuses" },
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CLOSED", label: "Closed" },
  { value: "ARCHIVED", label: "Archived" },
];

// ======================================================
// HELPERS
// ======================================================

function toDateTimeInput(value?: string | null) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60_000,
  );

  return localDate.toISOString().slice(0, 16);
}

function toIsoDate(value: string): string | null {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toISOString();
}

function formatDate(value?: string | null) {
  if (!value) return "Not set";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Invalid date";

  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getStatusClasses(status: IntakeStatus) {
  switch (status) {
    case "PUBLISHED":
      return "bg-green-100 text-green-700";

    case "CLOSED":
      return "bg-orange-100 text-orange-700";

    case "ARCHIVED":
      return "bg-gray-100 text-gray-600";

    default:
      return "bg-blue-100 text-blue-700";
  }
}

function getErrorMessage(error: unknown) {
  if (error instanceof Error) return error.message;

  return "Something went wrong. Please try again.";
}

// ======================================================
// COMPONENT
// ======================================================

export function IntakeManagementWorkspace() {
  const [intakes, setIntakes] = useState<AdmissionIntake[]>([]);
  const [programmes, setProgrammes] = useState<Programme[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    IntakeStatus | "ALL"
  >("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [selectedIntake, setSelectedIntake] =
    useState<AdmissionIntake | null>(null);

  const [form, setForm] = useState<IntakeFormState>(EMPTY_FORM);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  // ====================================================
  // LOAD INTAKES
  // ====================================================

  const loadIntakes = useCallback(async () => {
    const response = await admissionsApi.listIntakes({
      page: 1,
      limit: 100,
    });

    setIntakes(response.data.data ?? []);
  }, []);

  // ====================================================
  // LOAD ACTIVE PROGRAMMES
  // ====================================================

  const loadProgrammes = useCallback(async () => {
    const response = await apiRequest<Programme[]>(
      "/api/hop-programs?active=true",
    );

    setProgrammes(response.data ?? []);
  }, []);

  // ====================================================
  // INITIAL DATA LOAD
  // ====================================================

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      await Promise.all([
        loadIntakes(),
        loadProgrammes(),
      ]);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [loadIntakes, loadProgrammes]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // ====================================================
  // FILTER INTAKES
  // ====================================================

  const filteredIntakes = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return intakes.filter((intake) => {
      const matchesSearch =
        !normalizedSearch ||
        intake.name.toLowerCase().includes(normalizedSearch) ||
        intake.code.toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" ||
        intake.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [intakes, search, statusFilter]);

  // ====================================================
  // FORM HELPERS
  // ====================================================

  function updateForm<K extends keyof IntakeFormState>(
    field: K,
    value: IntakeFormState[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function openCreateModal() {
    setFormMode("create");
    setSelectedIntake(null);
    setForm(EMPTY_FORM);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEditModal(intake: AdmissionIntake) {
    setFormMode("edit");
    setSelectedIntake(intake);

    setForm({
      name: intake.name,
      code: intake.code,
      description: intake.description ?? "",
      applicationOpensAt: toDateTimeInput(
        intake.applicationOpensAt,
      ),
      applicationClosesAt: toDateTimeInput(
        intake.applicationClosesAt,
      ),
      programIds:
        intake.programs?.map((item) => item.programId) ?? [],
    });

    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setSelectedIntake(null);
    setForm(EMPTY_FORM);
    setError("");
  }

  function toggleProgramme(programId: string) {
    setForm((current) => {
      const alreadySelected = current.programIds.includes(programId);

      return {
        ...current,
        programIds: alreadySelected
          ? current.programIds.filter((id) => id !== programId)
          : [...current.programIds, programId],
      };
    });
  }

  // ====================================================
  // SAVE INTAKE
  // ====================================================

  async function handleSaveIntake(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();

    setError("");
    setSuccess("");

    if (!form.name.trim() || !form.code.trim()) {
      setError("Please enter the intake name and code.");
      return;
    }

    if (form.name.trim().length < 2) {
      setError("The intake name must contain at least 2 characters.");
      return;
    }

    if (form.code.trim().length < 2) {
      setError("The intake code must contain at least 2 characters.");
      return;
    }

    if (form.programIds.length === 0) {
      setError("Please select at least one programme.");
      return;
    }

    const opensAt = toIsoDate(form.applicationOpensAt);
    const closesAt = toIsoDate(form.applicationClosesAt);

    if (form.applicationOpensAt && !opensAt) {
      setError("Please enter a valid application opening date.");
      return;
    }

    if (form.applicationClosesAt && !closesAt) {
      setError("Please enter a valid application closing date.");
      return;
    }

    if (
      opensAt &&
      closesAt &&
      new Date(closesAt) <= new Date(opensAt)
    ) {
      setError(
        "The application closing date must be after the opening date.",
      );
      return;
    }

    const commonInput = {
      name: form.name.trim(),
      code: form.code.trim(),
      description: form.description.trim() || null,
      applicationOpensAt: opensAt,
      applicationClosesAt: closesAt,
      programIds: form.programIds,
    };

    setSaving(true);

    try {
      if (formMode === "create") {
        const input: CreateIntakeInput = commonInput;

        await admissionsApi.createIntake(input);

        setSuccess("Intake created successfully.");
      } else {
        if (!selectedIntake) {
          throw new Error("No intake has been selected.");
        }

        const input: UpdateIntakeInput = commonInput;

        await admissionsApi.updateIntake(
          selectedIntake.id,
          input,
        );

        setSuccess("Intake updated successfully.");
      }

      setModalOpen(false);
      setForm(EMPTY_FORM);
      setSelectedIntake(null);

      await loadIntakes();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ====================================================
  // CHANGE INTAKE STATUS
  // ====================================================

  async function changeIntakeStatus(
    intake: AdmissionIntake,
    status: IntakeStatus,
  ) {
    const actionLabels: Record<IntakeStatus, string> = {
      DRAFT: "save as draft",
      PUBLISHED: "publish",
      CLOSED: "close",
      ARCHIVED: "archive",
    };

    const confirmed = window.confirm(
      `Are you sure you want to ${actionLabels[status]} "${intake.name}"?`,
    );

    if (!confirmed) return;

    setStatusUpdating(intake.id);
    setError("");
    setSuccess("");

    try {
      await admissionsApi.updateIntakeStatus(
        intake.id,
        status,
      );

      setSuccess(
        `Intake ${actionLabels[status]}ed successfully.`,
      );

      await loadIntakes();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setStatusUpdating(null);
    }
  }

  // ====================================================
  // SUMMARY COUNTS
  // ====================================================

  const counts = useMemo(() => {
    return {
      total: intakes.length,
      draft: intakes.filter((item) => item.status === "DRAFT").length,
      published: intakes.filter(
        (item) => item.status === "PUBLISHED",
      ).length,
      closed: intakes.filter((item) => item.status === "CLOSED").length,
      archived: intakes.filter(
        (item) => item.status === "ARCHIVED",
      ).length,
    };
  }, [intakes]);

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <div className="space-y-6">
      {/* PAGE HEADER */}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Intake Management
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Create and manage admissions intakes, programmes and
            application periods.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
        >
          <Plus size={18} />
          Create Intake
        </button>
      </div>

      {/* NOTIFICATIONS */}

      {error && !modalOpen && (
        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
          <span>{success}</span>
          <button
            type="button"
            onClick={() => setSuccess("")}
            className="ml-auto"
            aria-label="Dismiss notification"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* SUMMARY CARDS */}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          {
            label: "Total Intakes",
            value: counts.total,
            color: "text-gray-900",
          },
          {
            label: "Draft",
            value: counts.draft,
            color: "text-blue-700",
          },
          {
            label: "Published",
            value: counts.published,
            color: "text-green-700",
          },
          {
            label: "Closed",
            value: counts.closed,
            color: "text-orange-700",
          },
          {
            label: "Archived",
            value: counts.archived,
            color: "text-gray-500",
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-gray-200 bg-white p-4"
          >
            <p className="text-sm text-gray-500">{item.label}</p>
            <p className={`mt-2 text-2xl font-bold ${item.color}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* SEARCH AND FILTER */}

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 sm:flex-row">
        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by intake name or code..."
            className="w-full rounded-lg border border-gray-300 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
          />
        </div>

        <div className="relative sm:w-52">
          <select
            value={statusFilter}
            onChange={(event) =>
              setStatusFilter(
                event.target.value as IntakeStatus | "ALL",
              )
            }
            className="w-full appearance-none rounded-lg border border-gray-300 bg-white px-3 py-2.5 pr-9 text-sm outline-none focus:border-blue-500"
          >
            {STATUS_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>

          <ChevronDown
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
        </div>

        <button
          type="button"
          onClick={() => void loadWorkspace()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>
      </div>

      {/* INTAKES TABLE */}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="font-semibold text-gray-900">
              Admissions Intakes
            </h2>
            <p className="mt-1 text-xs text-gray-500">
              {filteredIntakes.length} intake
              {filteredIntakes.length === 1 ? "" : "s"} displayed
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-56 flex-col items-center justify-center gap-3 text-gray-500">
            <Loader2 size={28} className="animate-spin text-blue-700" />
            <p className="text-sm">Loading intake information...</p>
          </div>
        ) : filteredIntakes.length === 0 ? (
          <div className="flex min-h-56 flex-col items-center justify-center px-4 text-center">
            <CalendarDays size={34} className="text-gray-300" />

            <h3 className="mt-3 font-semibold text-gray-800">
              No intakes found
            </h3>

            <p className="mt-1 max-w-md text-sm text-gray-500">
              {intakes.length === 0
                ? "There are currently no admissions intakes. Create your first intake to get started."
                : "No intakes match your search or selected status."}
            </p>

            {intakes.length === 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                <Plus size={16} />
                Create Intake
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">
              <thead className="bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-semibold">Intake</th>
                  <th className="px-5 py-3 font-semibold">Programmes</th>
                  <th className="px-5 py-3 font-semibold">
                    Application Opens
                  </th>
                  <th className="px-5 py-3 font-semibold">
                    Application Closes
                  </th>
                  <th className="px-5 py-3 font-semibold">Status</th>
                  <th className="px-5 py-3 text-right font-semibold">
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-100">
                {filteredIntakes.map((intake) => {
                  const isUpdating =
                    statusUpdating === intake.id;

                  const isArchived =
                    intake.status === "ARCHIVED";

                  return (
                    <tr
                      key={intake.id}
                      className="transition hover:bg-gray-50"
                    >
                      <td className="px-5 py-4">
                        <p className="font-semibold text-gray-900">
                          {intake.name}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          Code: {intake.code}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="space-y-1">
                          <p className="font-medium text-gray-800">
                            {intake.programs?.length ?? 0} programme
                            {(intake.programs?.length ?? 0) === 1
                              ? ""
                              : "s"}
                          </p>

                          <p className="max-w-48 truncate text-xs text-gray-500">
                            {intake.programs
                              ?.map((item) => item.program.name)
                              .join(", ") || "No programmes"}
                          </p>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {formatDate(intake.applicationOpensAt)}
                      </td>

                      <td className="px-5 py-4 text-gray-600">
                        {formatDate(intake.applicationClosesAt)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusClasses(intake.status)}`}
                        >
                          {intake.status.replace("_", " ")}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {!isArchived && (
                            <button
                              type="button"
                              onClick={() => openEditModal(intake)}
                              title="Edit intake"
                              className="rounded-lg border border-gray-200 p-2 text-gray-600 hover:bg-gray-100 hover:text-blue-700"
                            >
                              <Edit size={16} />
                            </button>
                          )}

                          {!isArchived && (
                            <select
                              aria-label={`Change status for ${intake.name}`}
                              value=""
                              disabled={isUpdating}
                              onChange={(event) => {
                                const value = event.target.value;

                                if (value) {
                                  void changeIntakeStatus(
                                    intake,
                                    value as IntakeStatus,
                                  );
                                }
                              }}
                              className="max-w-36 rounded-lg border border-gray-200 bg-white px-2 py-2 text-xs outline-none focus:border-blue-500 disabled:opacity-50"
                            >
                              <option value="">
                                {isUpdating ? "Updating..." : "Change status"}
                              </option>

                              {intake.status !== "DRAFT" && (
                                <option value="DRAFT">Save as Draft</option>
                              )}

                              {intake.status !== "PUBLISHED" && (
                                <option value="PUBLISHED">Publish</option>
                              )}

                              {intake.status !== "CLOSED" && (
                                <option value="CLOSED">Close</option>
                              )}

                              <option value="ARCHIVED">Archive</option>
                            </select>
                          )}

                          {isArchived && (
                            <span className="text-xs text-gray-400">
                              Archived
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CREATE / EDIT MODAL */}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <div className="my-6 w-full max-w-2xl overflow-hidden rounded-2xl bg-white shadow-xl">
            {/* MODAL HEADER */}

            <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {formMode === "create"
                    ? "Create Admissions Intake"
                    : "Edit Admissions Intake"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Enter the intake details and select its programmes.
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"
                aria-label="Close modal"
              >
                <X size={20} />
              </button>
            </div>

            {/* MODAL FORM */}

            <form onSubmit={handleSaveIntake}>
              <div className="max-h-[70vh] space-y-5 overflow-y-auto px-6 py-5">
                {error && (
                  <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <AlertCircle
                      size={18}
                      className="mt-0.5 shrink-0"
                    />
                    <span>{error}</span>
                  </div>
                )}

                {/* NAME AND CODE */}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="intake-name"
                      className="mb-1.5 block text-sm font-medium text-gray-700"
                    >
                      Intake Name <span className="text-red-500">*</span>
                    </label>

                    <input
                      id="intake-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={form.name}
                      onChange={(event) =>
                        updateForm("name", event.target.value)
                      }
                      placeholder="e.g. January 2027 Intake"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="intake-code"
                      className="mb-1.5 block text-sm font-medium text-gray-700"
                    >
                      Intake Code <span className="text-red-500">*</span>
                    </label>

                    <input
                      id="intake-code"
                      type="text"
                      required
                      minLength={2}
                      maxLength={40}
                      value={form.code}
                      onChange={(event) =>
                        updateForm("code", event.target.value)
                      }
                      placeholder="e.g. JAN-2027"
                      className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                </div>

                {/* DESCRIPTION */}

                <div>
                  <label
                    htmlFor="intake-description"
                    className="mb-1.5 block text-sm font-medium text-gray-700"
                  >
                    Description
                  </label>

                  <textarea
                    id="intake-description"
                    rows={3}
                    maxLength={5000}
                    value={form.description}
                    onChange={(event) =>
                      updateForm("description", event.target.value)
                    }
                    placeholder="Provide a brief description of this admissions intake..."
                    className="w-full resize-y rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                  />
                </div>

                {/* APPLICATION DATES */}

                <div>
                  <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-900">
                    <CalendarDays size={17} className="text-blue-700" />
                    Application Period
                  </h3>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="application-opens"
                        className="mb-1.5 block text-sm font-medium text-gray-700"
                      >
                        Application Opens
                      </label>

                      <input
                        id="application-opens"
                        type="datetime-local"
                        value={form.applicationOpensAt}
                        onChange={(event) =>
                          updateForm(
                            "applicationOpensAt",
                            event.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="application-closes"
                        className="mb-1.5 block text-sm font-medium text-gray-700"
                      >
                        Application Closes
                      </label>

                      <input
                        id="application-closes"
                        type="datetime-local"
                        value={form.applicationClosesAt}
                        onChange={(event) =>
                          updateForm(
                            "applicationClosesAt",
                            event.target.value,
                          )
                        }
                        className="w-full rounded-lg border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>

                  <p className="mt-2 flex items-center gap-1.5 text-xs text-gray-500">
                    <Clock size={13} />
                    The closing date must be after the opening date.
                  </p>
                </div>

                {/* PROGRAMMES */}

                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label className="block text-sm font-semibold text-gray-900">
                      Available Programmes{" "}
                      <span className="text-red-500">*</span>
                    </label>

                    <span className="text-xs text-gray-500">
                      {form.programIds.length} selected
                    </span>
                  </div>

                  <p className="mb-3 text-xs text-gray-500">
                    Select at least one programme to include in this intake.
                  </p>

                  {programmes.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-gray-300 p-5 text-center">
                      <p className="text-sm font-medium text-gray-700">
                        No active programmes available
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        Create or activate programmes before setting up this
                        intake.
                      </p>
                    </div>
                  ) : (
                    <div className="max-h-64 space-y-2 overflow-y-auto rounded-lg border border-gray-200 p-3">
                      {programmes.map((programme) => {
                        const checked = form.programIds.includes(
                          programme.id,
                        );

                        return (
                          <label
                            key={programme.id}
                            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                              checked
                                ? "border-blue-300 bg-blue-50"
                                : "border-gray-200 hover:bg-gray-50"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleProgramme(programme.id)
                              }
                              className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-700 focus:ring-blue-500"
                            />

                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-gray-800">
                                {programme.name}
                              </span>

                              <span className="mt-1 block text-xs text-gray-500">
                                Code: {programme.code}
                                {programme.awardType
                                  ? ` • ${programme.awardType}`
                                  : ""}
                                {programme.duration
                                  ? ` • ${programme.duration} years`
                                  : ""}
                              </span>
                            </span>

                            {checked && (
                              <CheckCircle2
                                size={17}
                                className="shrink-0 text-blue-700"
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* MODAL FOOTER */}

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-gray-200 bg-gray-50 px-6 py-4 sm:flex-row">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || programmes.length === 0}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving && (
                    <Loader2 size={16} className="animate-spin" />
                  )}

                  {saving
                    ? "Saving..."
                    : formMode === "create"
                      ? "Create Intake"
                      : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default IntakeManagementWorkspace;
