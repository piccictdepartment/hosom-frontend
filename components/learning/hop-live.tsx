'use client';

import { useMemo, useState, type FormEvent } from 'react';
import {
  LecturerDialog,
  LecturerHero,
  LecturerNote,
  LecturerStats,
  LecturerTable,
} from '@/components/lecturer/lecturer-pages';
import {
  assignLecturerToCourse,
  createAcademicPeriod,
  deleteAcademicPeriod,
  formatDate,
  fullName,
  initials,
  listAcademicPeriodsFull,
  listCourseOfferings,
  listLecturers,
  removeLecturerFromCourse,
  setCurrentAcademicPeriod,
  setLecturerCourses,
  updateAcademicPeriod,
  type AcademicPeriod,
  type CourseOffering,
  type LecturerRecord,
} from '@/lib/learning-api';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader } from './shared';

// ------------------------------------------------------
// Lecturers & course-offering assignment
// ------------------------------------------------------

export function HopLecturersWorkspace() {
  const lecturers = useLoader(() => listLecturers());
  const offerings = useLoader(() => listCourseOfferings());
  const periods = useLoader(() => listAcademicPeriodsFull());
  const action = useAction();
  const [view, setView] = useState<'lecturers' | 'offerings'>('lecturers');
  const [query, setQuery] = useState('');
  const [period, setPeriod] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<LecturerRecord | null>(null);
  const [profile, setProfile] = useState<LecturerRecord | null>(null);

  const people = lecturers.data ?? [];
  const courses = offerings.data ?? [];
  const currentPeriod = (periods.data ?? []).find((item) => item.isCurrent)?.id ?? '';
  const periodFilter = period ?? currentPeriod;
  const scopedCourses = courses.filter((course) => !periodFilter || course.academicPeriodId === periodFilter);
  const unassigned = scopedCourses.filter((course) => course.status === 'ACTIVE' && !course.lecturers.length);

  const refresh = () => Promise.all([lecturers.reload(), offerings.reload()]);

  const visiblePeople = people.filter((person) =>
    `${fullName(person)} ${person.email} ${person.taughtCourses.map((row) => row.course.code).join(' ')}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  const visibleCourses = scopedCourses.filter((course) =>
    `${course.code} ${course.title} ${course.program?.name ?? ''} ${course.lecturers.map((row) => fullName(row.lecturer)).join(' ')}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );

  async function quickAssign(course: CourseOffering, lecturerId: string) {
    if (!lecturerId) return;
    const ok = await action.run(
      () => assignLecturerToCourse(course.id, lecturerId, course.lecturers.length === 0),
      `Lecturer assigned to ${course.code}.`,
    );
    if (ok) void refresh();
  }

  async function unassign(course: CourseOffering, lecturerId: string) {
    const ok = await action.run(() => removeLecturerFromCourse(course.id, lecturerId), `Lecturer removed from ${course.code}.`);
    if (ok) void refresh();
  }

  const loading = (lecturers.loading && !lecturers.data) || (offerings.loading && !offerings.data);

  return (
    <div className="lp-page">
      <h1>Lecturers</h1>
      <LecturerHero
        eyebrow="ACADEMIC SETUP / TEACHING ASSIGNMENTS"
        title="Put the right lecturer on every course."
        copy="Assign course offerings to lecturers. Assignments decide who teaches, uploads materials, runs live classes and marks work, and what students see."
      />
      <LecturerStats
        items={[
          ['Lecturers', people.length],
          ['Active lecturers', people.filter((person) => person.isActive).length],
          ['Offerings this period', scopedCourses.length],
          ['Without a lecturer', unassigned.length],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || lecturers.error || offerings.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      {unassigned.length > 0 && view === 'lecturers' && (
        <div className="ll-callout">
          <strong>{unassigned.length} active course offering{unassigned.length === 1 ? '' : 's'} still need a lecturer:</strong>{' '}
          {unassigned.slice(0, 6).map((course) => course.code).join(', ')}
          {unassigned.length > 6 ? '…' : ''}
          <button type="button" className="lp-link" onClick={() => setView('offerings')}>
            Assign now →
          </button>
        </div>
      )}
      <div className="lp-list-toolbar">
        <div className="lp-tabs">
          <button className={view === 'lecturers' ? 'active' : ''} onClick={() => setView('lecturers')}>
            By lecturer
          </button>
          <button className={view === 'offerings' ? 'active' : ''} onClick={() => setView('offerings')}>
            By course offering
          </button>
        </div>
        <div className="lp-filters">
          <select aria-label="Academic period" value={periodFilter} onChange={(event) => setPeriod(event.target.value)}>
            <option value="">All academic periods</option>
            {(periods.data ?? []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
                {item.isCurrent ? ' (current)' : ''}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Search"
            placeholder={view === 'lecturers' ? 'Search lecturer or course code' : 'Search course or lecturer'}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <LoadingState label="Loading lecturers and course offerings…" />
      ) : view === 'lecturers' ? (
        visiblePeople.length ? (
          <div className="ll-lecturer-grid">
            {visiblePeople.map((person) => {
              const scoped = person.taughtCourses.filter((row) => !periodFilter || row.course.academicPeriod?.id === periodFilter);
              const credits = scoped.reduce((sum, row) => sum + row.course.credits, 0);
              return (
                <article className="ll-lecturer-card" key={person.id}>
                  <header>
                    <span className="ll-avatar">{initials(person)}</span>
                    <div>
                      <h3>{fullName(person)}</h3>
                      <small>{person.email}</small>
                    </div>
                    <StatusPill status={person.isActive ? 'ACTIVE' : 'INACTIVE'} label={person.isActive ? 'Active' : 'Inactive'} />
                  </header>
                  <dl className="ll-mini-stats">
                    <div>
                      <dt>Courses</dt>
                      <dd>{scoped.length}</dd>
                    </div>
                    <div>
                      <dt>Credits</dt>
                      <dd>{credits}</dd>
                    </div>
                    <div>
                      <dt>Students</dt>
                      <dd>{scoped.reduce((sum, row) => sum + row.course._count.enrollments, 0)}</dd>
                    </div>
                  </dl>
                  <div className="ll-load" title="Teaching load (credits)">
                    <span style={{ width: `${Math.min(100, (credits / 18) * 100)}%` }} className={credits > 18 ? 'over' : ''} />
                  </div>
                  <ul className="ll-chips">
                    {scoped.map((row) => (
                      <li key={row.id} title={`${row.course.title}${row.isPrimary ? ' · lead lecturer' : ''}`}>
                        {row.course.code}
                        {row.isPrimary ? ' ★' : ''}
                      </li>
                    ))}
                    {!scoped.length && <li className="empty">No courses this period</li>}
                  </ul>
                  <footer>
                    <button className="lp-primary" disabled={!person.isActive} onClick={() => setAssigning(person)}>
                      Assign courses
                    </button>
                    <button className="lp-link" onClick={() => setProfile(person)}>
                      Details →
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        ) : (
          <EmptyState title={people.length ? 'No matching lecturers' : 'No lecturer accounts yet'}>
            {people.length ? 'Adjust your search.' : 'System Administration creates lecturer accounts under Users.'}
          </EmptyState>
        )
      ) : visibleCourses.length ? (
        <section className="lp-panel">
          <LecturerTable headings={['Course offering', 'Programme', 'Period', 'Students', 'Lecturers', 'Assign']}>
            {visibleCourses.map((course) => {
              const available = people.filter(
                (person) => person.isActive && !course.lecturers.some((row) => row.lecturerId === person.id),
              );
              return (
                <tr key={course.id} className={!course.lecturers.length && course.status === 'ACTIVE' ? 'll-row-attention' : ''}>
                  <td>
                    <strong>
                      {course.code} · {course.title}
                    </strong>
                    <small>
                      {course.credits} credits · {course.status.toLowerCase()}
                    </small>
                  </td>
                  <td>{course.program?.name ?? '—'}</td>
                  <td>{course.academicPeriod?.name ?? '—'}</td>
                  <td>{course._count.enrollments}</td>
                  <td>
                    <ul className="ll-chips">
                      {course.lecturers.map((row) => (
                        <li key={row.id}>
                          {fullName(row.lecturer)}
                          {row.isPrimary ? ' ★' : ''}
                          <button
                            type="button"
                            aria-label={`Remove ${fullName(row.lecturer)} from ${course.code}`}
                            disabled={action.busy}
                            onClick={() => unassign(course, row.lecturerId)}
                          >
                            ×
                          </button>
                        </li>
                      ))}
                      {!course.lecturers.length && <li className="empty">Unassigned</li>}
                    </ul>
                  </td>
                  <td>
                    <select
                      aria-label={`Assign a lecturer to ${course.code}`}
                      value=""
                      disabled={action.busy || !available.length}
                      onChange={(event) => quickAssign(course, event.target.value)}
                    >
                      <option value="">{available.length ? '+ Add lecturer' : 'All assigned'}</option>
                      {available.map((person) => (
                        <option key={person.id} value={person.id}>
                          {fullName(person)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              );
            })}
          </LecturerTable>
        </section>
      ) : (
        <EmptyState title="No course offerings">
          {courses.length ? 'No offerings match this period or search.' : 'Create courses first, then assign them to lecturers.'}
        </EmptyState>
      )}
      <LecturerNote title="How assignments work">
        ★ marks the lead lecturer. Assigned lecturers immediately see the course under My Courses and can publish materials,
        schedule live classes and mark submissions. Removing an assignment revokes that access.
      </LecturerNote>

      {assigning && (
        <AssignCoursesDialog
          lecturer={assigning}
          courses={courses}
          periods={periods.data ?? []}
          defaultPeriod={periodFilter}
          onClose={() => setAssigning(null)}
          onSaved={async (message) => {
            action.setNotice(message);
            setAssigning(null);
            await refresh();
          }}
        />
      )}

      {profile && (
        <LecturerDialog label="Lecturer details" onClose={() => setProfile(null)} wide>
          <div className="ll-person-head">
            <span className="ll-avatar">{initials(profile)}</span>
            <div>
              <h2>{fullName(profile)}</h2>
              <p className="lp-muted">
                {profile.email}
                {profile.phone ? ` · ${profile.phone}` : ''}
              </p>
            </div>
          </div>
          <dl className="lp-detail-grid">
            {[
              ['Account', profile.isActive ? 'Active' : 'Inactive'],
              ['Last sign-in', profile.loggedInAt ? formatDate(profile.loggedInAt) : 'Never'],
              ['Courses (all periods)', String(profile.taughtCourses.length)],
              ['Students taught', String(profile.load?.students ?? 0)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <LecturerTable headings={['Course', 'Programme', 'Period', 'Role', 'Students', 'Assigned']}>
            {profile.taughtCourses.map((row) => (
              <tr key={row.id}>
                <td>
                  <strong>{row.course.code}</strong>
                  <small>{row.course.title}</small>
                </td>
                <td>{row.course.program?.name ?? '—'}</td>
                <td>{row.course.academicPeriod?.name ?? '—'}</td>
                <td>{row.isPrimary ? 'Lead' : 'Co-lecturer'}</td>
                <td>{row.course._count.enrollments}</td>
                <td>{formatDate(row.assignedAt)}</td>
              </tr>
            ))}
          </LecturerTable>
        </LecturerDialog>
      )}
    </div>
  );
}

function AssignCoursesDialog({
  lecturer,
  courses,
  periods,
  defaultPeriod,
  onClose,
  onSaved,
}: {
  lecturer: LecturerRecord;
  courses: CourseOffering[];
  periods: AcademicPeriod[];
  defaultPeriod: string;
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}) {
  const action = useAction();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(lecturer.taughtCourses.map((row) => row.course.id)));
  const [lead, setLead] = useState<Set<string>>(
    () => new Set(lecturer.taughtCourses.filter((row) => row.isPrimary).map((row) => row.course.id)),
  );
  const [period, setPeriod] = useState(defaultPeriod);
  const [query, setQuery] = useState('');

  const groups = useMemo(() => {
    const visible = courses.filter(
      (course) =>
        (course.status === 'ACTIVE' || selected.has(course.id)) &&
        (!period || course.academicPeriodId === period || selected.has(course.id)) &&
        `${course.code} ${course.title}`.toLowerCase().includes(query.toLowerCase()),
    );
    const map = new Map<string, CourseOffering[]>();
    visible.forEach((course) => {
      const key = course.program?.name ?? 'General courses';
      map.set(key, [...(map.get(key) ?? []), course]);
    });
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [courses, period, query, selected]);

  const credits = courses.filter((course) => selected.has(course.id)).reduce((sum, course) => sum + course.credits, 0);
  const added = [...selected].filter((courseId) => !lecturer.taughtCourses.some((row) => row.course.id === courseId)).length;
  const removed = lecturer.taughtCourses.filter((row) => !selected.has(row.course.id)).length;

  function toggle(courseId: string) {
    const next = new Set(selected);
    const nextLead = new Set(lead);
    if (next.has(courseId)) {
      next.delete(courseId);
      nextLead.delete(courseId);
    } else {
      next.add(courseId);
      // New assignments default to lead when the course has no other lecturer.
      if (!courses.find((course) => course.id === courseId)?.lecturers.length) nextLead.add(courseId);
    }
    setSelected(next);
    setLead(nextLead);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const courseIds = [...selected];
    const ok = await action.run(() => setLecturerCourses(lecturer.id, courseIds, courseIds.filter((courseId) => lead.has(courseId))));
    if (ok) await onSaved(`${fullName(lecturer)} now teaches ${courseIds.length} course${courseIds.length === 1 ? '' : 's'}.`);
  }

  return (
    <LecturerDialog label={`Assign courses to ${fullName(lecturer)}`} onClose={onClose} wide>
      <span className="lp-kicker">TEACHING ASSIGNMENT</span>
      <h2>Assign courses to {fullName(lecturer)}</h2>
      <Banner error={action.error} />
      <form className="lp-form" onSubmit={save}>
        <div className="lp-filters ll-filters-wide">
          <select aria-label="Academic period" value={period} onChange={(event) => setPeriod(event.target.value)}>
            <option value="">All academic periods</option>
            {periods.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <input type="search" aria-label="Search courses" placeholder="Search courses" value={query} onChange={(event) => setQuery(event.target.value)} />
        </div>
        <div className="ll-assign-list">
          {groups.map(([programme, items]) => (
            <fieldset key={programme}>
              <legend>{programme}</legend>
              {items.map((course) => {
                const others = course.lecturers.filter((row) => row.lecturerId !== lecturer.id);
                return (
                  <div className={`ll-assign-row${selected.has(course.id) ? ' on' : ''}`} key={course.id}>
                    <label>
                      <input type="checkbox" checked={selected.has(course.id)} onChange={() => toggle(course.id)} />
                      <span>
                        <strong>
                          {course.code} · {course.title}
                        </strong>
                        <small>
                          {course.credits} credits · {course.academicPeriod?.name ?? 'No period'} · {course._count.enrollments} students
                          {others.length ? ` · also taught by ${others.map((row) => fullName(row.lecturer)).join(', ')}` : ''}
                        </small>
                      </span>
                    </label>
                    {selected.has(course.id) && (
                      <label className="ll-lead">
                        <input
                          type="checkbox"
                          checked={lead.has(course.id)}
                          onChange={() => {
                            const next = new Set(lead);
                            if (next.has(course.id)) next.delete(course.id);
                            else next.add(course.id);
                            setLead(next);
                          }}
                        />
                        Lead
                      </label>
                    )}
                  </div>
                );
              })}
            </fieldset>
          ))}
          {!groups.length && <p className="lp-muted">No active courses match. Try another period.</p>}
        </div>
        <div className="ll-assign-summary">
          <span>
            <strong>{selected.size}</strong> courses · <strong>{credits}</strong> credits
          </span>
          <span>
            {added ? `+${added} new` : ''} {removed ? `−${removed} removed` : ''}
          </span>
          {credits > 18 && <span className="ll-warn-text">Heavy teaching load</span>}
        </div>
        <div className="lp-actions">
          <button className="lp-primary" type="submit" disabled={action.busy || (!added && !removed && lead.size === lecturer.taughtCourses.filter((row) => row.isPrimary).length)}>
            {action.busy ? 'Saving…' : 'Save assignments'}
          </button>
          <button className="lp-outline" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}

// ------------------------------------------------------
// Enrolment monitoring & academic periods
// ------------------------------------------------------

export function HopEnrolmentMonitoring({ title = 'Enrolment Monitoring' }: { title?: string } = {}) {
  const periods = useLoader(() => listAcademicPeriodsFull());
  const offerings = useLoader(() => listCourseOfferings());
  const action = useAction();
  const [editor, setEditor] = useState<AcademicPeriod | 'new' | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const rows = periods.data ?? [];
  const current = rows.find((row) => row.isCurrent);
  const focusId = selected ?? current?.id ?? rows[0]?.id ?? '';
  const focus = rows.find((row) => row.id === focusId);
  const focusCourses = (offerings.data ?? []).filter((course) => course.academicPeriodId === focusId);
  const totalEnrolments = focusCourses.reduce((sum, course) => sum + course._count.enrollments, 0);
  const maxEnrolment = Math.max(1, ...focusCourses.map((course) => course._count.enrollments));

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      name: String(form.get('name') || '').trim(),
      academicYear: String(form.get('academicYear') || '').trim(),
      semester: String(form.get('semester') || '').trim(),
      startDate: form.get('startDate') ? new Date(String(form.get('startDate'))).toISOString() : null,
      endDate: form.get('endDate') ? new Date(String(form.get('endDate'))).toISOString() : null,
      isCurrent: form.get('isCurrent') === 'on',
    };
    const ok = await action.run(
      () => (editor && editor !== 'new' ? updateAcademicPeriod(editor.id, input) : createAcademicPeriod(input)),
      editor === 'new' ? 'Academic period created.' : 'Academic period updated.',
    );
    if (ok) {
      setEditor(null);
      void periods.reload();
    }
  }

  const editing = editor && editor !== 'new' ? editor : null;

  return (
    <div className="lp-page">
      <h1>{title}</h1>
      <LecturerHero
        eyebrow="ACADEMIC YEAR / ENROLMENT"
        title="Every enrolment belongs to an academic period."
        copy="Manage academic years and semesters, set the current period and follow enrolment across course offerings."
        action={
          <button className="lp-primary" onClick={() => setEditor('new')}>
            + New academic period
          </button>
        }
      />
      <LecturerStats
        items={[
          ['Current period', current?.name ?? 'Not set'],
          ['Course enrolments (selected)', totalEnrolments],
          ['Programme enrolments (selected)', focus?._count?.programEnrollments ?? 0],
          ['Offerings (selected)', focusCourses.length],
        ]}
      />
      <Banner
        notice={action.notice}
        error={action.error || periods.error || offerings.error}
        onClear={() => {
          action.setNotice('');
          action.setError('');
        }}
      />
      {!current && rows.length > 0 && (
        <div className="ll-callout">
          <strong>No current academic period.</strong> Mark one as current so live classes and new course offerings are
          linked to the right academic year.
        </div>
      )}
      <section className="lp-panel">
        <div className="lp-panel-heading">
          <h2>Academic periods</h2>
          <span>{rows.length} periods</span>
        </div>
        {periods.loading && !periods.data ? (
          <LoadingState />
        ) : rows.length ? (
          <LecturerTable headings={['Period', 'Academic year', 'Dates', 'Offerings', 'Enrolments', 'Status', 'Actions']}>
            {rows.map((row) => (
              <tr key={row.id} className={row.id === focusId ? 'll-row-selected' : ''}>
                <td>
                  <button type="button" className="ll-text-button" onClick={() => setSelected(row.id)}>
                    <strong>{row.name}</strong>
                    <small>{row.semester}</small>
                  </button>
                </td>
                <td>{row.academicYear}</td>
                <td>
                  {formatDate(row.startDate)} – {formatDate(row.endDate)}
                </td>
                <td>{row._count?.courses ?? 0}</td>
                <td>
                  {row._count?.enrollments ?? 0}
                  <small>{row._count?.programEnrollments ?? 0} programme</small>
                </td>
                <td>{row.isCurrent ? <StatusPill status="ACTIVE" label="Current" /> : <StatusPill status="NONE" label="—" />}</td>
                <td>
                  <div className="ll-row-actions">
                    {!row.isCurrent && (
                      <button
                        type="button"
                        className="lp-link"
                        disabled={action.busy}
                        onClick={async () => {
                          const ok = await action.run(() => setCurrentAcademicPeriod(row.id), `${row.name} is now the current period.`);
                          if (ok) void periods.reload();
                        }}
                      >
                        Set current
                      </button>
                    )}
                    <button type="button" className="lp-link" onClick={() => setEditor(row)}>
                      Edit
                    </button>
                    {!row.isCurrent &&
                      !(row._count?.courses || row._count?.enrollments || row._count?.programEnrollments || row._count?.liveClasses) && (
                        <button
                          type="button"
                          className="lp-link ll-danger-link"
                          disabled={action.busy}
                          onClick={async () => {
                            const ok = await action.run(() => deleteAcademicPeriod(row.id), 'Academic period deleted.');
                            if (ok) void periods.reload();
                          }}
                        >
                          Delete
                        </button>
                      )}
                  </div>
                </td>
              </tr>
            ))}
          </LecturerTable>
        ) : (
          <EmptyState title="No academic periods yet" action={<button className="lp-primary" onClick={() => setEditor('new')}>Create the first period</button>}>
            Create an academic period (for example “2026 · Semester 1”) before enrolling students.
          </EmptyState>
        )}
      </section>

      {focus && (
        <section className="lp-panel">
          <div className="lp-panel-heading">
            <div>
              <h2>Enrolment by course · {focus.name}</h2>
              <p className="lp-muted">Course offerings linked to this academic period and their active enrolment.</p>
            </div>
          </div>
          {offerings.loading && !offerings.data ? (
            <LoadingState />
          ) : focusCourses.length ? (
            <div className="ll-bars">
              {focusCourses
                .slice()
                .sort((a, b) => b._count.enrollments - a._count.enrollments)
                .map((course) => (
                  <div className="ll-bar-row" key={course.id}>
                    <div>
                      <strong>{course.code}</strong>
                      <small>
                        {course.title} · {course.lecturers.map((row) => fullName(row.lecturer)).join(', ') || 'no lecturer'}
                      </small>
                    </div>
                    <div className="ll-bar">
                      <span style={{ width: `${(course._count.enrollments / maxEnrolment) * 100}%` }} />
                    </div>
                    <strong>{course._count.enrollments}</strong>
                  </div>
                ))}
            </div>
          ) : (
            <p className="lp-muted">No course offerings are linked to this period yet.</p>
          )}
        </section>
      )}

      <LecturerNote title="Linking enrolment to the academic year">
        Secretariat enrols students into a programme for an academic period, with its course offerings. Live classes inherit
        the course’s period (or the current period), so attendance and results stay tied to the right academic year.
      </LecturerNote>

      {editor && (
        <LecturerDialog label={editing ? 'Edit academic period' : 'New academic period'} onClose={() => setEditor(null)}>
          <h2>{editing ? `Edit ${editing.name}` : 'New academic period'}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={save}>
            <label>
              Display name
              <input name="name" required minLength={2} maxLength={100} defaultValue={editing?.name} placeholder="2027 · Semester 1" />
            </label>
            <div className="lp-form-grid">
              <label>
                Academic year
                <input name="academicYear" required pattern="\d{4}(/\d{4})?" defaultValue={editing?.academicYear ?? String(new Date().getFullYear())} placeholder="2027 or 2026/2027" />
              </label>
              <label>
                Semester / term
                <input name="semester" required maxLength={40} defaultValue={editing?.semester} placeholder="Semester 1" />
              </label>
              <label>
                Start date
                <input name="startDate" type="date" defaultValue={editing?.startDate?.slice(0, 10)} />
              </label>
              <label>
                End date
                <input name="endDate" type="date" defaultValue={editing?.endDate?.slice(0, 10)} />
              </label>
            </div>
            <label className="lp-check">
              <input type="checkbox" name="isCurrent" defaultChecked={editing?.isCurrent ?? !current} /> This is the current
              academic period
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit" disabled={action.busy}>
                {action.busy ? 'Saving…' : 'Save period'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setEditor(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}
    </div>
  );
}
