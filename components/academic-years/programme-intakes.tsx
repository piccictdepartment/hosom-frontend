'use client';

import { useEffect, useState } from 'react';
import { LecturerDialog } from '@/components/lecturer/lecturer-pages';
import { Banner, LoadingState, StatusPill } from '@/components/learning/shared';
import { fullName } from '@/lib/learning-api';
import { TransferList, TransferSaveBar, type TransferItem } from './transfer-list';
import { describeError } from '@/lib/system-admin-api';
import {
  formatYearDate,
  listIntakeOptions,
  plural,
  type AcademicYear,
  type CatalogueCourse,
  type IntakeOption,
  type YearClass,
  type YearIntake,
  type YearProgramme,
  type YearTerm,
} from '@/lib/academic-years-api';

/** A delete action shown as a trash icon; `label` is read by screen readers and shown on hover. */
export function DeleteButton({ label, onClick, size = 'md' }: { label: string; onClick: () => void; size?: 'sm' | 'md' }) {
  return (
    <button type="button" className={`ay-delete ay-delete-${size}`} onClick={onClick} aria-label={label} title={label}>
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d="M9 3h6m-9 4h12m-1 0-.7 11.2A2 2 0 0 1 14.3 20H9.7a2 2 0 0 1-2-1.8L7 7m3 4v5m4-5v5" />
      </svg>
    </button>
  );
}

export function lecturerNames(course: { lecturers: { isPrimary: boolean; lecturer: { firstName: string; surname: string } }[] }) {
  if (!course.lecturers.length) return null;
  return [...course.lecturers]
    .sort((a, b) => Number(b.isPrimary) - Number(a.isPrimary))
    .map((row) => fullName(row.lecturer))
    .join(', ');
}

// ------------------------------------------------------------------ the board: one intake, its semesters side by side

export interface IntakeBoardActions {
  onAddCourses: (termId: string) => void;
  onEditClass: (item: YearClass) => void;
  onRemoveClass: (item: YearClass) => void;
}

