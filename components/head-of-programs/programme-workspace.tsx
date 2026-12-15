'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiClientError,
  createHopCourse,
  deleteHopCourse,
  listHopCourses,
  updateHopCourse,
  type HopCourseRecord,
  type HopProgramRecord,
} from '@/lib/api';

type CourseStatus = 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';

interface CourseForm {
  code: string;
  title: string;
  credits: string;
  status: CourseStatus;
  description: string;
}

const EMPTY: CourseForm = { code: '', title: '', credits: '3', status: 'ACTIVE', description: '' };
const STATUS_LABELS: Record<CourseStatus, string> = { ACTIVE: 'Active', INACTIVE: 'Inactive', ARCHIVED: 'Archived' };

function formatError(err: unknown) {
  if (err instanceof ApiClientError || err instanceof Error) return err.message;
  return 'Something went wrong. Please try again.';
}

/** Suggests the next course code for a programme, e.g. DTH101 → DTH102. */
function suggestCode(programme: HopProgramRecord, courses: HopCourseRecord[]) {
  const prefix = programme.code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const numbers = courses
    .map((course) => course.code.toUpperCase())
    .filter((code) => code.startsWith(prefix))
    .map((code) => Number(code.slice(prefix.length).replace(/\D/g, '')))
    .filter((value) => Number.isFinite(value) && value > 0);
  return `${prefix}${numbers.length ? Math.max(...numbers) + 1 : 101}`;
}

/**
 * Manage one programme: its courses (create, edit, retire, remove) and where each course is scheduled
 * in the academic years. Courses created here can then be placed in an intake's semester under Academic Years.
 */
