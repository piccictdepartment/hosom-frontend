'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  ApiClientError,
  createCourse,
  createProgram,
  deleteCourse,
  deleteProgram,
  listCourses,
  listPrograms,
  updateCourse,
  updateProgram,
  type CourseRecord,
  type ProgramRecord,
} from '@/lib/api';
import { courses as demoCourses, programmes as demoProgrammes, roles } from '@/lib/demo-data';
import './academic-definitions.css';

const DEMO_PROGRAMS_SEED: ProgramRecord[] = demoProgrammes.map((p, index) => ({
  id: `demo-prog-${index + 1}`,
  code: p.code,
  name: p.name,
  awardType: p.type,
  duration: p.duration,
  description: p.description,
  isActive: p.status !== 'Applications opening soon',
}));

const DEMO_COURSES_SEED: CourseRecord[] = demoCourses.map((c, index) => ({
  id: `demo-course-${index + 1}`,
  code: c.code,
  title: c.name,
  description: c.unit,
  credits: 3,
  status: 'ACTIVE',
}));

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}

function StatusBadge({ label, good }: { label: string; good: boolean }) {
  return <span className={`mc-status${good ? ' mc-status-good' : ''}`}>{label}</span>;
}

function ModalDialog({
  eyebrow,
  title,
  onClose,
  children,
}: {
  eyebrow: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  return (
    <div
      className="mc-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="mc-dialog" role="dialog" aria-modal="true" aria-label={title}>
        <button type="button" className="mc-dialog-close" aria-label="Close dialog" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">{eyebrow}</p>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}

function NoticeBanner({
  notice,
  error,
  onClearNotice,
  onClearError,
}: {
  notice: string;
  error: string;
  onClearNotice: () => void;
  onClearError: () => void;
}) {
  return (
    <>
      {error && (
        <div className="ad-banner ad-banner-error" role="alert">
          <span>{error}</span>
          <button type="button" aria-label="Dismiss error" onClick={onClearError}>
            ×
          </button>
        </div>
      )}
      {notice && (
        <div className="ad-banner ad-banner-success" role="status">
          <span>{notice}</span>
          <button type="button" aria-label="Dismiss notice" onClick={onClearNotice}>
            ×
          </button>
        </div>
      )}
    </>
  );
}

type ProgramFormState = {
  code: string;
  name: string;
  awardType: string;
  duration: string;
  description: string;
  isActive: boolean;
};

const EMPTY_PROGRAM_FORM: ProgramFormState = {
  code: '',
  name: '',
  awardType: 'Certificate',
  duration: '',
  description: '',
  isActive: true,
};

export function ProgrammesManager() {
  const { token, demoMode, loading: authLoading } = useAuth();
  const isLive = Boolean(token) && !demoMode;

  const [items, setItems] = useState<ProgramRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState<ProgramRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<ProgramRecord | null>(null);
  const [modalError, setModalError] = useState('');
  const [form, setForm] = useState<ProgramFormState>(EMPTY_PROGRAM_FORM);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    async function hydrate() {
      if (!isLive) {
        if (active) {
          setItems(DEMO_PROGRAMS_SEED);
          setLoading(false);
        }
        return;
      }
      try {
        const data = await listPrograms();
        if (active) {
          setItems(data);
          setError('');
        }
      } catch (err) {
        if (active) setError(formatError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [authLoading, isLive]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus =
        statusFilter === 'All' ||
        (statusFilter === 'Active' && item.isActive) ||
        (statusFilter === 'Inactive' && !item.isActive);
      const matchesQuery =
        !q ||
        `${item.code} ${item.name} ${item.awardType} ${item.duration ?? ''}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const activeCount = items.filter((item) => item.isActive).length;
  const inactiveCount = items.length - activeCount;

  function openCreate() {
    setModalError('');
    setEditing(null);
    setForm(EMPTY_PROGRAM_FORM);
    setCreating(true);
  }

  function openEdit(program: ProgramRecord) {
    setModalError('');
    setCreating(false);
    setEditing(program);
    setForm({
      code: program.code,
      name: program.name,
      awardType: program.awardType,
      duration: program.duration ?? '',
      description: program.description ?? '',
      isActive: program.isActive,
    });
  }

  function closeFormModal() {
    setCreating(false);
    setEditing(null);
    setModalError('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setModalError('');
    setSaving(true);

    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      awardType: form.awardType.trim(),
      duration: form.duration.trim() ? form.duration.trim() : null,
      description: form.description.trim() ? form.description.trim() : null,
      isActive: form.isActive,
    };

    try {
      if (!isLive) {
        if (editing) {
          setItems((prev) =>
            prev
              .map((item) => (item.id === editing.id ? { ...item, ...payload } : item))
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
          setNotice(`Updated programme ${payload.code} (demo mode).`);
        } else {
          const created: ProgramRecord = {
            id: `demo-prog-${Date.now()}`,
            ...payload,
          };
          setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
          setNotice(`Added programme ${payload.code} (demo mode).`);
        }
        closeFormModal();
        return;
      }

      if (editing) {
        const updated = await updateProgram(editing.id, payload);
        setItems((prev) =>
          prev
            .map((item) => (item.id === editing.id ? updated : item))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        setNotice(`Programme ${updated.code} updated.`);
      } else {
        const created = await createProgram(payload);
        setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        setNotice(`Programme ${created.code} created.`);
      }
      closeFormModal();
    } catch (err) {
      setModalError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setModalError('');
    setSaving(true);
    try {
      if (!isLive) {
        setItems((prev) => prev.filter((item) => item.id !== deleting.id));
        setNotice(`Deleted programme ${deleting.code} (demo mode).`);
        setDeleting(null);
        return;
      }

      await deleteProgram(deleting.id);
      setItems((prev) => prev.filter((item) => item.id !== deleting.id));
      setNotice(`Programme ${deleting.code} deleted.`);
      setDeleting(null);
    } catch (err) {
      setModalError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="management-content mc-library">
      <div className="mc-heading">
        <div>
          <p className="eyebrow">ACADEMIC CONFIGURATION · {roles['system-admin'].label}</p>
          <h1>Programme Definitions</h1>
          <p>Define programme codes, award types, durations and catalogue status.</p>
        </div>
        <div className="ad-heading-actions">
          <button type="button" className="ad-primary-btn" onClick={openCreate}>
            + Add programme
          </button>
        </div>
      </div>

      <NoticeBanner
        notice={notice}
        error={error}
        onClearNotice={() => setNotice('')}
        onClearError={() => setError('')}
      />

      <section className="mc-summary" aria-label="Programme Definitions summary">
        <article className="mc-metric">
          <span>Defined programmes</span>
          <strong>{items.length}</strong>
          <small>{isLive ? 'Live catalogue' : 'Demo catalogue'}</small>
        </article>
        <article className="mc-metric">
          <span>Active</span>
          <strong>{activeCount}</strong>
          <small>Ready for offerings</small>
        </article>
        <article className="mc-metric">
          <span>Inactive</span>
          <strong>{inactiveCount}</strong>
          <small>Hidden or planned</small>
        </article>
      </section>

      <section className="mc-register">
        <div className="mc-register-heading">
          <div>
            <p className="eyebrow">REGISTER</p>
            <h2>Programme definitions</h2>
            <span>
              {loading
                ? 'Loading programmes…'
                : `${visible.length} of ${items.length} ${items.length === 1 ? 'record' : 'records'}`}
            </span>
          </div>
          <div className="mc-filters">
            <label>
              <span className="sr-only">Search programmes</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search code, name or award…"
              />
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(event.target.value as 'All' | 'Active' | 'Inactive')
                }
              >
                <option value="All">All statuses</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="mc-empty">Loading programme definitions…</div>
        ) : items.length > 0 ? (
          <div className="mc-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Programme</th>
                  <th>Award type</th>
                  <th>Duration</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length ? (
                  visible.map((program) => (
                    <tr key={program.id}>
                      <td>{program.code}</td>
                      <td>
                        <strong>{program.name}</strong>
                      </td>
                      <td>{program.awardType}</td>
                      <td>{program.duration || '—'}</td>
                      <td>
                        <StatusBadge
                          label={program.isActive ? 'Active' : 'Inactive'}
                          good={program.isActive}
                        />
                      </td>
                      <td>
                        <div className="ad-row-actions">
                          <button
                            type="button"
                            className="mc-row-action"
                            onClick={() => openEdit(program)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="mc-row-action ad-row-delete"
                            onClick={() => {
                              setModalError('');
                              setDeleting(program);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="mc-empty">
                      No programmes match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mc-empty">
            No programmes defined yet. Click &ldquo;+ Add programme&rdquo; to create the first one.
          </div>
        )}
      </section>

      {!isLive && (
        <p className="mc-prototype-note">
          Demo mode · Changes to programme definitions are kept in memory for this session. Sign in
          as System Administrator to persist to the backend API.
        </p>
      )}

      {(creating || editing) && (
        <ModalDialog
          eyebrow={editing ? 'EDIT PROGRAMME' : 'NEW PROGRAMME'}
          title={editing ? `Edit ${editing.code}` : 'Add programme definition'}
          onClose={closeFormModal}
        >
          <form className="ad-form" onSubmit={handleSubmit}>
            {modalError && (
              <div className="ad-banner ad-banner-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}
            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="prog-code">Programme code *</label>
                <input
                  id="prog-code"
                  type="text"
                  required
                  minLength={2}
                  maxLength={30}
                  placeholder="e.g. DT-02"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="prog-award">Award type *</label>
                <input
                  id="prog-award"
                  type="text"
                  list="prog-award-options"
                  required
                  minLength={2}
                  maxLength={50}
                  placeholder="e.g. Diploma"
                  value={form.awardType}
                  onChange={(e) => setForm((f) => ({ ...f, awardType: e.target.value }))}
                />
                <datalist id="prog-award-options">
                  <option value="Certificate" />
                  <option value="Diploma" />
                  <option value="Degree" />
                  <option value="Postgraduate" />
                </datalist>
              </div>
            </div>

            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="prog-name">Programme name *</label>
                <input
                  id="prog-name"
                  type="text"
                  required
                  minLength={2}
                  maxLength={150}
                  placeholder="e.g. Diploma in Theology"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="prog-duration">Duration</label>
                <input
                  id="prog-duration"
                  type="text"
                  maxLength={50}
                  placeholder="e.g. 2 years"
                  value={form.duration}
                  onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                />
              </div>
            </div>

            <div className="ad-field">
              <label htmlFor="prog-description">Description</label>
              <textarea
                id="prog-description"
                rows={3}
                maxLength={10000}
                placeholder="Brief overview of programme scope and outcomes…"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>

            <label className="ad-checkbox-row">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
              />
              <span>Active in academic catalogue</span>
            </label>

            <div className="ad-dialog-actions">
              <button type="button" className="mc-secondary" onClick={closeFormModal} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="ad-primary-btn" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create programme'}
              </button>
            </div>
          </form>
        </ModalDialog>
      )}

      {deleting && (
        <ModalDialog
          eyebrow="DELETE PROGRAMME"
          title={`Delete ${deleting.code}?`}
          onClose={() => setDeleting(null)}
        >
          {modalError && (
            <div className="ad-banner ad-banner-error" role="alert">
              <span>{modalError}</span>
            </div>
          )}
          <p className="ad-confirm-copy">
            Are you sure you want to delete <strong>{deleting.name}</strong> ({deleting.code})?
          </p>
          <div className="ad-dialog-actions">
            <button
              type="button"
              className="mc-secondary"
              onClick={() => setDeleting(null)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ad-danger-btn"
              onClick={handleDelete}
              disabled={saving}
            >
              {saving ? 'Deleting…' : 'Delete programme'}
            </button>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}

type CourseFormState = {
  code: string;
  title: string;
  credits: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  description: string;
};

const EMPTY_COURSE_FORM: CourseFormState = {
  code: '',
  title: '',
  credits: '3',
  status: 'ACTIVE',
  description: '',
};

const COURSE_STATUS_LABELS: Record<'ACTIVE' | 'INACTIVE' | 'ARCHIVED', string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export function CoursesManager() {
  const { token, demoMode, loading: authLoading } = useAuth();
  const isLive = Boolean(token) && !demoMode;

  const [items, setItems] = useState<CourseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'>('All');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState<CourseRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<CourseRecord | null>(null);
  const [modalError, setModalError] = useState('');
  const [form, setForm] = useState<CourseFormState>(EMPTY_COURSE_FORM);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    async function hydrate() {
      if (!isLive) {
        if (active) {
          setItems(DEMO_COURSES_SEED);
          setLoading(false);
        }
        return;
      }
      try {
        const data = await listCourses();
        if (active) {
          setItems(data);
          setError('');
        }
      } catch (err) {
        if (active) setError(formatError(err));
      } finally {
        if (active) setLoading(false);
      }
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, [authLoading, isLive]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const matchesQuery =
        !q || `${item.code} ${item.title} ${item.description ?? ''}`.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [items, query, statusFilter]);

  const activeCount = items.filter((item) => item.status === 'ACTIVE').length;
  const inactiveOrArchivedCount = items.length - activeCount;

  function openCreate() {
    setModalError('');
    setEditing(null);
    setForm(EMPTY_COURSE_FORM);
    setCreating(true);
  }

  function openEdit(course: CourseRecord) {
    setModalError('');
    setCreating(false);
    setEditing(course);
    setForm({
      code: course.code,
      title: course.title,
      credits: String(course.credits ?? 3),
      status: course.status,
      description: course.description ?? '',
    });
  }

  function closeFormModal() {
    setCreating(false);
    setEditing(null);
    setModalError('');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setModalError('');

    const parsedCredits = Number.parseInt(form.credits, 10);
    if (Number.isNaN(parsedCredits) || parsedCredits < 0 || parsedCredits > 100) {
      setModalError('Credits must be a whole number between 0 and 100.');
      return;
    }

    setSaving(true);
    const payload = {
      code: form.code.trim(),
      title: form.title.trim(),
      credits: parsedCredits,
      status: form.status,
      description: form.description.trim() ? form.description.trim() : null,
    };

    try {
      if (!isLive) {
        if (editing) {
          setItems((prev) =>
            prev
              .map((item) => (item.id === editing.id ? { ...item, ...payload } : item))
              .sort((a, b) => a.code.localeCompare(b.code)),
          );
          setNotice(`Updated course ${payload.code} (demo mode).`);
        } else {
          const created: CourseRecord = {
            id: `demo-course-${Date.now()}`,
            ...payload,
          };
          setItems((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)));
          setNotice(`Added course ${payload.code} (demo mode).`);
        }
        closeFormModal();
        return;
      }

      if (editing) {
        const updated = await updateCourse(editing.id, payload);
        setItems((prev) =>
          prev
            .map((item) => (item.id === editing.id ? updated : item))
            .sort((a, b) => a.code.localeCompare(b.code)),
        );
        setNotice(`Course ${updated.code} updated.`);
      } else {
        const created = await createCourse(payload);
        setItems((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)));
        setNotice(`Course ${created.code} created.`);
      }
      closeFormModal();
    } catch (err) {
      setModalError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setModalError('');
    setSaving(true);
    try {
      if (!isLive) {
        setItems((prev) => prev.filter((item) => item.id !== deleting.id));
        setNotice(`Deleted course ${deleting.code} (demo mode).`);
        setDeleting(null);
        return;
      }

      await deleteCourse(deleting.id);
      setItems((prev) => prev.filter((item) => item.id !== deleting.id));
      setNotice(`Course ${deleting.code} deleted.`);
      setDeleting(null);
    } catch (err) {
      setModalError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="management-content mc-library">
      <div className="mc-heading">
        <div>
          <p className="eyebrow">ACADEMIC CONFIGURATION · {roles['system-admin'].label}</p>
          <h1>Course Definitions</h1>
          <p>Define course codes, titles, credits and offering status.</p>
        </div>
        <div className="ad-heading-actions">
          <button type="button" className="ad-primary-btn" onClick={openCreate}>
            + Add course
          </button>
        </div>
      </div>

      <NoticeBanner
        notice={notice}
        error={error}
        onClearNotice={() => setNotice('')}
        onClearError={() => setError('')}
      />

      <section className="mc-summary" aria-label="Course Definitions summary">
        <article className="mc-metric">
          <span>Course definitions</span>
          <strong>{items.length}</strong>
          <small>{isLive ? 'Live catalogue' : 'Demo catalogue'}</small>
        </article>
        <article className="mc-metric">
          <span>Active</span>
          <strong>{activeCount}</strong>
          <small>Available for delivery</small>
        </article>
        <article className="mc-metric">
          <span>Inactive / Archived</span>
          <strong>{inactiveOrArchivedCount}</strong>
          <small>Not currently active</small>
        </article>
      </section>

      <section className="mc-register">
        <div className="mc-register-heading">
          <div>
            <p className="eyebrow">REGISTER</p>
            <h2>Course definitions</h2>
            <span>
              {loading
                ? 'Loading courses…'
                : `${visible.length} of ${items.length} ${items.length === 1 ? 'record' : 'records'}`}
            </span>
          </div>
          <div className="mc-filters">
            <label>
              <span className="sr-only">Search courses</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search code or title…"
              />
            </label>
            <label>
              <span className="sr-only">Filter by status</span>
              <select
                value={statusFilter}
                onChange={(event) =>
                  setStatusFilter(
                    event.target.value as 'All' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED',
                  )
                }
              >
                <option value="All">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
                <option value="ARCHIVED">Archived</option>
              </select>
            </label>
          </div>
        </div>

        {loading ? (
          <div className="mc-empty">Loading course definitions…</div>
        ) : items.length > 0 ? (
          <div className="mc-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Course</th>
                  <th>Credits</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length ? (
                  visible.map((course) => (
                    <tr key={course.id}>
                      <td>{course.code}</td>
                      <td>
                        <strong>{course.title}</strong>
                      </td>
                      <td>{course.credits}</td>
                      <td>
                        <StatusBadge
                          label={COURSE_STATUS_LABELS[course.status]}
                          good={course.status === 'ACTIVE'}
                        />
                      </td>
                      <td>
                        <div className="ad-row-actions">
                          <button
                            type="button"
                            className="mc-row-action"
                            onClick={() => openEdit(course)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="mc-row-action ad-row-delete"
                            onClick={() => {
                              setModalError('');
                              setDeleting(course);
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="mc-empty">
                      No courses match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mc-empty">
            No courses defined yet. Click &ldquo;+ Add course&rdquo; to create the first one.
          </div>
        )}
      </section>

      {!isLive && (
        <p className="mc-prototype-note">
          Demo mode · Changes to course definitions are kept in memory for this session. Sign in as
          System Administrator to persist to the backend API.
        </p>
      )}

      {(creating || editing) && (
        <ModalDialog
          eyebrow={editing ? 'EDIT COURSE' : 'NEW COURSE'}
          title={editing ? `Edit ${editing.code}` : 'Add course definition'}
          onClose={closeFormModal}
        >
          <form className="ad-form" onSubmit={handleSubmit}>
            {modalError && (
              <div className="ad-banner ad-banner-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}
            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="course-code">Course code *</label>
                <input
                  id="course-code"
                  type="text"
                  required
                  minLength={2}
                  maxLength={30}
                  placeholder="e.g. TH201"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="course-credits">Credits *</label>
                <input
                  id="course-credits"
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={form.credits}
                  onChange={(e) => setForm((f) => ({ ...f, credits: e.target.value }))}
                />
              </div>
            </div>

            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="course-title">Course title *</label>
                <input
                  id="course-title"
                  type="text"
                  required
                  minLength={2}
                  maxLength={180}
                  placeholder="e.g. Foundations of Theology"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="course-status">Status *</label>
                <select
                  id="course-status"
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as 'ACTIVE' | 'INACTIVE' | 'ARCHIVED',
                    }))
                  }
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </div>

            <div className="ad-field">
              <label htmlFor="course-description">Description</label>
              <textarea
                id="course-description"
                rows={3}
                maxLength={10000}
                placeholder="Course synopsis and learning focus…"
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              />
            </div>

            <div className="ad-dialog-actions">
              <button type="button" className="mc-secondary" onClick={closeFormModal} disabled={saving}>
                Cancel
              </button>
              <button type="submit" className="ad-primary-btn" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Create course'}
              </button>
            </div>
          </form>
        </ModalDialog>
      )}

      {deleting && (
        <ModalDialog
          eyebrow="DELETE COURSE"
          title={`Delete ${deleting.code}?`}
          onClose={() => setDeleting(null)}
        >
          {modalError && (
            <div className="ad-banner ad-banner-error" role="alert">
              <span>{modalError}</span>
            </div>
          )}
          <p className="ad-confirm-copy">
            Are you sure you want to delete <strong>{deleting.title}</strong> ({deleting.code})?
            Courses with student enrollments cannot be deleted.
          </p>
          <div className="ad-dialog-actions">
            <button
              type="button"
              className="mc-secondary"
              onClick={() => setDeleting(null)}
              disabled={saving}
            >
              Cancel
            </button>
            <button
              type="button"
              className="ad-danger-btn"
              onClick={handleDelete}
              disabled={saving}
            >
              {saving ? 'Deleting…' : 'Delete course'}
            </button>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
