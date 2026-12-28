'use client';

import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useAuth } from '@/components/providers/auth-provider';
import {
  ApiClientError,
  createHopCourse,
  createHopProgram,
  deleteHopCourse,
  deleteHopProgram,
  listCourses,
  listHopCourses,
  listHopPrograms,
  listPrograms,
  updateHopCourse,
  updateHopProgram,
  type CourseRecord,
  type HopCourseRecord,
  type HopProgramRecord,
  type ProgramRecord,
} from '@/lib/api';
import { courses as demoCourses, programmes as demoProgrammes, roles } from '@/lib/demo-data';
import { ProgrammeWorkspace } from './programme-workspace';
import '../system-admin/academic-definitions.css';
import './programme-workspace.css';

const DEMO_HOP_PROGRAMS_SEED: HopProgramRecord[] = demoProgrammes.map((p, index) => ({
  id: `demo-hop-prog-${index + 1}`,
  code: p.code,
  name: p.name,
  awardType: p.type,
  duration: p.duration,
  description: p.description,
  isActive: p.status !== 'Applications opening soon',
  referenceProgramId: null,
  courses: [],
  _count: { courses: 0, intakePrograms: 0 },
}));

const DEMO_HOP_COURSES_SEED: HopCourseRecord[] = demoCourses.map((c, index) => ({
  id: `demo-hop-course-${index + 1}`,
  code: c.code,
  title: c.name,
  description: c.unit,
  credits: 3,
  status: 'ACTIVE',
  hopProgramId: DEMO_HOP_PROGRAMS_SEED[index % DEMO_HOP_PROGRAMS_SEED.length]?.id ?? null,
  referenceCourseId: null,
  hopProgram: DEMO_HOP_PROGRAMS_SEED[index % DEMO_HOP_PROGRAMS_SEED.length]
    ? {
        id: DEMO_HOP_PROGRAMS_SEED[index % DEMO_HOP_PROGRAMS_SEED.length].id,
        code: DEMO_HOP_PROGRAMS_SEED[index % DEMO_HOP_PROGRAMS_SEED.length].code,
        name: DEMO_HOP_PROGRAMS_SEED[index % DEMO_HOP_PROGRAMS_SEED.length].name,
      }
    : null,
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

type HopProgramFormState = {
  code: string;
  name: string;
  awardType: string;
  duration: string;
  description: string;
  isActive: boolean;
  referenceProgramId: string;
};

const EMPTY_PROGRAM_FORM: HopProgramFormState = {
  code: '',
  name: '',
  awardType: 'Certificate',
  duration: '',
  description: '',
  isActive: true,
  referenceProgramId: '',
};

export function HopProgrammesManager() {
  const { token, demoMode, loading: authLoading } = useAuth();
  const isLive = Boolean(token) && !demoMode;

  const [items, setItems] = useState<HopProgramRecord[]>([]);
  const [referencePrograms, setReferencePrograms] = useState<ProgramRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Active' | 'Inactive'>('All');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState<HopProgramRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<HopProgramRecord | null>(null);
  const [managing, setManaging] = useState<{ id: string; justCreated: boolean } | null>(null);
  const [demoCourses, setDemoCourses] = useState<HopCourseRecord[]>(DEMO_HOP_COURSES_SEED);
  const [modalError, setModalError] = useState('');
  const [form, setForm] = useState<HopProgramFormState>(EMPTY_PROGRAM_FORM);
  const managed = managing ? (items.find((item) => item.id === managing.id) ?? null) : null;

  /** Keeps the course count of a programme in step after its courses change in the workspace. */
  function coursesChanged(programId: string, courses: HopCourseRecord[]) {
    setItems((prev) =>
      prev.map((item) =>
        item.id === programId ? { ...item, courses, _count: { courses: courses.length, intakePrograms: item._count?.intakePrograms ?? 0 } } : item,
      ),
    );
    if (!isLive) setDemoCourses((prev) => [...prev.filter((course) => course.hopProgramId !== programId), ...courses]);
  }

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    async function hydrate() {
      if (!isLive) {
        if (active) {
          setItems(
            DEMO_HOP_PROGRAMS_SEED.map((program) => {
              const count = DEMO_HOP_COURSES_SEED.filter((course) => course.hopProgramId === program.id).length;
              return { ...program, _count: { courses: count, intakePrograms: 0 } };
            }),
          );
          setLoading(false);
        }
        return;
      }
      try {
        const [hopData, refData] = await Promise.all([
          listHopPrograms(),
          listPrograms().catch(() => [] as ProgramRecord[]),
        ]);
        if (active) {
          setItems(hopData);
          setReferencePrograms(refData);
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
  const totalAttachedCourses = items.reduce(
    (sum, item) => sum + (item._count?.courses ?? item.courses?.length ?? 0),
    0,
  );

  function openCreate() {
    setModalError('');
    setEditing(null);
    setForm(EMPTY_PROGRAM_FORM);
    setCreating(true);
  }

  function openEdit(program: HopProgramRecord) {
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
      referenceProgramId: program.referenceProgramId ?? '',
    });
  }

  function closeFormModal() {
    setCreating(false);
    setEditing(null);
    setModalError('');
  }

  function handleSelectReference(refId: string) {
    if (!refId) {
      setForm((f) => ({ ...f, referenceProgramId: '' }));
      return;
    }
    const ref = referencePrograms.find((p) => p.id === refId);
    if (!ref) return;
    setForm((f) => ({
      ...f,
      referenceProgramId: ref.id,
      code: f.code || ref.code,
      name: f.name || ref.name,
      awardType: ref.awardType || f.awardType,
      duration: f.duration || ref.duration || '',
      description: f.description || ref.description || '',
    }));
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
      referenceProgramId: form.referenceProgramId ? form.referenceProgramId : null,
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
          const created: HopProgramRecord = {
            id: `demo-hop-prog-${Date.now()}`,
            ...payload,
            courses: [],
            _count: { courses: 0, intakePrograms: 0 },
          };
          setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
          setNotice(`Added programme ${payload.code} (demo mode).`);
          closeFormModal();
          setManaging({ id: created.id, justCreated: true });
          return;
        }
        closeFormModal();
        return;
      }

      if (editing) {
        const updated = await updateHopProgram(editing.id, payload);
        setItems((prev) =>
          prev
            .map((item) => (item.id === editing.id ? updated : item))
            .sort((a, b) => a.name.localeCompare(b.name)),
        );
        setNotice(`Programme ${updated.code} updated.`);
      } else {
        const created = await createHopProgram(payload);
        setItems((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)));
        setNotice(`Programme ${created.code} created.`);
        closeFormModal();
        // Straight on to the next step: the programme's courses.
        setManaging({ id: created.id, justCreated: true });
        return;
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

      await deleteHopProgram(deleting.id);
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
          <p className="eyebrow">ACADEMIC OFFERINGS · {roles['head-of-programs'].label}</p>
          <h1>Programmes</h1>
          <p>
            Create a programme, then click <strong>Manage</strong> to build its courses. Programmes and
            their courses appear in Academic Years, where each intake gets its courses semester by
            semester.
          </p>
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

      <section className="mc-summary" aria-label="Head of Programs Programmes summary">
        <article className="mc-metric">
          <span>Offered programmes</span>
          <strong>{items.length}</strong>
          <small>{isLive ? 'Available for intakes' : 'Demo catalogue'}</small>
        </article>
        <article className="mc-metric">
          <span>Active</span>
          <strong>{activeCount}</strong>
          <small>Selectable in Intake Management</small>
        </article>
        <article className="mc-metric">
          <span>Attached courses</span>
          <strong>{totalAttachedCourses}</strong>
          <small>Courses linked to programmes</small>
        </article>
      </section>

      <section className="mc-register">
        <div className="mc-register-heading">
          <div>
            <p className="eyebrow">OFFERINGS REGISTER</p>
            <h2>Head of Programs programmes</h2>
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
                placeholder="Search code, name, or award…"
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
          <div className="mc-empty">Loading programmes…</div>
        ) : items.length > 0 ? (
          <div className="mc-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Programme</th>
                  <th>Award</th>
                  <th>Duration</th>
                  <th>Courses</th>
                  <th>Status</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.length ? (
                  visible.map((program) => {
                    const courseCount =
                      program._count?.courses ?? program.courses?.length ?? 0;
                    return (
                      <tr key={program.id}>
                        <td>{program.code}</td>
                        <td>
                          <strong>{program.name}</strong>
                          {program.referenceProgram && (
                            <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                              Ref: {program.referenceProgram.code} — {program.referenceProgram.name}
                            </div>
                          )}
                        </td>
                        <td>{program.awardType}</td>
                        <td>{program.duration || '—'}</td>
                        <td>
                          <button
                            type="button"
                            className="pw-count-link"
                            onClick={() => setManaging({ id: program.id, justCreated: false })}
                          >
                            {courseCount} {courseCount === 1 ? 'course' : 'courses'}
                          </button>
                        </td>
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
                              className="mc-row-action pw-manage-btn"
                              onClick={() => setManaging({ id: program.id, justCreated: false })}
                            >
                              Manage
                            </button>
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
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={7} className="mc-empty">
                      No programmes match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mc-empty">
            No programmes created yet. Click &ldquo;+ Add programme&rdquo; to create one for intakes.
          </div>
        )}
      </section>

      {(creating || editing) && (
        <ModalDialog
          eyebrow={editing ? 'EDIT PROGRAMME' : 'NEW PROGRAMME'}
          title={editing ? `Edit ${editing.code}` : 'Create programme offering'}
          onClose={closeFormModal}
        >
          <form className="ad-form" onSubmit={handleSubmit}>
            {modalError && (
              <div className="ad-banner ad-banner-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}

            {referencePrograms.length > 0 && (
              <div className="ad-field">
                <label htmlFor="hop-prog-ref">
                  Reference definition (System Admin — optional, for reference only)
                </label>
                <select
                  id="hop-prog-ref"
                  value={form.referenceProgramId}
                  onChange={(e) => handleSelectReference(e.target.value)}
                >
                  <option value="">None (create custom programme)</option>
                  {referencePrograms.map((ref) => (
                    <option key={ref.id} value={ref.id}>
                      {ref.code} — {ref.name} ({ref.awardType})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="hop-prog-code">Programme code *</label>
                <input
                  id="hop-prog-code"
                  type="text"
                  required
                  minLength={2}
                  maxLength={30}
                  placeholder="e.g. DTH"
                  value={form.code}
                  onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="hop-prog-award">Award type *</label>
                <input
                  id="hop-prog-award"
                  type="text"
                  required
                  minLength={2}
                  maxLength={50}
                  placeholder="e.g. Certificate, Diploma, Degree"
                  value={form.awardType}
                  onChange={(e) => setForm((f) => ({ ...f, awardType: e.target.value }))}
                />
              </div>
            </div>

            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="hop-prog-name">Programme name *</label>
                <input
                  id="hop-prog-name"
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
                <label htmlFor="hop-prog-duration">Duration</label>
                <input
                  id="hop-prog-duration"
                  type="text"
                  maxLength={50}
                  placeholder="e.g. 2 years"
                  value={form.duration}
                  onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
                />
              </div>
            </div>

            <div className="ad-field">
              <label htmlFor="hop-prog-description">Description</label>
              <textarea
                id="hop-prog-description"
                rows={3}
                maxLength={10000}
                placeholder="Programme overview and academic scope…"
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
              <span>Active (available for selection in intakes)</span>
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

      {managed && managing && !editing && (
        <ProgrammeWorkspace
          key={managed.id}
          programme={managed}
          isLive={isLive}
          demoCourses={demoCourses}
          justCreated={managing.justCreated}
          onClose={() => setManaging(null)}
          onEditProgramme={() => openEdit(managed)}
          onCoursesChanged={(courses) => coursesChanged(managed.id, courses)}
        />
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
            Programmes linked to an intake cannot be deleted.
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

type HopCourseFormState = {
  code: string;
  title: string;
  credits: string;
  status: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  hopProgramId: string;
  referenceCourseId: string;
  description: string;
};

const EMPTY_COURSE_FORM: HopCourseFormState = {
  code: '',
  title: '',
  credits: '3',
  status: 'ACTIVE',
  hopProgramId: '',
  referenceCourseId: '',
  description: '',
};

const COURSE_STATUS_LABELS: Record<'ACTIVE' | 'INACTIVE' | 'ARCHIVED', string> = {
  ACTIVE: 'Active',
  INACTIVE: 'Inactive',
  ARCHIVED: 'Archived',
};

export function HopCoursesManager() {
  const { token, demoMode, loading: authLoading } = useAuth();
  const isLive = Boolean(token) && !demoMode;

  const [items, setItems] = useState<HopCourseRecord[]>([]);
  const [programs, setPrograms] = useState<HopProgramRecord[]>([]);
  const [referenceCourses, setReferenceCourses] = useState<CourseRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED'>('All');
  const [programFilter, setProgramFilter] = useState<string>('ALL');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const [editing, setEditing] = useState<HopCourseRecord | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<HopCourseRecord | null>(null);
  const [modalError, setModalError] = useState('');
  const [form, setForm] = useState<HopCourseFormState>(EMPTY_COURSE_FORM);

  useEffect(() => {
    if (authLoading) return;
    let active = true;
    async function hydrate() {
      if (!isLive) {
        if (active) {
          setItems(DEMO_HOP_COURSES_SEED);
          setPrograms(DEMO_HOP_PROGRAMS_SEED);
          setLoading(false);
        }
        return;
      }
      try {
        const [courseData, programData, refData] = await Promise.all([
          listHopCourses(),
          listHopPrograms(),
          listCourses().catch(() => [] as CourseRecord[]),
        ]);
        if (active) {
          setItems(courseData);
          setPrograms(programData);
          setReferenceCourses(refData);
          setError('');
          // Links such as ?programme=<id> open the page on one programme's courses.
          const wanted = new URLSearchParams(window.location.search).get('programme');
          if (wanted && programData.some((program) => program.id === wanted)) setProgramFilter(wanted);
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
      const matchesProgram =
        programFilter === 'ALL' ||
        (programFilter === 'UNASSIGNED' ? !item.hopProgramId : item.hopProgramId === programFilter);
      const matchesQuery =
        !q ||
        `${item.code} ${item.title} ${item.description ?? ''} ${item.hopProgram?.name ?? ''}`
          .toLowerCase()
          .includes(q);
      return matchesStatus && matchesProgram && matchesQuery;
    });
  }, [items, query, statusFilter, programFilter]);

  const activeCount = items.filter((item) => item.status === 'ACTIVE').length;
  const linkedCount = items.filter((item) => Boolean(item.hopProgramId)).length;

  function openCreate() {
    setModalError('');
    setEditing(null);
    // Adding while one programme is shown links the new course to that programme.
    const preset = programFilter !== 'ALL' && programFilter !== 'UNASSIGNED' ? programFilter : '';
    setForm({ ...EMPTY_COURSE_FORM, hopProgramId: preset });
    setCreating(true);
  }

  function openEdit(course: HopCourseRecord) {
    setModalError('');
    setCreating(false);
    setEditing(course);
    setForm({
      code: course.code,
      title: course.title,
      credits: String(course.credits ?? 3),
      status: course.status,
      hopProgramId: course.hopProgramId ?? '',
      referenceCourseId: course.referenceCourseId ?? '',
      description: course.description ?? '',
    });
  }

  function closeFormModal() {
    setCreating(false);
    setEditing(null);
    setModalError('');
  }

  function handleSelectReference(refId: string) {
    if (!refId) {
      setForm((f) => ({ ...f, referenceCourseId: '' }));
      return;
    }
    const ref = referenceCourses.find((c) => c.id === refId);
    if (!ref) return;
    setForm((f) => ({
      ...f,
      referenceCourseId: ref.id,
      code: f.code || ref.code,
      title: f.title || ref.title,
      credits: String(ref.credits ?? 3),
      status: ref.status,
      description: f.description || ref.description || '',
    }));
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
      hopProgramId: form.hopProgramId ? form.hopProgramId : null,
      referenceCourseId: form.referenceCourseId ? form.referenceCourseId : null,
      description: form.description.trim() ? form.description.trim() : null,
    };

    try {
      if (!isLive) {
        const linkedProgram = programs.find((p) => p.id === payload.hopProgramId) ?? null;
        if (editing) {
          setItems((prev) =>
            prev
              .map((item) =>
                item.id === editing.id
                  ? {
                      ...item,
                      ...payload,
                      hopProgram: linkedProgram
                        ? { id: linkedProgram.id, code: linkedProgram.code, name: linkedProgram.name }
                        : null,
                    }
                  : item,
              )
              .sort((a, b) => a.code.localeCompare(b.code)),
          );
          setNotice(`Updated course ${payload.code} (demo mode).`);
        } else {
          const created: HopCourseRecord = {
            id: `demo-hop-course-${Date.now()}`,
            ...payload,
            hopProgram: linkedProgram
              ? { id: linkedProgram.id, code: linkedProgram.code, name: linkedProgram.name }
              : null,
          };
          setItems((prev) => [...prev, created].sort((a, b) => a.code.localeCompare(b.code)));
          setNotice(`Added course ${payload.code} (demo mode).`);
        }
        closeFormModal();
        return;
      }

      if (editing) {
        const updated = await updateHopCourse(editing.id, payload);
        setItems((prev) =>
          prev
            .map((item) => (item.id === editing.id ? updated : item))
            .sort((a, b) => a.code.localeCompare(b.code)),
        );
        setNotice(`Course ${updated.code} updated.`);
      } else {
        const created = await createHopCourse(payload);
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

      await deleteHopCourse(deleting.id);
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
          <p className="eyebrow">ACADEMIC OFFERINGS · {roles['head-of-programs'].label}</p>
          <h1>Courses</h1>
          <p>
            Create courses and attach them to a programme. Each course then becomes available in
            Academic Years, where you place it in an intake&apos;s semester.
          </p>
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

      <section className="mc-summary" aria-label="Head of Programs Courses summary">
        <article className="mc-metric">
          <span>Course offerings</span>
          <strong>{items.length}</strong>
          <small>{isLive ? 'Head of Programs catalogue' : 'Demo catalogue'}</small>
        </article>
        <article className="mc-metric">
          <span>Linked to programmes</span>
          <strong>{linkedCount}</strong>
          <small>Attached to a programme</small>
        </article>
        <article className="mc-metric">
          <span>Active</span>
          <strong>{activeCount}</strong>
          <small>Available for delivery</small>
        </article>
      </section>

      <section className="mc-register">
        <div className="mc-register-heading">
          <div>
            <p className="eyebrow">OFFERINGS REGISTER</p>
            <h2>Head of Programs courses</h2>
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
              <span className="sr-only">Filter by programme</span>
              <select
                value={programFilter}
                onChange={(event) => setProgramFilter(event.target.value)}
              >
                <option value="ALL">All programmes</option>
                <option value="UNASSIGNED">Unassigned</option>
                {programs.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.code} — {program.name}
                  </option>
                ))}
              </select>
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
          <div className="mc-empty">Loading courses…</div>
        ) : items.length > 0 ? (
          <div className="mc-table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Course</th>
                  <th>Linked Programme</th>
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
                        {course.referenceCourse && (
                          <div style={{ fontSize: '0.78rem', color: 'var(--ink-soft)' }}>
                            Ref: {course.referenceCourse.code} — {course.referenceCourse.title}
                          </div>
                        )}
                      </td>
                      <td>
                        {course.hopProgram
                          ? `${course.hopProgram.code} — ${course.hopProgram.name}`
                          : 'Unassigned'}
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
                    <td colSpan={6} className="mc-empty">
                      No courses match your search or filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="mc-empty">
            No courses created yet. Click &ldquo;+ Add course&rdquo; to create and link one to a
            programme.
          </div>
        )}
      </section>

      {(creating || editing) && (
        <ModalDialog
          eyebrow={editing ? 'EDIT COURSE' : 'NEW COURSE'}
          title={editing ? `Edit ${editing.code}` : 'Create course offering'}
          onClose={closeFormModal}
        >
          <form className="ad-form" onSubmit={handleSubmit}>
            {modalError && (
              <div className="ad-banner ad-banner-error" role="alert">
                <span>{modalError}</span>
              </div>
            )}

            {referenceCourses.length > 0 && (
              <div className="ad-field">
                <label htmlFor="hop-course-ref">
                  Reference definition (System Admin — optional, for reference only)
                </label>
                <select
                  id="hop-course-ref"
                  value={form.referenceCourseId}
                  onChange={(e) => handleSelectReference(e.target.value)}
                >
                  <option value="">None (create custom course)</option>
                  {referenceCourses.map((ref) => (
                    <option key={ref.id} value={ref.id}>
                      {ref.code} — {ref.title} ({ref.credits} credits)
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="ad-field">
              <label htmlFor="hop-course-program">Link to Programme (Head of Programs)</label>
              <select
                id="hop-course-program"
                value={form.hopProgramId}
                onChange={(e) => setForm((f) => ({ ...f, hopProgramId: e.target.value }))}
              >
                <option value="">Unassigned (no programme linked yet)</option>
                {programs.map((program) => (
                  <option key={program.id} value={program.id}>
                    {program.code} — {program.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="ad-form-row">
              <div className="ad-field">
                <label htmlFor="hop-course-code">Course code *</label>
                <input
                  id="hop-course-code"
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
                <label htmlFor="hop-course-credits">Credits *</label>
                <input
                  id="hop-course-credits"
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
                <label htmlFor="hop-course-title">Course title *</label>
                <input
                  id="hop-course-title"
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
                <label htmlFor="hop-course-status">Status *</label>
                <select
                  id="hop-course-status"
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
              <label htmlFor="hop-course-description">Description</label>
              <textarea
                id="hop-course-description"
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
