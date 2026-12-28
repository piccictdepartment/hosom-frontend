'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type FormEvent } from 'react';
import { LecturerDialog, LecturerHero, LecturerNote, LecturerStats, LecturerTable } from '@/components/lecturer/lecturer-pages';
import { Banner, EmptyState, LoadingState, StatusPill, useAction, useLoader, useNow } from '@/components/learning/shared';
import { useConfirm } from '@/components/system-admin/admin-shared';
import { useAuth } from '@/components/providers/auth-provider';
import { fullName } from '@/lib/learning-api';
import { describeError } from '@/lib/system-admin-api';
import {
  STATE_LABELS,
  addYearClasses,
  addYearIntakes,
  addYearProgrammes,
  addYearTerm,
  closeAcademicYear,
  copyIntakeCourses,
  copyYearProgrammes,
  createAcademicYear,
  deleteAcademicYear,
  formatYearDate,
  listAcademicYears,
  listYearCatalogue,
  listYearCourses,
  pauseAcademicYear,
  plural,
  removeYearClass,
  removeYearIntake,
  removeYearProgramme,
  removeYearTerm,
  startAcademicYear,
  stateTone,
  suggestNextYear,
  syncAcademicYear,
  updateAcademicYear,
  updateYearClass,
  updateYearTerm,
  yearProgress,
  type AcademicYear,
  type CatalogueProgramme,
  type EnrolmentResult,
  type ProgrammeAssignmentInput,
  type YearClass,
  type YearIntake,
  type YearProgramme,
  type YearState,
  type YearTerm,
} from '@/lib/academic-years-api';
import { ClassesDialog, DeleteButton, IntakeBoard, IntakesDialog, lecturerNames, type IntakePick } from './programme-intakes';
import './academic-years.css';

type Filter = 'all' | 'PLANNING' | 'RUNNING' | 'CLOSED';
type Dialog =
  | { kind: 'year'; year: AcademicYear | null }
  | { kind: 'programmes' }
  | { kind: 'intakes'; row: YearProgramme }
  | { kind: 'classes'; row: YearProgramme; intake: YearIntake | null; termId: string }
  | { kind: 'class'; row: YearProgramme; item: YearClass }
  | { kind: 'term'; term: YearTerm | null };

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['PLANNING', 'Planning'],
  ['RUNNING', 'Running'],
  ['CLOSED', 'Closed'],
];
const YEARS_OF_STUDY = [1, 2, 3, 4];

function matches(state: YearState, filter: Filter) {
  if (filter === 'all') return true;
  if (filter === 'RUNNING') return state === 'ACTIVE' || state === 'PAUSED';
  return state === filter;
}

function YearPill({ state }: { state: YearState }) {
  return <StatusPill status={stateTone(state)} label={STATE_LABELS[state]} />;
}

function enrolmentNotice(name: string, result: EnrolmentResult, verb: string) {
  const skipped = result.skippedCourses.length ? ` Inactive courses were skipped: ${result.skippedCourses.join(', ')}.` : '';
  return `${name} ${verb}. ${plural(result.enrolmentsCreated, 'new enrolment')} for ${plural(result.students, 'student')}.${skipped}`;
}

/** Checklist of programmes with an optional intake capacity for each one picked. */
function ProgrammePicker({
  programmes,
  value,
  onChange,
}: {
  programmes: CatalogueProgramme[];
  value: Record<string, string>;
  onChange: (value: Record<string, string>) => void;
}) {
  if (!programmes.length) return <p className="lp-muted">Every active programme is already assigned.</p>;
  return (
    <div className="ay-picker">
      {programmes.map((programme) => {
        const picked = programme.id in value;
        return (
          <div className={`ay-pick${picked ? ' picked' : ''}`} key={programme.id}>
            <label className="ay-pick-main">
              <input
                type="checkbox"
                checked={picked}
                disabled={!programme.isActive}
                onChange={(event) => {
                  const next = { ...value };
                  if (event.target.checked) next[programme.id] = '';
                  else delete next[programme.id];
                  onChange(next);
                }}
              />
              <span>
                <strong>
                  {programme.code} · {programme.name}
                </strong>
                <small>
                  {programme.awardType}
                  {programme.duration ? ` · ${programme.duration}` : ''}
                  {!programme.isActive ? ' · inactive in the catalogue' : ''}
                </small>
              </span>
            </label>
            {picked && (
              <label className="ay-inline-field">
                Intake capacity
                <input
                  type="number"
                  min={1}
                  max={100000}
                  placeholder="Optional"
                  value={value[programme.id]}
                  onChange={(event) => onChange({ ...value, [programme.id]: event.target.value })}
                />
              </label>
            )}
          </div>
        );
      })}
    </div>
  );
}

function toAssignments(value: Record<string, string>): ProgrammeAssignmentInput[] {
  return Object.entries(value).map(([programId, capacity]) => ({ programId, intakeCapacity: capacity ? Number(capacity) : null }));
}

/** Planning → Running → Closed, with how far through its dates the year is. */
function YearTimeline({ year, now }: { year: AcademicYear; now: number }) {
  const steps: { key: string; label: string; detail: string; done: boolean; current: boolean }[] = [
    {
      key: 'plan',
      label: 'Planning',
      detail: year.startedAt ? 'Set up' : year.autoStart ? `Starts itself ${formatYearDate(year.startDate)}` : 'Starts when you start it',
      done: Boolean(year.startedAt),
      current: year.state === 'PLANNING',
    },
    {
      key: 'run',
      label: year.state === 'PAUSED' ? 'Paused' : 'Running',
      detail: year.startedAt ? `Started ${formatYearDate(year.startedAt)}` : formatYearDate(year.startDate),
      done: Boolean(year.closedAt),
      current: year.state === 'ACTIVE' || year.state === 'PAUSED',
    },
    {
      key: 'close',
      label: 'Closed',
      detail: year.closedAt ? `Closed ${formatYearDate(year.closedAt)}` : `Closes itself after ${formatYearDate(year.endDate)}`,
      done: Boolean(year.closedAt),
      current: year.state === 'CLOSED',
    },
  ];
  const progress = now ? yearProgress(year, now) : 0;
  return (
    <div className="ay-timeline">
      <ol>
        {steps.map((step) => (
          <li key={step.key} className={`${step.done ? 'done' : ''}${step.current ? ' current' : ''}`}>
            <span className="ay-dot" aria-hidden="true">
              {step.done ? '✓' : ''}
            </span>
            <strong>{step.label}</strong>
            <small>{step.detail}</small>
          </li>
        ))}
      </ol>
      {year.phase === 'IN_PROGRESS' && now > 0 && (
        <div className="ay-progress" aria-label={`${progress}% of the way through ${year.name}`}>
          <span style={{ width: `${progress}%` }} />
          <small>{progress}% through the year</small>
        </div>
      )}
    </div>
  );
}