export function ProgrammeWorkspace({
  programme,
  isLive,
  demoCourses,
  justCreated,
  onClose,
  onEditProgramme,
  onCoursesChanged,
}: {
  programme: HopProgramRecord;
  isLive: boolean;
  demoCourses: HopCourseRecord[];
  justCreated: boolean;
  onClose: () => void;
  onEditProgramme: () => void;
  onCoursesChanged: (courses: HopCourseRecord[]) => void;
}) {
  const [courses, setCourses] = useState<HopCourseRecord[] | null>(isLive ? null : demoCourses.filter((course) => course.hopProgramId === programme.id));
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(justCreated ? `${programme.code} is ready. Add its courses below, then schedule them in an academic year.` : '');
  const [editing, setEditing] = useState<HopCourseRecord | null>(null);
  // A programme that was just created has no courses yet, so its first code can be suggested straight away.
  const [form, setForm] = useState<CourseForm>(justCreated ? { ...EMPTY, code: suggestCode(programme, []) } : EMPTY);
  const [formOpen, setFormOpen] = useState(justCreated);
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState<HopCourseRecord | null>(null);
  const [filter, setFilter] = useState<'ALL' | CourseStatus>('ALL');

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!isLive) return;
    let active = true;
    listHopCourses({ hopProgramId: programme.id })
      .then((data) => active && setCourses(data))
      .catch((err) => active && setError(formatError(err)));
    return () => {
      active = false;
    };
  }, [isLive, programme.id]);

  const list = useMemo(() => courses ?? [], [courses]);

  const visible = list.filter((course) => filter === 'ALL' || course.status === filter);
  const active = list.filter((course) => course.status === 'ACTIVE');
  const credits = active.reduce((sum, course) => sum + course.credits, 0);
  const placements = list.flatMap((course) => course.referenceCourse?.yearClasses ?? []);
  const years = new Set(placements.filter((row) => !row.academicYear.closedAt).map((row) => row.academicYear.name));
  const unscheduled = active.filter((course) => !(course.referenceCourse?.yearClasses ?? []).some((row) => !row.academicYear.closedAt)).length;

  function store(next: HopCourseRecord[]) {
    const sorted = [...next].sort((a, b) => a.code.localeCompare(b.code));
    setCourses(sorted);
    onCoursesChanged(sorted);
  }

  function startAdd() {
    setEditing(null);
    setForm({ ...EMPTY, code: suggestCode(programme, list) });
    setFormOpen(true);
    setError('');
  }

  function startEdit(course: HopCourseRecord) {
    setEditing(course);
    setForm({
      code: course.code,
      title: course.title,
      credits: String(course.credits),
      status: course.status,
      description: course.description ?? '',
    });
    setFormOpen(true);
    setError('');
  }

  async function submit(event: FormEvent, addAnother: boolean) {
    event.preventDefault();
    const credits = Number.parseInt(form.credits, 10);
    if (Number.isNaN(credits) || credits < 0 || credits > 100) {
      setError('Credits must be a whole number between 0 and 100.');
      return;
    }
    const payload = {
      code: form.code.trim(),
      title: form.title.trim(),
      credits,
      status: form.status,
      description: form.description.trim() || null,
      hopProgramId: programme.id,
    };
    setSaving(true);
    setError('');
    try {
      if (editing) {
        const updated = isLive ? await updateHopCourse(editing.id, payload) : { ...editing, ...payload };
        store(list.map((course) => (course.id === editing.id ? updated : course)));
        setNotice(`${updated.code} updated.`);
      } else {
        const created: HopCourseRecord = isLive
          ? await createHopCourse(payload)
          : {
              id: `demo-hop-course-${Date.now()}`,
              ...payload,
              referenceCourseId: null,
              hopProgram: { id: programme.id, code: programme.code, name: programme.name },
            };
        const next = [...list, created];
        store(next);
        setNotice(`${created.code} · ${created.title} added to ${programme.code}.`);
        if (addAnother) {
          setForm({ ...EMPTY, credits: form.credits, code: suggestCode(programme, next) });
          return;
        }
      }
      setFormOpen(false);
      setEditing(null);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  async function confirmRemove() {
    if (!removing) return;
    setSaving(true);
    setError('');
    try {
      if (isLive) await deleteHopCourse(removing.id);
      store(list.filter((course) => course.id !== removing.id));
      setNotice(`${removing.code} removed from ${programme.code}.`);
      setRemoving(null);
    } catch (err) {
      setError(formatError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="mc-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="mc-dialog pw-dialog" role="dialog" aria-modal="true" aria-label={`Manage ${programme.code}`}>
        <button type="button" className="mc-dialog-close" aria-label="Close" onClick={onClose}>
          ×
        </button>
        <p className="eyebrow">MANAGE PROGRAMME</p>
        <div className="pw-title">
          <div>
            <h2>
              {programme.code} · {programme.name}
            </h2>
            <p>
              {programme.awardType}
              {programme.duration ? ` · ${programme.duration}` : ''} · {programme.isActive ? 'Active' : 'Inactive'}
            </p>
          </div>
          <button type="button" className="mc-secondary" onClick={onEditProgramme}>
            Edit programme details
          </button>
        </div>

        <ol className="pw-steps" aria-label="How a programme is taught">
          <li className="done">
            <strong>Programme</strong>
            <small>Created</small>
          </li>
          <li className={active.length ? 'done' : 'current'}>
            <strong>Courses</strong>
            <small>{active.length ? `${active.length} active` : 'Add them here'}</small>
          </li>
          <li className={years.size ? 'done' : active.length ? 'current' : ''}>
            <strong>Academic year</strong>
            <small>{years.size ? [...years].join(', ') : 'Add intakes, place courses in semesters'}</small>
          </li>
        </ol>

        {error && (
          <div className="ad-banner ad-banner-error" role="alert">
            <span>{error}</span>
            <button type="button" aria-label="Dismiss error" onClick={() => setError('')}>
              ×
            </button>
          </div>
        )}
        {notice && (
          <div className="ad-banner ad-banner-success" role="status">
            <span>{notice}</span>
            <button type="button" aria-label="Dismiss notice" onClick={() => setNotice('')}>
              ×
            </button>
          </div>
        )}

        <div className="pw-stats">
          <div>
            <span>Courses</span>
            <strong>{list.length}</strong>
          </div>
          <div>
            <span>Active</span>
            <strong>{active.length}</strong>
          </div>
          <div>
            <span>Credits (active)</span>
            <strong>{credits}</strong>
          </div>
          <div>
            <span>Not yet scheduled</span>
            <strong className={unscheduled ? 'pw-warn' : ''}>{unscheduled}</strong>
          </div>
        </div>

        {formOpen ? (
          <form className="ad-form pw-form" onSubmit={(event) => void submit(event, false)}>
            <h3>{editing ? `Edit ${editing.code}` : `New course for ${programme.code}`}</h3>
            <div className="pw-form-grid">
              <div className="ad-field">
                <label htmlFor="pw-code">Code *</label>
                <input
                  id="pw-code"
                  required
                  minLength={2}
                  maxLength={30}
                  value={form.code}
                  onChange={(event) => setForm({ ...form, code: event.target.value })}
                />
              </div>
              <div className="ad-field pw-wide">
                <label htmlFor="pw-title">Course title *</label>
                <input
                  id="pw-title"
                  required
                  minLength={2}
                  maxLength={180}
                  autoFocus
                  placeholder="e.g. Introduction to Pastoral Care"
                  value={form.title}
                  onChange={(event) => setForm({ ...form, title: event.target.value })}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="pw-credits">Credits *</label>
                <input
                  id="pw-credits"
                  type="number"
                  required
                  min={0}
                  max={100}
                  value={form.credits}
                  onChange={(event) => setForm({ ...form, credits: event.target.value })}
                />
              </div>
              <div className="ad-field">
                <label htmlFor="pw-status">Status</label>
                <select id="pw-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as CourseStatus })}>
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="ARCHIVED">Archived</option>
                </select>
              </div>
            </div>
            <div className="ad-field">
              <label htmlFor="pw-description">Description</label>
              <textarea
                id="pw-description"
                rows={2}
                maxLength={10000}
                placeholder="What students learn in this course…"
                value={form.description}
                onChange={(event) => setForm({ ...form, description: event.target.value })}
              />
            </div>
            <div className="ad-dialog-actions">
              <button
                type="button"
                className="mc-secondary"
                disabled={saving}
                onClick={() => {
                  setFormOpen(false);
                  setEditing(null);
                }}
              >
                Cancel
              </button>
              {!editing && (
                <button
                  type="button"
                  className="mc-secondary"
                  disabled={saving || !form.code.trim() || !form.title.trim()}
                  onClick={(event) => void submit(event, true)}
                >
                  Save &amp; add another
                </button>
              )}
              <button type="submit" className="ad-primary-btn" disabled={saving}>
                {saving ? 'Saving…' : editing ? 'Save changes' : 'Add course'}
              </button>
            </div>
          </form>
        ) : (
          <div className="pw-toolbar">
            <div className="pw-filter" role="tablist" aria-label="Filter courses">
              {(['ALL', 'ACTIVE', 'INACTIVE', 'ARCHIVED'] as const).map((value) => (
                <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
                  {value === 'ALL' ? 'All' : STATUS_LABELS[value]}
                </button>
              ))}
            </div>
            <button type="button" className="ad-primary-btn" onClick={startAdd}>
              + Add course
            </button>
          </div>
        )}

        {courses === null ? (
          <div className="mc-empty">Loading courses…</div>
        ) : visible.length ? (
          <ul className="pw-courses">
            {visible.map((course) => {
              const scheduled = (course.referenceCourse?.yearClasses ?? []).filter((row) => !row.academicYear.closedAt);
              return (
                <li key={course.id} className={`pw-course pw-${course.status.toLowerCase()}`}>
                  <div className="pw-course-main">
                    <span className="pw-code">{course.code}</span>
                    <div>
                      <strong>{course.title}</strong>
                      <small>
                        {course.credits} {course.credits === 1 ? 'credit' : 'credits'} · {STATUS_LABELS[course.status]}
                        {course.description ? ` · ${course.description}` : ''}
                      </small>
                      <div className="pw-placements">
                        {scheduled.length ? (
                          scheduled.map((row) => (
                            <span key={row.id} className="pw-chip">
                              {row.academicYear.name} · {row.yearIntake?.name ?? 'all students'} · {row.term.semester}
                            </span>
                          ))
                        ) : course.status === 'ACTIVE' ? (
                          <span className="pw-chip pw-chip-muted">Not scheduled in an academic year yet</span>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="ad-row-actions">
                    <button type="button" className="mc-row-action" onClick={() => startEdit(course)}>
                      Edit
                    </button>
                    {course.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        className="mc-row-action"
                        title="Stop offering this course without deleting it"
                        onClick={() =>
                          void (async () => {
                            setError('');
                            try {
                              const updated = isLive ? await updateHopCourse(course.id, { status: 'INACTIVE' }) : { ...course, status: 'INACTIVE' as const };
                              store(list.map((row) => (row.id === course.id ? updated : row)));
                              setNotice(`${course.code} set to inactive: it is no longer offered for new placements.`);
                            } catch (err) {
                              setError(formatError(err));
                            }
                          })()
                        }
                      >
                        Retire
                      </button>
                    ) : null}
                    <button type="button" className="mc-row-action ad-row-delete" onClick={() => setRemoving(course)}>
                      Delete
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="pw-empty">
            <strong>{list.length ? 'No courses match this filter.' : `${programme.code} has no courses yet.`}</strong>
            {!list.length && <p>Add the courses taught in this programme. Each one can then be placed in an intake&apos;s semester.</p>}
          </div>
        )}

        {removing && (
          <div className="pw-confirm" role="alertdialog" aria-label={`Delete ${removing.code}`}>
            <p>
              Delete <strong>{removing.code} · {removing.title}</strong> from {programme.code}? If it is already scheduled in an academic year, its
              school catalogue entry stays; consider <em>Retire</em> instead.
            </p>
            <div className="ad-dialog-actions">
              <button type="button" className="mc-secondary" onClick={() => setRemoving(null)} disabled={saving}>
                Keep
              </button>
              <button type="button" className="ad-danger-btn" onClick={() => void confirmRemove()} disabled={saving}>
                {saving ? 'Deleting…' : 'Delete course'}
              </button>
            </div>
          </div>
        )}

        <p className="pw-next">
          Next: open <Link href="/portal/head-of-programs/academic-years">Academic Years</Link>, add {programme.code} and its intakes, then place these
          courses in each semester.
        </p>
      </section>
    </div>
  );
}