/** One semester column: the courses the intake takes in that term. */
function SemesterColumn({
  term,
  classes,
  started,
  editable,
  actions,
}: {
  term: YearTerm;
  classes: YearClass[];
  started: boolean;
  editable: boolean;
  actions: IntakeBoardActions;
}) {
  const credits = classes.reduce((sum, item) => sum + item.course.credits, 0);
  return (
    <section className={`ay-semester${term.isCurrent ? ' current' : ''}`} aria-label={term.semester}>
      <header>
        <span>
          <strong>{term.semester}</strong>
          {term.isCurrent && <StatusPill status="LIVE" label="Now" />}
        </span>
        <small>
          {formatYearDate(term.startDate)} – {formatYearDate(term.endDate)}
        </small>
      </header>
      {classes.length ? (
        <ul>
          {classes.map((item) => {
            const lecturers = lecturerNames(item.course);
            return (
              <li key={item.id} className={`ay-course${item.course.status !== 'ACTIVE' ? ' inactive' : ''}`}>
                <div className="ay-course-head">
                  <strong>{item.course.code}</strong>
                  <span className="ay-credits">{plural(item.course.credits, 'credit')}</span>
                </div>
                <span className="ay-course-title">{item.course.title}</span>
                <small className={lecturers ? '' : 'ay-warn-text'}>{lecturers ?? 'No lecturer yet'}</small>
                {item.course.status !== 'ACTIVE' && <small className="ay-warn-text">Course is {item.course.status.toLowerCase()}: nobody is enrolled</small>}
                {started && <small>{plural(item.enrolled, 'student')} enrolled</small>}
                {item.notes && <small className="ay-course-note">{item.notes}</small>}
                {editable && (
                  <span className="ay-course-actions">
                    <button type="button" className="lp-link" onClick={() => actions.onEditClass(item)}>
                      Move
                    </button>
                    <DeleteButton size="sm" label={`Remove ${item.course.code}`} onClick={() => actions.onRemoveClass(item)} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="ay-semester-empty">No courses in {term.semester.toLowerCase()} yet.</p>
      )}
      <footer>
        <small>
          {plural(classes.length, 'course')} · {plural(credits, 'credit')}
        </small>
        {editable && (
          <button type="button" className="lp-outline ay-add-course" onClick={() => actions.onAddCourses(term.id)}>
            {classes.length ? 'Manage courses' : '+ Add courses'}
          </button>
        )}
      </footer>
    </section>
  );
}

/** An intake of a programme with its courses laid out semester by semester. */
export function IntakeBoard({
  year,
  row,
  intake,
  editable,
  actions,
  onRemove,
  onCopyFrom,
}: {
  year: AcademicYear;
  row: YearProgramme;
  intake: YearIntake;
  editable: boolean;
  actions: IntakeBoardActions;
  onRemove: () => void;
  onCopyFrom: (fromIntakeId: string) => void;
}) {
  const [copyFrom, setCopyFrom] = useState('');
  const classes = row.classes.filter((item) => item.yearIntakeId === intake.id);
  const sources = row.intakes.filter((other) => other.id !== intake.id && other.courses > 0);
  const started = Boolean(year.startedAt);
  const students = started ? intake.enrolledStudents : intake.eligibleStudents;

  return (
    <div className="ay-intake">
      <header className="ay-intake-head">
        <div>
          <span className="ay-intake-name">
            <strong>{intake.name}</strong>
            {intake.intake && <span className="ay-tag">Admissions · {intake.intake.code}</span>}
          </span>
          <small>
            {students === null ? '' : `${plural(students, 'student')} ${started ? 'enrolled' : 'to enrol'} · `}
            {plural(intake.courses, 'course')} · {plural(intake.credits, 'credit')} this year
            {intake.notes ? ` · ${intake.notes}` : ''}
          </small>
          {!started && intake.eligibleStudents === 0 && (
            <small className="ay-warn-text">No students of {row.program.code} have this intake on their record yet.</small>
          )}
        </div>
        {editable && (
          <div className="ll-row-actions">
            {sources.length > 0 && (
              <>
                <select aria-label={`Copy courses into ${intake.name} from another intake`} value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}>
                  <option value="">Copy courses from…</option>
                  {sources.map((other) => (
                    <option key={other.id} value={other.id}>
                      {other.name} ({plural(other.courses, 'course')})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="lp-outline"
                  disabled={!copyFrom}
                  onClick={() => {
                    onCopyFrom(copyFrom);
                    setCopyFrom('');
                  }}
                >
                  Copy
                </button>
              </>
            )}
            <DeleteButton label={`Remove ${intake.name}`} onClick={onRemove} />
          </div>
        )}
      </header>
      {year.terms.length ? (
        <div className="ay-semesters" style={{ ['--ay-columns' as string]: Math.min(year.terms.length, 4) }}>
          {year.terms.map((term) => (
            <SemesterColumn
              key={term.id}
              term={term}
              classes={classes.filter((item) => item.termId === term.id)}
              started={started}
              editable={editable}
              actions={actions}
            />
          ))}
        </div>
      ) : (
        <p className="lp-muted">Add a semester to the year before placing courses.</p>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ intakes of a programme: assign and revoke

export interface IntakePick {
  intakeId: string;
  name: string;
}

const tidy = (value: string) => value.trim().replace(/\s+/g, ' ');

export function IntakesDialog({
  year,
  row,
  error,
  onSave,
  onClose,
}: {
  year: AcademicYear;
  row: YearProgramme;
  error: string;
  onSave: (adds: IntakePick[], removes: YearIntake[]) => Promise<void>;
  onClose: () => void;
}) {
  const [options, setOptions] = useState<IntakeOption[] | null>(null);
  const [withoutIntake, setWithoutIntake] = useState(0);
  const [loadError, setLoadError] = useState('');
  const original = new Set(row.intakes.map((intake) => intake.id));
  const [assigned, setAssigned] = useState<Set<string>>(() => new Set(original));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    listIntakeOptions(year.id, row.id)
      .then((result) => {
        if (!active) return;
        setOptions(result.options);
        setWithoutIntake(result.studentsWithoutIntake);
      })
      .catch((err) => active && setLoadError(describeError(err)));
    return () => {
      active = false;
    };
  }, [year.id, row.id]);

  const started = Boolean(year.startedAt);
  const existing: TransferItem[] = row.intakes.map((intake) => {
    const students = started ? intake.enrolledStudents : intake.eligibleStudents;
    return {
      id: intake.id,
      title: intake.name,
      detail: `${plural(intake.courses, 'course')}${students === null ? '' : ` · ${plural(students, 'student')}`}${intake.notes ? ` · ${intake.notes}` : ''}`,
      badge: intake.intake?.code,
      group: 'Already in this year',
    };
  });
  // Only intakes created under Intake Management (admissions) can be assigned.
  const fromOptions: TransferItem[] = (options ?? [])
    .filter((option) => option.source === 'ADMISSIONS' && option.intakeId && !option.added)
    .map((option) => ({
      id: option.key,
      title: option.name,
      detail: `${plural(option.students, 'student')} in ${row.program.code}${option.status ? ` · ${option.status.toLowerCase()}` : ''}${option.opensAt ? ` · opened ${formatYearDate(option.opensAt)}` : ''}`,
      badge: option.code ?? undefined,
      keywords: option.code ?? '',
      group: option.admitsToProgramme ? `Admitted to ${row.program.code}` : 'Other admissions intakes',
    }));
  const items = [...existing, ...fromOptions];

  const adds = items.filter((item) => assigned.has(item.id) && !original.has(item.id));
  const removes = row.intakes.filter((intake) => !assigned.has(intake.id));
  const removedCourses = removes.reduce((sum, intake) => sum + intake.courses, 0);
  const warning = removes.length
    ? `Removing ${removes.map((intake) => intake.name).join(', ')} also takes out ${plural(removedCourses, 'course')}${started ? ' and drops its students’ enrolments in them' : ''}.`
    : undefined;

  async function save() {
    setSaving(true);
    try {
      await onSave(
        adds.map((item) => {
          const option = options?.find((row) => row.key === item.id);
          return { intakeId: option!.intakeId!, name: item.title };
        }),
        removes,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <LecturerDialog label={`Intakes of ${row.program.code}`} onClose={onClose} wide>
      <h2 className="tl-heading">
        Intakes studying {row.program.code} in {year.name}
      </h2>
      <p className="lp-muted tl-lead">
        An intake is a class of students who joined {row.program.name} together. Assign the intakes taking this programme this year; each one then gets
        its own courses per semester.
      </p>
      <Banner error={error || loadError} />
      {!options && !loadError ? (
        <LoadingState label="Finding intakes…" />
      ) : (
        <TransferList
          items={items}
          assigned={assigned}
          original={original}
          onChange={setAssigned}
          availableTitle="Available intakes"
          assignedTitle={`Intakes in ${year.name}`}
          availableEmpty={
            <>
              No more intakes to assign.
              <br />
              Create intakes under Intake Management.
            </>
          }
          assignedEmpty={`No intakes yet. Assign the intakes studying ${row.program.code}.`}
          assignedFooter={<span>{plural(items.filter((item) => assigned.has(item.id)).length, 'intake')} assigned</span>}
        />
      )}
      <small className="lp-muted">
        Intakes come from Intake Management. Students are matched by the intake on their record.
        {withoutIntake > 0 && ` ${plural(withoutIntake, 'student')} of ${row.program.code} have no intake recorded.`}
      </small>
      <TransferSaveBar
        added={adds.length}
        removed={removes.length}
        warning={warning}
        saving={saving}
        saveLabel="Save intakes"
        onReset={() => setAssigned(new Set(original))}
        onSave={() => void save()}
        onCancel={onClose}
      />
    </LecturerDialog>
  );
}

// ------------------------------------------------------------------ courses of one intake in one semester: assign and revoke

export function ClassesDialog({
  year,
  row,
  intake,
  termId,
  courses,
  coursesLoading,
  error,
  onSave,
  onClose,
}: {
  year: AcademicYear;
  row: YearProgramme;
  intake: YearIntake | null;
  termId: string;
  courses: CatalogueCourse[];
  coursesLoading: boolean;
  error: string;
  onSave: (termId: string, addCourseIds: string[], removes: YearClass[], notes: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const group = row.classes.filter((item) => (item.yearIntakeId ?? null) === (intake?.id ?? null));
  const inTerm = (id: string) => group.filter((item) => item.termId === id);
  const [term, setTerm] = useState(termId);
  const [assigned, setAssigned] = useState<Set<string>>(() => new Set(inTerm(termId).map((item) => item.courseId)));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const current = inTerm(term);
  const original = new Set(current.map((item) => item.courseId));
  const termName = year.terms.find((option) => option.id === term)?.semester ?? 'this semester';
  const who = intake ? intake.name : `all ${row.program.code} students`;

  // Every course that can be taught to this programme, plus whatever is already placed here (even if no longer active).
  const usable = courses.filter((course) => course.status === 'ACTIVE' && (!course.programId || course.programId === row.programId));
  const byId = new Map<string, TransferItem & { credits: number }>();
  for (const course of usable) {
    const elsewhere = group.find((item) => item.courseId === course.id && item.termId !== term);
    const lecturers = lecturerNames(course);
    byId.set(course.id, {
      id: course.id,
      title: `${course.code} · ${course.title}`,
      detail: lecturers ?? 'No lecturer yet',
      badge: `${course.credits} cr`,
      credits: course.credits,
      keywords: course.code,
      locked: elsewhere ? `Already in ${elsewhere.term.semester} for ${intake?.name ?? row.program.code}` : undefined,
      group: course.programId ? `${row.program.code} courses` : 'Shared courses',
    });
  }
  for (const item of current) {
    const lecturers = lecturerNames(item.course);
    byId.set(item.courseId, {
      id: item.courseId,
      title: `${item.course.code} · ${item.course.title}`,
      detail: [lecturers ?? 'No lecturer yet', year.startedAt ? plural(item.enrolled, 'student') + ' enrolled' : null, item.course.status !== 'ACTIVE' ? item.course.status.toLowerCase() : null]
        .filter(Boolean)
        .join(' · '),
      badge: `${item.course.credits} cr`,
      credits: item.course.credits,
      keywords: item.course.code,
      group: `${row.program.code} courses`,
    });
  }
  const items = [...byId.values()].sort((a, b) => Number(Boolean(a.locked)) - Number(Boolean(b.locked)) || a.title.localeCompare(b.title));

  const addIds = [...assigned].filter((id) => !original.has(id));
  const removes = current.filter((item) => !assigned.has(item.courseId));
  const dirty = addIds.length + removes.length > 0;
  const credits = items.filter((item) => assigned.has(item.id)).reduce((sum, item) => sum + item.credits, 0);
  const dropping = removes.reduce((sum, item) => sum + item.enrolled, 0);
  const warning = dropping ? `${plural(dropping, 'student enrolment')} in the courses you revoke will be dropped.` : undefined;

  async function save() {
    setSaving(true);
    try {
      await onSave(term, addIds, removes, tidy(notes) || null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <LecturerDialog label={`Courses for ${who}`} onClose={onClose} wide>
      <h2 className="tl-heading">
        {row.program.code} · {intake?.name ?? 'All students'}
      </h2>
      <p className="lp-muted tl-lead">Pick the semester, then assign the courses {who} take in it. Each course is taken once per intake in a year.</p>
      <Banner error={error} />
      <div className="ay-semester-switch" role="radiogroup" aria-label="Semester">
        {year.terms.map((option) => {
          const count = inTerm(option.id).length;
          return (
            <label key={option.id} className={`${term === option.id ? 'active' : ''}${dirty && term !== option.id ? ' blocked' : ''}`}>
              <input
                type="radio"
                name="termId"
                value={option.id}
                checked={term === option.id}
                disabled={dirty && term !== option.id}
                onChange={() => {
                  setTerm(option.id);
                  setAssigned(new Set(inTerm(option.id).map((item) => item.courseId)));
                }}
              />
              <strong>{option.semester}</strong>
              <small>
                {formatYearDate(option.startDate)} – {formatYearDate(option.endDate)} · {plural(count, 'course')}
              </small>
            </label>
          );
        })}
      </div>
      {dirty && <small className="lp-muted">Save or reset your changes to {termName} before switching semester.</small>}
      {coursesLoading ? (
        <LoadingState />
      ) : (
        <TransferList
          key={term}
          items={items}
          assigned={assigned}
          original={original}
          onChange={setAssigned}
          availableTitle="Available courses"
          assignedTitle={`${termName} courses`}
          availableEmpty={
            <>
              No more courses for {row.program.code}.
              <br />
              Add courses under Programmes → Manage.
            </>
          }
          assignedEmpty={`Nothing in ${termName.toLowerCase()} yet. Assign courses from the left.`}
          assignedFooter={
            <span>
              {plural(assigned.size, 'course')} · <b>{plural(credits, 'credit')}</b>
            </span>
          }
        />
      )}
      {addIds.length > 0 && (
        <label className="tl-notes">
          Note for the new courses
          <input value={notes} maxLength={1000} onChange={(event) => setNotes(event.target.value)} placeholder="Optional, e.g. evening class, block release" />
        </label>
      )}
      {year.state === 'ACTIVE' && row.status === 'OFFERED' && addIds.length > 0 && (
        <small className="lp-muted">This year is running: {who} are enrolled in newly assigned courses straight away.</small>
      )}
      <TransferSaveBar
        added={addIds.length}
        removed={removes.length}
        warning={warning}
        saving={saving}
        saveLabel={`Save ${termName}`}
        onReset={() => setAssigned(new Set(original))}
        onSave={() => void save()}
        onCancel={onClose}
      />
    </LecturerDialog>
  );
}