/** What the year needs before it can start, and what will happen when it does. */
function Readiness({ year }: { year: AcademicYear }) {
  const offered = year.programs.filter((row) => row.status === 'OFFERED');
  const items: { ok: boolean; text: string; warn?: boolean }[] = [
    { ok: year.terms.length > 0, text: year.terms.length ? `${plural(year.terms.length, 'semester')} set` : 'Add at least one semester' },
    { ok: offered.length > 0, text: offered.length ? `${plural(offered.length, 'programme')} offered` : 'Offer at least one programme' },
    {
      ok: year.summary.intakes > 0,
      text: year.summary.intakes ? `${plural(year.summary.intakes, 'intake')} studying` : 'Add the intakes studying each programme',
    },
    { ok: year.summary.classes > 0, text: year.summary.classes ? `${plural(year.summary.classes, 'course')} placed in semesters` : 'Place courses in the semesters' },
  ];
  if (year.readiness.programmesWithoutIntakes.length && offered.length) {
    items.push({ ok: false, warn: true, text: `No intakes yet for ${year.readiness.programmesWithoutIntakes.join(', ')}` });
  }
  if (year.readiness.intakesWithoutCourses.length) {
    items.push({ ok: false, warn: true, text: `No courses yet for ${year.readiness.intakesWithoutCourses.join(', ')} (their students will not be enrolled)` });
  }
  const unplaced = offered.reduce((sum, row) => sum + row.unplacedStudents.filter((group) => group.intake?.trim()).reduce((total, group) => total + group.students, 0), 0);
  if (unplaced && year.summary.intakes) {
    items.push({ ok: false, warn: true, text: `${plural(unplaced, 'student')} belong to an intake not added to this year` });
  }
  return (
    <div className={`ay-readiness${year.readiness.ready ? ' ready' : ''}`}>
      <div>
        <strong>{year.readiness.ready ? `${year.name} is ready to start` : `Before ${year.name} can start`}</strong>
        <ul>
          {items.map((item) => (
            <li key={item.text} className={item.ok ? 'ok' : item.warn ? 'warn' : 'todo'}>
              <span aria-hidden="true">{item.ok ? '✓' : item.warn ? '!' : '○'}</span> {item.text}
            </li>
          ))}
        </ul>
      </div>
      <p>
        {year.state === 'PAUSED'
          ? 'Resuming enrols any students who joined a programme since the year was paused.'
          : year.autoStart
            ? `On ${formatYearDate(year.startDate)} the year activates by itself and enrols about ${plural(year.summary.eligibleStudents ?? 0, 'student')} in their intake's courses.`
            : 'Automatic start is off: start the year yourself when it is ready.'}
      </p>
    </div>
  );
}

/** The programmes offered in a year, one row each, with Manage (its own page) and Delete. */
function ProgrammesTable({
  year,
  yearPath,
  editable,
  onRemove,
}: {
  year: AcademicYear;
  yearPath: string;
  editable: boolean;
  onRemove: (row: YearProgramme) => void;
}) {
  const started = Boolean(year.startedAt);
  return (
    <div className="ay-ptable">
      <LecturerTable headings={['Programme', 'Intakes', 'Courses', started ? 'Enrolled' : 'To enrol', 'Status', 'Actions']}>
        {year.programs.map((row) => {
          const href = `${yearPath}/programmes/${row.id}`;
          const empty = row.intakes.filter((intake) => !intake.courses);
          const credits = row.classes.reduce((sum, item) => sum + item.course.credits, 0);
          return (
            <tr key={row.id} className={row.status === 'SUSPENDED' ? 'ay-row-muted' : ''}>
              <td>
                <Link href={href} className="ay-ptable-name">
                  <strong>{row.program.code}</strong>
                  <span>{row.program.name}</span>
                </Link>
                <small>
                  {row.program.awardType}
                  {row.program.duration ? ` · ${row.program.duration}` : ''}
                  {row.intakeCapacity ? ` · capacity ${row.intakeCapacity}` : ''}
                </small>
              </td>
              <td>
                {row.intakes.length ? (
                  <span className="ay-chips">
                    {row.intakes.slice(0, 3).map((intake) => (
                      <span key={intake.id} className={`ay-chip${intake.courses ? '' : ' warn'}`} title={intake.courses ? plural(intake.courses, 'course') : 'No courses yet'}>
                        {intake.name}
                      </span>
                    ))}
                    {row.intakes.length > 3 && <span className="ay-chip more">+{row.intakes.length - 3}</span>}
                  </span>
                ) : (
                  <span className="ay-warn-text">No intakes yet</span>
                )}
                {empty.length > 0 && row.intakes.length > 0 && <small className="ay-warn-text">{plural(empty.length, 'intake')} without courses</small>}
              </td>
              <td>
                <strong>{row.classes.length}</strong>
                <small>{plural(credits, 'credit')}</small>
              </td>
              <td>{started ? row.enrolledStudents : (row.eligibleStudents ?? '—')}</td>
              <td>
                <StatusPill status={row.status === 'OFFERED' ? 'ACTIVE' : 'SUSPENDED'} label={row.status === 'OFFERED' ? 'Offered' : 'Suspended'} />
              </td>
              <td>
                <div className="ll-row-actions">
                  <Link href={href} className="lp-primary ay-manage">
                    {editable ? 'Manage' : 'View'}
                  </Link>
                  {editable && (
                    <button type="button" className="lp-link ll-danger-link" onClick={() => onRemove(row)}>
                      Delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          );
        })}
      </LecturerTable>
    </div>
  );
}

/** One academic year on the overview: where it is in its life, what it holds, and what it still needs. */
function YearCard({ year, href, now }: { year: AcademicYear; href: string; now: number }) {
  const progress = now && year.phase === 'IN_PROGRESS' ? yearProgress(year, now) : null;
  const todo = year.readiness.blockers.length;
  const status =
    year.state === 'PLANNING' || year.state === 'PAUSED'
      ? todo
        ? { tone: 'todo', text: `${plural(todo, 'step')} before it can start` }
        : { tone: 'ok', text: year.autoStart ? `Ready · starts ${formatYearDate(year.startDate)}` : 'Ready to start' }
      : year.state === 'ACTIVE'
        ? { tone: 'live', text: `Running · closes after ${formatYearDate(year.endDate)}` }
        : { tone: 'done', text: `Closed ${formatYearDate(year.closedAt)}` };
  return (
    <Link href={href} className={`ay-card ay-card-${year.state.toLowerCase()}`}>
      <span className="ay-card-head">
        <strong>{year.name}</strong>
        <YearPill state={year.state} />
      </span>
      <small>
        {formatYearDate(year.startDate)} – {formatYearDate(year.endDate)} · {plural(year.summary.terms, 'semester')}
      </small>
      {progress !== null && (
        <span className="ay-card-progress" aria-label={`${progress}% through ${year.name}`}>
          <span style={{ width: `${progress}%` }} />
        </span>
      )}
      <span className="ay-card-stats">
        <span>
          <b>{year.summary.offered}</b> programmes
        </span>
        <span>
          <b>{year.summary.intakes}</b> intakes
        </span>
        <span>
          <b>{year.summary.classes}</b> courses
        </span>
        <span>
          <b>{year.startedAt ? year.summary.enrolledStudents : (year.summary.eligibleStudents ?? 0)}</b> {year.startedAt ? 'enrolled' : 'to enrol'}
        </span>
      </span>
      <span className={`ay-card-status ${status.tone}`}>{status.text}</span>
      <span className="ay-card-open">Open year →</span>
    </Link>
  );
}

/**
 * Academic years. Without `yearId` it is the overview: every year as a card, and creating a new one.
 * With `yearId` it is that year's own page: its semesters, programmes, intakes and courses.
 */
export function AcademicYearsWorkspace({ yearId, assignmentId, basePath }: { yearId?: string; assignmentId?: string; basePath: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const canManage = user?.role === 'HEAD_OF_PROGRAMS' || user?.role === 'SYSTEM_ADMIN';
  const years = useLoader(listAcademicYears);
  const programmeCatalogue = useLoader(listYearCatalogue);
  const courseCatalogue = useLoader(listYearCourses);
  const action = useAction();
  const { confirm, dialog: confirmDialog } = useConfirm();
  const now = useNow(60_000);

  const [filter, setFilter] = useState<Filter>('all');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [programmePicks, setProgrammePicks] = useState<Record<string, string>>({});
  const [copyFrom, setCopyFrom] = useState('');

  const all = useMemo(() => years.data ?? [], [years.data]);
  const visible = all.filter((year) => matches(year.state, filter));
  const selected = yearId ? (all.find((year) => year.id === yearId) ?? null) : null;
  const yearPath = `${basePath}/${yearId ?? ''}`;
  // On a programme's own page: the programme (its assignment in the year) being managed.
  const programmeRow = assignmentId && selected ? (selected.programs.find((row) => row.id === assignmentId) ?? null) : null;
  const programmes = programmeCatalogue.data ?? [];
  const courses = courseCatalogue.data ?? [];
  const running = all.find((year) => year.state === 'ACTIVE') ?? null;
  const editable = canManage && selected !== null && selected.state !== 'CLOSED';

  /** Replace one year in the list with the server's latest copy. */
  function store(year: AcademicYear) {
    years.setData(all.some((row) => row.id === year.id) ? all.map((row) => (row.id === year.id ? year : row)) : [year, ...all]);
  }

  function clearMessages() {
    action.setNotice('');
    action.setError('');
  }

  function open(next: Dialog) {
    clearMessages();
    setProgrammePicks({});
    setDialog(next);
  }

  /** Runs a dialog save: keeps the dialog open with the error if it fails. */
  async function save(work: () => Promise<string>) {
    try {
      const notice = await work();
      action.setError('');
      action.setNotice(notice);
      setDialog(null);
    } catch (error) {
      action.setError(describeError(error));
    }
  }

  async function saveYear(event: FormEvent<HTMLFormElement>, editing: AcademicYear | null) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? '').trim();
    const input = {
      name: text('name'),
      startDate: text('startDate'),
      endDate: text('endDate'),
      description: text('description') || null,
      autoStart: form.get('autoStart') === 'on',
    };
    await save(async () => {
      if (editing) {
        store(await updateAcademicYear(editing.id, editing.startedAt ? { endDate: input.endDate, description: input.description, autoStart: input.autoStart } : input));
        return `${editing.name} updated.`;
      }
      const created = await createAcademicYear({ ...input, terms: Number(form.get('terms') ?? 2), programs: toAssignments(programmePicks) });
      store(created);
      router.push(`${basePath}/${created.id}`);
      void programmeCatalogue.reload();
      return `${created.name} created with ${plural(created.summary.terms, 'term')} and ${plural(created.summary.programmes, 'programme')}. Next, add the classes for each programme.`;
    });
  }

  async function saveTerm(event: FormEvent<HTMLFormElement>, term: YearTerm | null) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const input = {
      label: String(form.get('label') ?? '').trim(),
      startDate: String(form.get('startDate') ?? ''),
      endDate: String(form.get('endDate') ?? ''),
    };
    await save(async () => {
      store(term ? await updateYearTerm(selected.id, term.id, input) : await addYearTerm(selected.id, input));
      return term ? `${input.label} updated.` : `${input.label} added to ${selected.name}.`;
    });
  }

  /** Applies the courses assigned to and revoked from one intake's semester. Throws so the dialog stays open on failure. */
  async function saveClasses(row: YearProgramme, intake: YearIntake | null, termId: string, addCourseIds: string[], removes: YearClass[], notes: string | null) {
    if (!selected) return;
    const term = selected.terms.find((item) => item.id === termId);
    await save(async () => {
      let enrolled = 0;
      let dropped = 0;
      if (addCourseIds.length) {
        const result = await addYearClasses(selected.id, {
          yearProgramId: row.id,
          yearIntakeId: intake?.id ?? null,
          termId,
          courses: addCourseIds.map((courseId) => ({ courseId })),
          notes,
        });
        store(result.year);
        enrolled = result.enrolment?.enrolmentsCreated ?? 0;
      }
      for (const item of removes) {
        const result = await removeYearClass(selected.id, item.id);
        store(result.year);
        dropped += result.dropped;
      }
      const parts = [
        addCourseIds.length ? `${plural(addCourseIds.length, 'course')} assigned` : '',
        removes.length ? `${plural(removes.length, 'course')} revoked` : '',
      ].filter(Boolean);
      return `${term?.semester ?? 'Semester'} for ${intake?.name ?? row.program.code}: ${parts.join(', ')}.${enrolled ? ` ${plural(enrolled, 'student enrolment')} added.` : ''}${dropped ? ` ${plural(dropped, 'enrolment')} dropped.` : ''}`;
    });
  }

  /** Applies the intakes assigned to and revoked from a programme. */
  async function saveIntakes(row: YearProgramme, adds: IntakePick[], removes: YearIntake[]) {
    if (!selected) return;
    await save(async () => {
      let dropped = 0;
      if (adds.length) {
        store(await addYearIntakes(selected.id, row.id, adds.map((pick) => ({ intakeId: pick.intakeId }))));
      }
      for (const intake of removes) {
        const result = await removeYearIntake(selected.id, intake.id);
        store(result.year);
        dropped += result.dropped;
      }
      const parts = [adds.length ? `${plural(adds.length, 'intake')} added` : '', removes.length ? `${plural(removes.length, 'intake')} removed` : ''].filter(Boolean);
      return `${row.program.code}: ${parts.join(', ')}.${adds.length ? ' Next, assign their courses in each semester.' : ''}${dropped ? ` ${plural(dropped, 'enrolment')} dropped.` : ''}`;
    });
  }

  function removeProgramme(row: YearProgramme) {
    if (!selected) return;
    confirm({
      title: `Remove ${row.program.code} from ${selected.name}?`,
      body: (
        <p>
          {row.program.name}, its {plural(row.intakes.length, 'intake')} and their {plural(row.classes.length, 'course placement')} are taken out of{' '}
          {selected.name}.{selected.startedAt ? ' Students still enrolled in those courses are marked as dropped.' : ''} The programme stays in the
          catalogue and in other years.
        </p>
      ),
      confirmLabel: 'Remove programme',
      danger: true,
      onConfirm: async () => {
        const ok = await action.run(async () => {
          const result = await removeYearProgramme(selected.id, row.id);
          store(result.year);
          action.setNotice(`${row.program.code} removed from ${selected.name}.${result.dropped ? ` ${plural(result.dropped, 'enrolment')} dropped.` : ''}`);
        });
        void programmeCatalogue.reload();
        if (ok && assignmentId) router.push(yearPath);
      },
    });
  }

  function removeIntake(row: YearProgramme, intake: YearIntake) {
    if (!selected) return;
    confirm({
      title: `Remove ${intake.name} from ${row.program.code}?`,
      body: (
        <p>
          {intake.name} and its {plural(intake.courses, 'course')} are taken out of {selected.name}.
          {selected.startedAt ? ' Its students still enrolled in those courses are marked as dropped.' : ''} The students themselves are not changed.
        </p>
      ),
      confirmLabel: 'Remove intake',
      danger: true,
      onConfirm: async () => {
        await action.run(async () => {
          const result = await removeYearIntake(selected.id, intake.id);
          store(result.year);
          action.setNotice(`${intake.name} removed from ${row.program.code}.${result.dropped ? ` ${plural(result.dropped, 'enrolment')} dropped.` : ''}`);
        });
      },
    });
  }

  function copyIntake(intake: YearIntake, fromIntakeId: string) {
    if (!selected) return;
    void action.run(async () => {
      const result = await copyIntakeCourses(selected.id, intake.id, fromIntakeId);
      store(result.year);
      action.setNotice(result.copied ? `Copied ${plural(result.copied, 'course')} into ${intake.name}.` : `${intake.name} already has those courses.`);
    });
  }

  function removeClass(row: YearProgramme, item: YearClass) {
    if (!selected) return;
    confirm({
      title: `Remove ${item.course.code}?`,
      body: (
        <p>
          {item.course.title} is no longer taken by {item.yearIntake?.name ?? row.program.code} in {item.term.semester} of {selected.name}.
          {item.enrolled ? ` The ${plural(item.enrolled, 'student')} enrolled are marked as dropped.` : ''}
        </p>
      ),
      confirmLabel: 'Remove course',
      danger: true,
      onConfirm: async () => {
        await action.run(async () => {
          const result = await removeYearClass(selected.id, item.id);
          store(result.year);
          action.setNotice(`${item.course.code} removed.${result.dropped ? ` ${plural(result.dropped, 'enrolment')} dropped.` : ''}`);
        });
      },
    });
  }

  async function saveClass(event: FormEvent<HTMLFormElement>, item: YearClass) {
    event.preventDefault();
    if (!selected) return;
    const form = new FormData(event.currentTarget);
    const year = form.has('yearOfStudy') ? String(form.get('yearOfStudy') ?? '') : null;
    await save(async () => {
      store(
        await updateYearClass(selected.id, item.id, {
          termId: String(form.get('termId')),
          ...(year !== null ? { yearOfStudy: year ? Number(year) : null } : {}),
          notes: String(form.get('notes') ?? '').trim() || null,
        }),
      );
      return `${item.course.code} updated.`;
    });
  }

  function startYear(year: AcademicYear) {
    const resuming = year.state === 'PAUSED';
    confirm({
      title: `${resuming ? 'Resume' : 'Start'} ${year.name}?`,
      body: (
        <p>
          {year.name} becomes the active academic year and its current term becomes the school&apos;s current period. Students in the{' '}
          {plural(year.summary.offered, 'offered programme')} (about {plural(year.summary.eligibleStudents ?? 0, 'student')}) are enrolled in
          their intake&apos;s courses ({plural(year.summary.classes, 'course placement')}) now.
        </p>
      ),
      confirmLabel: resuming ? 'Resume year' : 'Start year now',
      onConfirm: async () => {
        await action.run(async () => {
          const result = await startAcademicYear(year.id);
          store(result.year);
          action.setNotice(enrolmentNotice(year.name, result.enrolment, resuming ? 'resumed' : 'started'));
        });
      },
    });
  }

  const suggestion = suggestNextYear(all);
  const unassigned = selected ? programmes.filter((programme) => !selected.programs.some((row) => row.programId === programme.id)) : [];

  return (
    <div className="lp-page sa-page">
      {assignmentId ? (
        <div className="ay-detail-head">
          <nav className="ay-crumbs" aria-label="Breadcrumb">
            <Link href={basePath}>Academic years</Link>
            <span aria-hidden="true">/</span>
            <Link href={yearPath}>{selected?.name ?? 'Academic year'}</Link>
            <span aria-hidden="true">/</span>
            <span>{programmeRow?.program.code ?? 'Programme'}</span>
          </nav>
          <h1>{programmeRow ? `${programmeRow.program.code} · ${programmeRow.program.name}` : 'Programme'}</h1>
          {selected && programmeRow && (
            <p className="ay-detail-sub">
              <YearPill state={selected.state} /> {selected.name} · {plural(selected.terms.length, 'semester')} ·{' '}
              {plural(programmeRow.intakes.length, 'intake')} · {plural(programmeRow.classes.length, 'course placement')}
            </p>
          )}
        </div>
      ) : yearId ? (
        <div className="ay-detail-head">
          <Link href={basePath} className="ay-back">
            ← All academic years
          </Link>
          <h1>{selected ? `Academic year ${selected.name}` : 'Academic year'}</h1>
        </div>
      ) : (
        <>
          <h1>Academic Years</h1>
          <LecturerHero
        eyebrow="ACADEMIC YEARS · PROGRAMMES · INTAKES · SEMESTERS"
        title="Plan the year the way the school runs it."
        copy="Create the academic year and its semesters, offer your programmes, add the intakes studying each programme, then place each intake's courses semester by semester. On the start date the year activates and every student is enrolled in their intake's courses; when it ends, it closes and their courses are completed."
        action={
          canManage && (
            <button className="lp-primary" onClick={() => open({ kind: 'year', year: null })}>
              + New academic year
            </button>
          )
        }
      />
          <LecturerStats
        items={[
          ['Academic years', all.length],
          ['Active year', running?.name ?? '—'],
          ['Intakes this year', running?.summary.intakes ?? '—'],
          ['Students enrolled this year', running?.summary.enrolledStudents ?? '—'],
        ]}
      />
        </>
      )}
      {!canManage && (
        <LecturerNote title="View only">
          The Head of Programs creates and runs academic years. You can follow every year, its programmes and classes here.
        </LecturerNote>
      )}
      <Banner notice={action.notice} error={!dialog ? action.error || years.error || programmeCatalogue.error : years.error} onClear={clearMessages} />

      {years.loading && !years.data ? (
        <LoadingState label="Loading academic years…" />
      ) : !yearId ? (
        !all.length ? (
        <EmptyState
          title="No academic years yet"
          action={
            canManage && (
              <button className="lp-primary" onClick={() => open({ kind: 'year', year: null })}>
                Create {suggestion.name}
              </button>
            )
          }
        >
          {canManage ? "Create the first academic year, then add its programmes, their intakes and each intake's courses." : 'The Head of Programs has not created an academic year yet.'}
        </EmptyState>
        ) : (
          <section className="ay-overview">
            <div className="ay-overview-head">
              <h2>All academic years</h2>
              <div className="ll-tabs" role="tablist" aria-label="Filter academic years">
                {FILTERS.map(([value, label]) => (
                  <button key={value} type="button" role="tab" aria-selected={filter === value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {visible.length ? (
              <div className="ay-cards">
                {visible.map((year) => (
                  <YearCard key={year.id} year={year} href={`${basePath}/${year.id}`} now={now} />
                ))}
              </div>
            ) : (
              <p className="lp-muted">No {FILTERS.find(([value]) => value === filter)?.[1].toLowerCase()} academic years.</p>
            )}
          </section>
        )
      ) : !selected ? (
        <EmptyState
          title="Academic year not found"
          action={
            <Link className="lp-outline" href={basePath}>
              Back to academic years
            </Link>
          }
        >
          {years.error ? 'It could not be loaded.' : 'It may have been deleted.'}
        </EmptyState>
      ) : (
            <section className="lp-panel ay-detail">
              {!assignmentId && (
              <>
              <div className="lp-panel-heading">
                <div>
                  <h2>
                    {selected.name} <YearPill state={selected.state} />
                  </h2>
                  <p>
                    {formatYearDate(selected.startDate)} – {formatYearDate(selected.endDate)}
                    {selected.createdBy ? ` · created by ${fullName(selected.createdBy)}` : ''}
                  </p>
                </div>
                {canManage && selected.state !== 'CLOSED' && (
                  <div className="ll-row-actions">
                    <button type="button" className="lp-outline" onClick={() => open({ kind: 'year', year: selected })}>
                      Edit
                    </button>
                    {selected.state === 'ACTIVE' && (
                      <>
                        <button
                          type="button"
                          className="lp-outline"
                          disabled={action.busy}
                          onClick={() =>
                            void action.run(async () => {
                              const result = await syncAcademicYear(selected.id);
                              store(result.year);
                              action.setNotice(enrolmentNotice(selected.name, result.enrolment, 'enrolments updated'));
                            })
                          }
                        >
                          Update enrolments
                        </button>
                        <button
                          type="button"
                          className="lp-outline"
                          onClick={() =>
                            confirm({
                              title: `Deactivate ${selected.name}?`,
                              body: <p>The year is paused: enrolments stay as they are, but no new students are enrolled until you resume it.</p>,
                              confirmLabel: 'Deactivate',
                              onConfirm: async () => {
                                await action.run(async () => store(await pauseAcademicYear(selected.id)), `${selected.name} deactivated.`);
                              },
                            })
                          }
                        >
                          Deactivate
                        </button>
                      </>
                    )}
                    {selected.state !== 'ACTIVE' && (
                      <button type="button" className="lp-primary" disabled={action.busy || !selected.readiness.ready} title={selected.readiness.blockers.join('; ')} onClick={() => startYear(selected)}>
                        {selected.state === 'PAUSED' ? 'Resume' : 'Start now'}
                      </button>
                    )}
                    {selected.startedAt ? (
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: `Close ${selected.name}?`,
                            body: (
                              <p>
                                Every active enrolment in {selected.name} is marked completed, the year becomes read-only and students see it under
                                their previous years. This cannot be undone. Years also close by themselves after {formatYearDate(selected.endDate)}.
                              </p>
                            ),
                            confirmLabel: 'Close academic year',
                            danger: true,
                            onConfirm: async () => {
                              await action.run(async () => {
                                const result = await closeAcademicYear(selected.id);
                                store(result.year);
                                action.setNotice(`${selected.name} closed. ${plural(result.enrolmentsCompleted, 'enrolment')} marked completed.`);
                              });
                            },
                          })
                        }
                      >
                        Close year
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="lp-link ll-danger-link"
                        onClick={() =>
                          confirm({
                            title: `Delete ${selected.name}?`,
                            body: (
                              <p>
                                The academic year, its {plural(selected.summary.terms, 'semester')}, {plural(selected.summary.programmes, 'programme')},{' '}
                                {plural(selected.summary.intakes, 'intake')} and {plural(selected.summary.classes, 'course placement')} are permanently deleted. Programmes and courses stay in their catalogues. This
                                cannot be undone.
                              </p>
                            ),
                            confirmLabel: 'Delete academic year',
                            danger: true,
                            onConfirm: async () => {
                              const ok = await action.run(() => deleteAcademicYear(selected.id), `${selected.name} deleted.`);
                              if (ok) {
                                years.setData(all.filter((row) => row.id !== selected.id));
                                router.push(basePath);
                                void programmeCatalogue.reload();
                              }
                            },
                          })
                        }
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>

              {selected.description && <p className="ay-description">{selected.description}</p>}
              {canManage && (
                <p className="ay-description">
                  Create this year&apos;s grading scheme so assignments, quizzes and exams add up to 100%.{' '}
                  <Link href="/portal/head-of-programs/grading">Open grading scheme →</Link>
                </p>
              )}
              <YearTimeline year={selected} now={now} />
              {(selected.state === 'PLANNING' || selected.state === 'PAUSED') && <Readiness year={selected} />}
              {selected.state === 'CLOSED' && (
                <p className="ay-closed-note">This year is closed. Its programmes, intakes, courses and enrolments are kept as a record and can no longer be changed.</p>
              )}

              <div className="ay-facts">
                <div>
                  <span>Semesters</span>
                  <strong>{selected.summary.terms}</strong>
                </div>
                <div>
                  <span>Programmes offered</span>
                  <strong>{selected.summary.offered}</strong>
                </div>
                <div>
                  <span>Intakes</span>
                  <strong>{selected.summary.intakes}</strong>
                </div>
                <div>
                  <span>Courses placed</span>
                  <strong>{selected.summary.classes}</strong>
                </div>
                <div>
                  <span>{selected.startedAt ? 'Students enrolled' : 'Students to enrol'}</span>
                  <strong>{selected.startedAt ? selected.summary.enrolledStudents : (selected.summary.eligibleStudents ?? '—')}</strong>
                </div>
              </div>

              <div className="ay-section-head">
                <h3>Semesters</h3>
                {editable && (
                  <button type="button" className="lp-outline" onClick={() => open({ kind: 'term', term: null })}>
                    + Add semester
                  </button>
                )}
              </div>
              {selected.terms.length ? (
                <div className="ay-terms">
                  {selected.terms.map((term) => {
                    const classCount = selected.programs.reduce((sum, row) => sum + row.classes.filter((item) => item.termId === term.id).length, 0);
                    return (
                      <div key={term.id} className={`ay-term${term.isCurrent ? ' current' : ''}`}>
                        <span className="ay-term-head">
                          <strong>{term.semester}</strong>
                          {term.isCurrent && <StatusPill status="LIVE" label="Current" />}
                        </span>
                        <small>
                          {formatYearDate(term.startDate)} – {formatYearDate(term.endDate)}
                        </small>
                        <small>{plural(classCount, 'course placement')}</small>
                        {editable && (
                          <span className="ll-row-actions">
                            <button type="button" className="lp-link" onClick={() => open({ kind: 'term', term })}>
                              Edit
                            </button>
                            {!classCount && (
                              <button
                                type="button"
                                className="lp-link ll-danger-link"
                                onClick={() =>
                                  confirm({
                                    title: `Remove ${term.semester}?`,
                                    body: <p>{term.name} is removed from {selected.name}.</p>,
                                    confirmLabel: 'Remove semester',
                                    danger: true,
                                    onConfirm: async () => {
                                      await action.run(async () => store(await removeYearTerm(selected.id, term.id)), `${term.semester} removed.`);
                                    },
                                  })
                                }
                              >
                                Remove
                              </button>
                            )}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="lp-muted">No semesters yet. Add a semester before placing courses.</p>
              )}

              <div className="ay-section-head">
                <h3>Programmes</h3>
                {editable && (
                  <div className="ll-row-actions">
                    {all.length > 1 && (
                      <>
                        <select aria-label="Copy programmes, intakes and courses from another year" value={copyFrom} onChange={(event) => setCopyFrom(event.target.value)}>
                          <option value="">Copy from another year…</option>
                          {all
                            .filter((year) => year.id !== selected.id)
                            .map((year) => (
                              <option key={year.id} value={year.id}>
                                {year.name} ({plural(year.summary.programmes, 'programme')}, {plural(year.summary.intakes, 'intake')})
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="lp-outline"
                          disabled={!copyFrom || action.busy}
                          onClick={async () => {
                            await action.run(async () => {
                              const result = await copyYearProgrammes(selected.id, copyFrom);
                              store(result.year);
                              action.setNotice(
                                result.copied || result.intakesCopied || result.classesCopied
                                  ? `Copied ${plural(result.copied, 'programme')}, ${plural(result.intakesCopied, 'intake')} and ${plural(result.classesCopied, 'course placement')} into ${selected.name}. Review each intake's courses for its new stage.`
                                  : `Nothing to copy: ${selected.name} already has those programmes and intakes.`,
                              );
                            });
                            setCopyFrom('');
                          }}
                        >
                          Copy
                        </button>
                      </>
                    )}
                    <button type="button" className="lp-primary" disabled={!unassigned.some((programme) => programme.isActive)} onClick={() => open({ kind: 'programmes' })}>
                      + Add programmes
                    </button>
                  </div>
                )}
              </div>
              </>
              )}

              {assignmentId && !programmeRow ? (
                <EmptyState
                  title="Programme not found in this year"
                  action={
                    <Link className="lp-outline" href={yearPath}>
                      Back to {selected.name}
                    </Link>
                  }
                >
                  It may have been removed from {selected.name}.
                </EmptyState>
              ) : !assignmentId ? (
                selected.programs.length ? (
                  <ProgrammesTable year={selected} yearPath={yearPath} editable={editable} onRemove={removeProgramme} />
                ) : (
                  <EmptyState title="No programmes offered yet">
                    Add the programmes the school offers in {selected.name}. Programmes and courses you create under Programmes appear here.
                  </EmptyState>
                )
              ) : (
                [programmeRow!].map((row) => {
                  const legacy = row.classes.filter((item) => !item.yearIntakeId);
                  const unplaced = row.unplacedStudents.filter((group) => group.intake?.trim());
                  return (
                    <article key={row.id} className={`ay-programme${row.status === 'SUSPENDED' ? ' suspended' : ''}`}>
                      <header>
                        <div>
                          <strong>
                            {row.program.code} · {row.program.name}
                          </strong>
                          <small>
                            {row.program.awardType}
                            {row.program.duration ? ` · ${row.program.duration}` : ''}
                            {` · ${plural(row.intakes.length, 'intake')}`}
                            {row.intakeCapacity ? ` · capacity ${row.intakeCapacity}` : ''}
                            {selected.startedAt
                              ? ` · ${plural(row.enrolledStudents, 'student')} enrolled`
                              : row.eligibleStudents !== null
                                ? ` · ${plural(row.eligibleStudents, 'student')} to enrol`
                                : ''}
                            {row.notes ? ` · ${row.notes}` : ''}
                          </small>
                        </div>
                        <div className="ll-row-actions">
                          <StatusPill status={row.status === 'OFFERED' ? 'ACTIVE' : 'SUSPENDED'} label={row.status === 'OFFERED' ? 'Offered' : 'Suspended'} />
                          {editable && (
                            <>
                              <button type="button" className="lp-primary" onClick={() => open({ kind: 'intakes', row })}>
                                {row.intakes.length ? 'Manage intakes' : '+ Add intake'}
                              </button>
                              <DeleteButton label={`Remove ${row.program.code} from ${selected.name}`} onClick={() => removeProgramme(row)} />
                            </>
                          )}
                        </div>
                      </header>

                      {editable && unplaced.length > 0 && row.intakes.length > 0 && (
                        <p className="ay-unplaced">
                          <span aria-hidden="true">!</span>
                          {unplaced.map((group) => `${group.intake} (${plural(group.students, 'student')})`).join(', ')}{' '}
                          {unplaced.length === 1 ? 'is' : 'are'} not in {selected.name} yet.{' '}
                          <button type="button" className="lp-link" onClick={() => open({ kind: 'intakes', row })}>
                            Add {unplaced.length === 1 ? 'it' : 'them'}
                          </button>
                        </p>
                      )}

                      {row.intakes.map((intake) => (
                        <IntakeBoard
                          key={intake.id}
                          year={selected}
                          row={row}
                          intake={intake}
                          editable={editable}
                          onRemove={() => removeIntake(row, intake)}
                          onCopyFrom={(fromIntakeId) => copyIntake(intake, fromIntakeId)}
                          actions={{
                            onAddCourses: (termId) => open({ kind: 'classes', row, intake, termId }),
                            onEditClass: (item) => open({ kind: 'class', row, item }),
                            onRemoveClass: (item) => removeClass(row, item),
                          }}
                        />
                      ))}

                      {!row.intakes.length && !legacy.length && (
                        <div className="ay-intake-empty">
                          <strong>No intakes yet</strong>
                          <p>
                            Add the intakes (e.g. January 2026 Intake) studying {row.program.code} in {selected.name}, then give each intake its courses
                            semester by semester.
                          </p>
                          {editable && (
                            <button type="button" className="lp-primary" onClick={() => open({ kind: 'intakes', row })}>
                              + Add intake
                            </button>
                          )}
                        </div>
                      )}

                      {legacy.length > 0 && (
                        <div className="ay-legacy">
                          <p className="ay-legacy-note">
                            <strong>Courses for every {row.program.code} student</strong> (set up before intakes). They still enrol the whole programme; move
                            them into an intake by adding the course there and removing it here.
                          </p>
                          <LecturerTable headings={['Course', 'Semester', 'Year of study', 'Lecturer', selected.startedAt ? 'Enrolled' : 'Credits', ...(editable ? ['Actions'] : [])]}>
                            {legacy.map((item) => (
                              <tr key={item.id}>
                                <td>
                                  <strong>{item.course.code}</strong>
                                  <small>{item.course.title}</small>
                                </td>
                                <td>{item.term.semester}</td>
                                <td>{item.yearOfStudy ? `Year ${item.yearOfStudy}` : 'All years'}</td>
                                <td>{lecturerNames(item.course) ?? <span className="ay-warn-text">No lecturer yet</span>}</td>
                                <td>{selected.startedAt ? item.enrolled : item.course.credits}</td>
                                {editable && (
                                  <td>
                                    <div className="ll-row-actions">
                                      <DeleteButton size="sm" label={`Remove ${item.course.code}`} onClick={() => removeClass(row, item)} />
                                    </div>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </LecturerTable>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
      )}

      {!yearId && (
      <LecturerNote title="How academic years work">
        Academic year → programmes → intakes → semesters → courses. Each year has its own semesters, programmes and intakes, so planning 2027/2028
        never changes 2026/2027. An intake is a group of students who joined a programme together (it matches the intake on their student record),
        and it takes its own courses each semester. On the start date the year activates by itself, the current semester becomes the school&apos;s
        current period, and every active student is enrolled in their intake&apos;s courses. Students who join later are picked up automatically.
        After the end date the year closes, its enrolments are completed, and students see it under their previous years.
      </LecturerNote>
      )}

      {dialog?.kind === 'year' && (
        <YearDialog
          year={dialog.year}
          suggestion={suggestion}
          error={action.error}
          programmes={programmes}
          programmesLoading={programmeCatalogue.loading && !programmeCatalogue.data}
          picks={programmePicks}
          onPicks={setProgrammePicks}
          onSubmit={(event) => void saveYear(event, dialog.year)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'programmes' && selected && (
        <LecturerDialog label={`Add programmes to ${selected.name}`} onClose={() => setDialog(null)} wide>
          <h2>Add programmes to {selected.name}</h2>
          <Banner error={action.error} />
          <ProgrammePicker programmes={unassigned} value={programmePicks} onChange={setProgrammePicks} />
          <div className="lp-actions">
            <button
              className="lp-primary"
              type="button"
              disabled={!Object.keys(programmePicks).length}
              onClick={() =>
                void save(async () => {
                  store(await addYearProgrammes(selected.id, toAssignments(programmePicks)));
                  void programmeCatalogue.reload();
                  return `Added ${plural(Object.keys(programmePicks).length, 'programme')} to ${selected.name}.`;
                })
              }
            >
              Add {plural(Object.keys(programmePicks).length, 'programme')}
            </button>
            <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
              Cancel
            </button>
          </div>
        </LecturerDialog>
      )}

      {dialog?.kind === 'intakes' && selected && (
        <IntakesDialog
          year={selected}
          row={dialog.row}
          error={action.error}
          onSave={(adds, removes) => saveIntakes(dialog.row, adds, removes)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'classes' && selected && (
        <ClassesDialog
          year={selected}
          row={dialog.row}
          intake={dialog.intake}
          termId={dialog.termId}
          courses={courses}
          coursesLoading={courseCatalogue.loading && !courseCatalogue.data}
          error={action.error}
          onSave={(termId, addCourseIds, removes, notes) => saveClasses(dialog.row, dialog.intake, termId, addCourseIds, removes, notes)}
          onClose={() => setDialog(null)}
        />
      )}

      {dialog?.kind === 'class' && selected && (
        <LecturerDialog label={`Edit ${dialog.item.course.code}`} onClose={() => setDialog(null)}>
          <h2>
            {dialog.item.course.code} · {dialog.item.yearIntake?.name ?? dialog.row.program.code}
          </h2>
          <p className="lp-muted">{dialog.item.course.title}</p>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={(event) => void saveClass(event, dialog.item)}>
            <div className="lp-form-grid">
              <label>
                Semester
                <select name="termId" defaultValue={dialog.item.termId} disabled={dialog.item.enrolled > 0}>
                  {selected.terms.map((term) => (
                    <option key={term.id} value={term.id}>
                      {term.semester}
                    </option>
                  ))}
                </select>
                {dialog.item.enrolled > 0 && <input type="hidden" name="termId" value={dialog.item.termId} />}
              </label>
              {!dialog.item.yearIntakeId && (
                <label>
                  Year of study
                  <select name="yearOfStudy" defaultValue={dialog.item.yearOfStudy ?? ''}>
                    <option value="">All years</option>
                    {YEARS_OF_STUDY.map((value) => (
                      <option key={value} value={value}>
                        Year {value}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {dialog.item.enrolled > 0 && <p className="lp-muted">Students are already enrolled, so this course stays in {dialog.item.term.semester}.</p>}
            <label>
              Notes
              <textarea name="notes" rows={2} maxLength={1000} defaultValue={dialog.item.notes ?? ''} placeholder="Optional" />
            </label>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                Save
              </button>
              <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}

      {dialog?.kind === 'term' && selected && (
        <LecturerDialog label={dialog.term ? `Edit ${dialog.term.semester}` : 'Add a semester'} onClose={() => setDialog(null)}>
          <h2>{dialog.term ? `Edit ${dialog.term.semester}` : `Add a semester to ${selected.name}`}</h2>
          <Banner error={action.error} />
          <form className="lp-form" onSubmit={(event) => void saveTerm(event, dialog.term)}>
            <label>
              Name
              <input name="label" required maxLength={40} defaultValue={dialog.term?.semester ?? `Semester ${selected.terms.length + 1}`} placeholder="Semester 1" />
            </label>
            <div className="lp-form-grid">
              <label>
                Start date
                <input name="startDate" type="date" required min={selected.startDate.slice(0, 10)} max={selected.endDate.slice(0, 10)} defaultValue={dialog.term?.startDate?.slice(0, 10) ?? ''} />
              </label>
              <label>
                End date
                <input name="endDate" type="date" required min={selected.startDate.slice(0, 10)} max={selected.endDate.slice(0, 10)} defaultValue={dialog.term?.endDate?.slice(0, 10) ?? ''} />
              </label>
            </div>
            <p className="lp-muted">
              Semesters sit within {formatYearDate(selected.startDate)} – {formatYearDate(selected.endDate)} and cannot overlap.
            </p>
            <div className="lp-actions">
              <button className="lp-primary" type="submit">
                {dialog.term ? 'Save semester' : 'Add semester'}
              </button>
              <button className="lp-outline" type="button" onClick={() => setDialog(null)}>
                Cancel
              </button>
            </div>
          </form>
        </LecturerDialog>
      )}
      {confirmDialog}
    </div>
  );
}

function YearDialog({
  year,
  suggestion,
  error,
  programmes,
  programmesLoading,
  picks,
  onPicks,
  onSubmit,
  onClose,
}: {
  year: AcademicYear | null;
  suggestion: { name: string; startDate: string; endDate: string };
  error: string;
  programmes: CatalogueProgramme[];
  programmesLoading: boolean;
  picks: Record<string, string>;
  onPicks: (value: Record<string, string>) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
}) {
  const started = Boolean(year?.startedAt);
  return (
    <LecturerDialog label={year ? `Edit ${year.name}` : 'New academic year'} onClose={onClose} wide={!year}>
      <h2>{year ? `Edit ${year.name}` : 'New academic year'}</h2>
      <Banner error={error} />
      <form className="lp-form" onSubmit={onSubmit}>
        <div className="lp-form-grid">
          <label>
            Academic year
            <input name="name" required pattern="\d{4}/\d{4}" title="For example 2026/2027" defaultValue={year?.name ?? suggestion.name} placeholder="2026/2027" disabled={started} />
          </label>
          {!year ? (
            <label>
              Semesters
              <select name="terms" defaultValue="2">
                <option value="1">One (full year)</option>
                <option value="2">Two semesters</option>
                <option value="3">Three terms</option>
                <option value="4">Four terms</option>
              </select>
            </label>
          ) : (
            <span />
          )}
          <label>
            Start date
            <input name="startDate" type="date" required defaultValue={year?.startDate.slice(0, 10) ?? suggestion.startDate} disabled={started} />
          </label>
          <label>
            End date
            <input name="endDate" type="date" required defaultValue={year?.endDate.slice(0, 10) ?? suggestion.endDate} />
          </label>
        </div>
        {!year && <p className="lp-muted">The semesters split the year evenly; you can adjust their dates afterwards.</p>}
        {started && <p className="lp-muted">The name and start date are fixed once a year has started.</p>}
        <label>
          Description
          <textarea name="description" rows={2} maxLength={2000} defaultValue={year?.description ?? ''} placeholder="Optional notes for this year" />
        </label>
        {!year && (
          <fieldset className="ay-fieldset">
            <legend>Programmes offered in this year</legend>
            {programmesLoading ? <LoadingState /> : <ProgrammePicker programmes={programmes} value={picks} onChange={onPicks} />}
          </fieldset>
        )}
        {!year?.startedAt && (
          <label className="lp-check">
            <input type="checkbox" name="autoStart" defaultChecked={year?.autoStart ?? true} /> Start automatically on the start date (activate the year and enrol
            students in their intake&apos;s courses)
          </label>
        )}
        {year?.startedAt && <input type="hidden" name="autoStart" value={year.autoStart ? 'on' : ''} />}
        <div className="lp-actions">
          <button className="lp-primary" type="submit">
            {year ? 'Save changes' : 'Create academic year'}
          </button>
          <button className="lp-outline" type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </LecturerDialog>
  );
}
